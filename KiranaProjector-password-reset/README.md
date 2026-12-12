# KiranaProjector: Smart Inventory & Demand Forecasting

> A MERN application that tells a kirana store owner **what to reorder, how much, and when**, using an explainable statistical forecast built from the store's own sales history.

![KiranaProjector dashboard](docs/dashboard.png?v=2)

---

## Table of contents

1. [Problem](#problem)
2. [Features](#features)
3. [Tech stack](#tech-stack)
4. [Architecture](#architecture)
5. [The forecasting engine](#the-forecasting-engine)
6. [Getting started](#getting-started)
7. [Importing real data](#importing-real-data)
8. [API reference](#api-reference)
9. [Testing](#testing)
10. [Design decisions](#design-decisions)
11. [Known limitations](#known-limitations)
12. [Future improvements](#future-improvements)
13. [Development log: Code0 VS Code extension](#development-log-code0-vs-code-extension)

---

## Problem

Small kirana stores carry hundreds of SKUs but reorder by guesswork. They run out of fast movers such as milk and Maggi, and they over-stock slow sellers that tie up cash. Affordable tools that turn historical sales into demand forecasts and reorder decisions are rare.

**KiranaProjector** lets the owner manage SKUs, log daily sales, and get:

- a **7-day demand forecast** per SKU (with weekend patterns and a festival toggle)
- **days of stock remaining**, **safety stock** and **reorder point**
- a **reorder list sorted by urgency**, with the exact quantity to order

## Features

| Area | What it does |
|---|---|
| **SKU management** | Create, edit and delete products (name, SKU code, category, unit, stock, cost/selling price, supplier lead time, seasonal flag). Search by name/SKU, filter by category and by stock status (*Stockout Risk*, *Healthy*, *Overstocked*). |
| **Sales logging** | **Daily sales sheet**: every product on one screen; type the day's quantities and save them together (all-or-nothing, Enter jumps to the next row). Or log a **single sale**. Stock is decremented **atomically** and can never go below zero, even with concurrent requests. Price is snapshotted at sale time. |
| **CSV import** | Import **products** (create/update by SKU code) and **sales history** from Excel or billing-app exports. Every row is validated first; any error means nothing is imported, and you get the line numbers. Flexible headers (`SKU`, `Qty`, `MRP`, `Bill Date`…), ₹/comma-formatted numbers, DD-MM-YYYY dates. Re-uploading never double-counts. |
| **Forecast & reorder engine** | Weighted moving average, learned weekend multiplier, festival boost, safety stock, reorder point, order-up-to quantity, and four-way classification. Pure Node.js, no Python service. |
| **Dashboard** | KPI cards (Total SKUs, Critical alerts, Overstocked, Inventory value), a reorder table with **Mark Restocked**, and a Recharts chart of 14 days of actual sales vs. 7 days of forecast. |
| **Login & roles** | JWT in an **httpOnly cookie**, bcrypt-hashed passwords, first-run owner setup, password change, owner password resets, a logged-out **"Forgot password?"** email link, **owner** and **staff** roles enforced on the server, login rate limiting, and an owner-only Users page. |
| **Festival mode** | One header toggle re-forecasts the whole app (×1.5 for seasonal SKUs, ×1.15 for everything else). |
| **Seed data** | 15 real Indian kirana SKUs with 45 days of synthetic Poisson-distributed sales, including weekend spikes, trends and deliberately overstocked items. |

## Tech stack

- **Database:** MongoDB + Mongoose 9
- **Backend:** Node.js (ES modules), Express 5, Zod 4 (validation), centralised error middleware, JWT (`jsonwebtoken`) + `bcryptjs` + `cookie-parser`, CORS allow-list with credentials
- **Frontend:** React 19 (Vite), Tailwind CSS v4, Recharts, Lucide icons, React Router, Axios
- **Testing:** Vitest, Supertest, mongodb-memory-server

## Architecture

```
┌──────────────────────── client (React + Vite) ────────────────────────┐
│ pages/        Login · Dashboard · Inventory · Sales · Import · Users   │
│ components/   KpiCards · ReorderTable · ForecastChart · ProductTable … │
│ hooks/        useAuth · useAsync · useDebounce · useFestival · useToast│
│ api/          axios instance + products / sales / analytics modules    │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ JSON over HTTP  (/api/*)
┌───────────────────────────────▼──────── server (Express 5) ────────────┐
│ routes/       URL → validate(schema) → controller                      │
│ middleware/   auth (requireAuth/requireRole) · rateLimit · validate ·  │
│               errorHandler · notFound                                  │
│ controllers/  HTTP concerns only: read req.validated, shape responses  │
│ services/     forecastService (maths) · importService (CSV import)     │
│ models/       Product · Sale · User (schemas, indexes, virtuals)       │
│ utils/        ApiError · store-timezone date helpers · CSV parser      │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ Mongoose
                        ┌───────▼───────┐
                        │   MongoDB     │  products · sales
                        └───────────────┘
```

**Request lifecycle:** `CORS → cookie parser → route → requireAuth / requireRole → validate (Zod) → controller → service/model → JSON response`. Any thrown error goes to the single `errorHandler`, which converts it to one consistent shape.

### Project structure

```
kiranaprojector/
├── package.json              # root scripts: install:all, dev, seed, test
├── docs/dashboard.png
├── server/
│   ├── app.js                # builds the Express app (imported by tests)
│   ├── server.js             # connects DB, starts listening, graceful shutdown
│   ├── seed.js               # 15 SKUs × 45 days of realistic sales
│   ├── config/               # db.js, constants.js (categories, units, statuses)
│   ├── models/               # Product.js, Sale.js
│   ├── services/             # forecastService.js, importService.js
│   ├── controllers/          # product, sale, analytics, import
│   ├── routes/               # index + one router per resource
│   ├── middleware/           # validate.js, errorHandler.js
│   ├── validators/           # Zod schemas
│   ├── utils/                # ApiError.js, dates.js, csv.js
│   └── tests/                # unit + API tests, helpers/testDb.js
└── client/
    └── src/
        ├── api/  components/  hooks/  pages/  utils/
        └── App.jsx · main.jsx · index.css
```

## The forecasting engine

`server/services/forecastService.js` is deliberately **explainable**: every number shown in the UI can be traced to one formula. The maths is in pure functions, which are unit-tested without a database.

For each SKU, using the last **30 complete days** (today is excluded because it is only partly over):

| Step | Formula | Why |
|---|---|---|
| 1. Daily series | units sold per day, zero-filled, starting no earlier than the product's `createdAt` | Missing days are real zero-sale days; new SKUs aren't diluted by fake zeros |
| 2. **Weighted moving average** | `WMA = Σ(wᵢ·qᵢ) / Σwᵢ`, with `w = 2` for the last 7 days and `1` otherwise | Reacts to recent change without over-reacting to one day |
| 3. **Weekend multiplier** | `k = avg(weekend) / avg(weekday)` learned per SKU, clamped to [0.7, 2.5]; `weekday = 7/(5+2k)`, `weekend = 7k/(5+2k)` | Snacks and cold drinks spike on weekends, atta barely does. The indices average to exactly 1, so the weekly total isn't inflated |
| 4. **Festival boost** | ×1.5 for `isSeasonal` SKUs, ×1.15 for others (toggle) | Configurable seasonal uplift |
| 5. 7-day forecast | `forecast(day) = WMA × index(day) × boost` | Day-by-day shape for the chart |
| 6. **Days of stock** | `DOS = currentStock / d̄` (d̄ = mean of the forecast) | How long the shelf lasts |
| 7. **Safety stock** | `SS = Z × σ × √L` with `Z = 1.65` | Buffer for demand variability over the lead time, ≈95% service level |
| 8. **Reorder point** | `ROP = d̄ × L + SS` | Reorder when stock falls to this level |
| 9. **Recommended qty** | `ceil(d̄ × (L + 7) + SS − currentStock)` | Order up to lead time + one week of selling |

**Classification** (checked in this order):

| Status | Rule |
|---|---|
| `CRITICAL_STOCKOUT` | `DOS < lead time` (a stockout happens even if you order now), or stock = 0 with demand |
| `REORDER_SOON` | `stock ≤ ROP + 2 days of demand` |
| `OVERSTOCKED` | `DOS > 45 days`, or stock with zero demand (only once there are ≥7 days of history) |
| `HEALTHY` | everything else |

All tunable parameters live in `FORECAST_CONFIG` and are exposed at `GET /api/analytics/config`.

## Getting started

### Prerequisites

- Node.js **20+**
- MongoDB: a local install (Community Server) **or** a free MongoDB Atlas cluster

### 1. Configure environment

```bash
cp server/.env.example server/.env      # Windows: copy server\.env.example server\.env
cp client/.env.example client/.env
```

`server/.env`:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `5000` | API port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/kiranaprojector` | For Atlas: `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/kiranaiq?retryWrites=true&w=majority`. Keep `/kiranaprojector` in it, or Mongoose uses the `test` database |
| `NODE_ENV` | `development` | |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allow-list; comma-separate several origins (e.g. local + deployed frontend). No trailing slash |
| `APP_URL` | first `CLIENT_ORIGIN` | Frontend address used in password-reset links |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | *(unset)* | Email settings for reset links (e.g. Gmail with an app password, port 587). If unset, the link is printed in the server terminal instead, which is fine for local development |
| `JWT_SECRET` | *(required)* | Long random string used to sign login tokens. The server refuses to start without it. Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` | Login lifetime |
| `SEED_OWNER_PASSWORD` / `SEED_STAFF_PASSWORD` | `owner12345` / `staff12345` | Passwords for the demo logins created by the seed |
| `STORE_TIMEZONE` | `Asia/Kolkata` | Decides which calendar day a sale belongs to |
| `MONGO_TEST_URI` | *(unset)* | Optional test DB; name must contain `test` |

`client/.env`: `VITE_API_BASE_URL=http://localhost:5000/api`

### 2. Install, seed, run

```bash
npm run install:all   # root + server + client
npm run seed          # wipes and loads 15 SKUs + 45 days of sales
npm run dev           # API on :5000, frontend on :5173
```

Open **http://localhost:5173** and sign in. Health check: http://localhost:5000/api/health.

**Demo logins** (created by `npm run seed` only when the database has no users yet):

| Role | Email | Password | Can do |
|---|---|---|---|
| Owner | `owner@kiranaprojector.local` | `owner12345` | Everything: products, imports, users |
| Staff | `staff@kiranaprojector.local` | `staff12345` | View stock and dashboard, log sales, mark deliveries |

On an empty database without seeding, the login page turns into a **first-run setup** form that creates the owner account.

> The seed is deterministic (fixed PRNG seed), so every run gives the same data: 3 critical, 3 reorder-soon, 3 overstocked and 6 healthy SKUs.

### Troubleshooting

| Symptom | Fix |
|---|---|
| `MONGO_URI is not set` | `server/.env` is missing (on Windows, check it isn't saved as `.env.txt`) |
| `Cannot find package 'dotenv'` / `'vite' is not recognized` | Run `npm install` inside `server/` or `client/` |
| Atlas timeout / `bad auth` | Add your IP under *Network Access*; URL-encode special characters in the password (`@` → `%40`) |
| `querySrv ECONNREFUSED` | DNS issue: switch DNS to 8.8.8.8, or use the non-SRV (`mongodb://`) connection string |

## Importing real data

The seed is synthetic. To run KiranaProjector on a real shop's data, open **Import** in the app:

1. **Products CSV**: `skuCode, name, category, unit, currentStock, costPrice, sellingPrice` (+ optional `leadTimeDays`, `isSeasonal`). New SKU codes are created; existing ones are updated.
2. **Sales CSV**: `date, skuCode, quantity` (+ optional `unitPrice`, defaulting to the product's selling price). This is history only: it feeds the forecast but **does not change current stock**, because stock is today's shelf count.

Each card has a **Download sample CSV** button. The sales sample is generated for the last 30 days at download time, so importing both samples immediately produces live forecasts for three new SKUs.

How it behaves:

- **All-or-nothing:** every row is validated first; any invalid row means nothing is written, and the response lists `{ row, field, message }` (row = line number in the file).
- **Lenient parsing for real exports:** header aliases (`SKU`, `Item Code`, `Qty`, `MRP`, `Bill Date`…), `₹1,250`-style numbers, `YYYY-MM-DD` / `DD-MM-YYYY` / `DD/MM/YYYY` dates, unit aliases (`pcs`, `pkt` → pack, `ltr` → L). Impossible dates (31-02-2026) are rejected rather than rolled over.
- **Idempotent sales import:** rows for the same SKU + day are summed, and existing sales for those days are replaced, so re-uploading a file never double-counts.
- **History counts immediately:** importing older sales moves the product's `createdAt` back to the first imported day, so the forecast uses the whole imported history.
- Limits: 2 MB / 20,000 rows per file; sales no older than 730 days.

For day-to-day use, the **Daily sales sheet** (Sales → Daily sheet) is the fastest way to keep data flowing: one row per product, type quantities, save once.

## API reference

Base URL: `/api`. All routes except `/health`, `/auth/setup-status`, `/auth/setup`, `/auth/login`, and `/auth/logout` need a login (httpOnly cookie, or `Authorization: Bearer <token>` for API clients). **Owner-only:** creating/editing/deleting products, `/import/*`, `/users/*`. Missing login → `401 UNAUTHENTICATED`; wrong role → `403 FORBIDDEN`.

Every response uses one envelope:

```jsonc
// success
{ "success": true, "data": { ... }, "meta": { ... } }
// error
{ "success": false, "error": { "code": "INSUFFICIENT_STOCK", "message": "...", "details": [{ "location": "body", "field": "quantity", "message": "..." }] } }
```

| Method | Endpoint | Description | Success | Errors |
|---|---|---|---|---|
| GET | `/health` | API + DB status | 200 | 503 |
| GET | `/auth/setup-status` | `{ needsSetup }`: true until the first owner exists | 200 | — |
| POST | `/auth/setup` | Create the first owner and log in (refused once any user exists) | 201 | 400, 409 `ALREADY_SET_UP` |
| POST | `/auth/login` | `{ email, password }` → sets the httpOnly cookie | 200 | 400, 401, 429 `TOO_MANY_ATTEMPTS` |
| POST | `/auth/logout` | Clears the cookie | 200 | — |
| GET | `/auth/me` | The logged-in user | 200 | 401 |
| POST | `/auth/forgot-password` | `{ email }`; emails a one-time reset link (30 min). Same reply whether or not the email exists | 200 | 400, 429 `TOO_MANY_ATTEMPTS` |
| POST | `/auth/reset-password` | `{ token, newPassword }`; sets a new password from the emailed link and signs out all sessions | 200 | 400 `INVALID_OR_EXPIRED_TOKEN` |
| POST | `/auth/change-password` | `{ currentPassword, newPassword }`; changes your password and keeps this device signed in | 200 | 400 `WRONG_PASSWORD`, 401 |
| GET / POST | `/users` | List / create accounts *(owner)* | 200 / 201 | 403, 409 |
| POST | `/users/:id/reset-password` | `{ newPassword }`; reset another account's password *(owner)* and sign out its sessions | 200 | 403, 404, 409 `CANNOT_RESET_SELF` |
| DELETE | `/users/:id` | Remove an account *(owner; not yourself, not the last owner)* | 200 | 403, 404, 409 |
| GET | `/products?search=&category=&stockStatus=&festival=` | List with forecast attached. `stockStatus`: `stockout_risk` \| `healthy` \| `overstocked` | 200 | 400 |
| POST | `/products` | Create | 201 + `Location` | 400, 409 `DUPLICATE_KEY` |
| GET | `/products/:id` | One product + forecast | 200 | 400, 404 |
| PATCH | `/products/:id` | Partial update | 200 | 400, 404, 409 |
| DELETE | `/products/:id` | Delete product **and its sales** | 200 | 404 |
| POST | `/products/:id/restock` | `{ quantity? }`; omitted → engine's recommended qty | 200 | 404, 409 `NO_RESTOCK_NEEDED` |
| GET | `/sales?productId=&from=&to=&page=&limit=` | Paginated, newest first | 200 | 400 |
| POST | `/sales/bulk` | Daily sheet: `{ date?, items: [{ productId, quantity }] }`, all-or-nothing | 201 | 400, 409 `BULK_SALE_FAILED` (details carry `productId`) |
| POST | `/import/products` | Body: CSV text (`Content-Type: text/csv`); upsert by SKU | 200 | 400 (row errors), 413 |
| POST | `/import/sales` | Body: CSV text; historical sales, idempotent per SKU + day | 200 | 400 (row errors), 413 |
| POST | `/sales` | `{ productId, quantity, date? }` (date `YYYY-MM-DD`, defaults to today) | 201 | 400, 404, 409 `INSUFFICIENT_STOCK` |
| GET | `/analytics/summary?festival=` | KPI cards | 200 | 400 |
| GET | `/analytics/reorders?festival=` | SKUs needing reorder, most urgent first | 200 | 400 |
| GET | `/analytics/forecast/:id?festival=` | 14 days actual + 7 days forecast + metrics | 200 | 400, 404 |
| GET | `/analytics/config` | Forecast model parameters | 200 | — |

## Testing

```bash
npm test                          # server + client
npm test --prefix server          # server only
npm run test:unit --prefix server # forecasting maths only (no DB needed)
```

API tests need a MongoDB. They use **`MONGO_TEST_URI`** if set; otherwise the same server as **`MONGO_URI`** (local or Atlas) with a separate database named `<your db>_test`, which is dropped when the tests finish; and only if neither is set, an in-memory MongoDB from `mongodb-memory-server`. For the in-memory option, npm may first ask you to approve its install script: `npm install-scripts approve mongodb-memory-server`. As a safety guard, the suite refuses to run against a database whose name does not contain `test`.

**What's covered**

- `tests/forecastService.test.js` (27 tests, pure): WMA weighting, standard deviation, learned weekend ratio (including clamping and fallbacks), day indices summing to a 7-day week, festival multipliers, every classification branch, hand-calculated ROP / safety stock / order quantity, zero-demand and short-history edge cases, urgency sorting.
- `tests/auth.test.js` (real Express + MongoDB): first-run setup, httpOnly cookie flags, bcrypt storage, identical errors for unknown email vs wrong password, `/me` + logout, Bearer tokens, **login lockout after 5 failures**, 401 for missing / forged / expired tokens and deleted users, **staff blocked (403) from catalogue changes, imports and users**, owner account management, **CORS allow-list with credentials**.
- `tests/forgotPassword.test.js` (real Express + MongoDB): identical reply for unknown emails (no email sent), a 64-character token emailed while only its hash is stored, reset signs out old sessions and swaps old/new passwords, tokens are single-use, only the newest link works, expired and made-up tokens are rejected, and a 4th request in 15 minutes is blocked.
- `tests/passwords.test.js` (real Express + MongoDB): password change and continued current-device access, invalidation of other sessions, new/old login credentials, wrong current password and validation, owner reset, staff denial, self-reset conflict and unknown-user response.
- `tests/importValidation.test.js` (14 tests, pure): CSV quoting/CRLF/BOM handling, header aliases, flexible and impossible dates, messy-value normalisation, row-numbered errors, duplicate SKUs, summing repeated sales rows, unknown SKUs, the history window.
- `tests/import.test.js` (real Express + MongoDB): daily sheet saves and merges, **all-or-nothing rollback** when one item is short, product upsert, sales import that leaves stock untouched yet feeds the forecast, **re-import without double-counting**, row errors importing nothing.
- `tests/api.test.js` (real Express + MongoDB): CRUD, validation details, duplicate SKUs, partial updates that don't reset fields, the price rule on PATCH, regex-safe search, status filtering, cascading delete, stock deduction, overselling refused with stock untouched, **concurrent sales never pushing stock below zero**, date validation, pagination, recommended/explicit restock, KPI counts, reorder ordering, chart shape, festival effect, 404 / malformed-JSON handling.
- `client/src/utils/format.test.js`: INR formatting with Indian grouping, ∞ days, UTC-safe dates.
- `client/src/pages/ForgotPasswordPage.test.jsx`: "Forgot password?" link on the login page, requesting a link shows the generic message, rate-limit errors are shown, missing/expired tokens show the expired-link screen, mismatched passwords block submission, and a valid reset reaches the API.
- `client/src/components/ChangePasswordModal.test.jsx`: confirmation mismatch blocks submission, valid password values reach the API, and server wrong-password errors are shown.

## Design decisions

- **JWT in an httpOnly cookie, not localStorage.** JavaScript can't read the cookie, so a cross-site-scripting bug can't steal the session. The frontend learns who is logged in by asking `/auth/me`. The user is re-loaded from the database on every request, so deleting a user or changing a role takes effect immediately rather than when the token expires. A `tokenVersion` claim allows password changes/resets to invalidate other issued sessions; changing your own password returns a fresh cookie so the current device stays signed in.
- **CORS with credentials.** Only origins listed in `CLIENT_ORIGIN` get CORS approval, and `credentials: true` lets the browser send the cookie to them. Cookies are `SameSite=Lax` in development and `SameSite=None; Secure` in production (frontend and API on different domains, HTTPS required).
- **Roles are enforced on the server.** The UI hides owner-only screens for staff, but every protected route checks `requireRole` itself, because a UI can always be bypassed.
- **Login hardening.** bcrypt (cost 10) password hashes that are never returned by the API, the same error for unknown email and wrong password (with equal timing), and a lockout after 5 failed attempts per IP + email for 15 minutes.
- **Password recovery.** "Forgot password?" on the login page emails a one-time link: the token is 32 random bytes, only its SHA-256 hash is stored, it expires after 30 minutes, it can be used once, and a new request replaces the old link. The reply is identical whether or not the email exists, and requests are limited to 3 per IP + email per 15 minutes. Without SMTP settings the link is printed in the server terminal. Users can also change their password while signed in, and owners can reset another account. If an owner is locked out, run `npm run reset-password -- <email> <newPassword>` from `server/` to reset the password and invalidate existing sessions. The command never prints the password.

- **Atomic stock decrement.** A sale runs `findOneAndUpdate({ _id, currentStock: { $gte: qty } }, { $inc: { currentStock: -qty } })`, so the check and the write happen in one operation. A "read → check in JS → save" flow would let two simultaneous sales both pass. Multi-document transactions need a replica set, so if inserting the Sale fails afterwards, a compensating `$inc` restores the stock.
- **Status is computed, not stored.** Forecast status depends on time, recent sales and the festival toggle; storing it would make it stale. Products are forecast on read with **one aggregation for all SKUs** (no N+1 queries).
- **Date-only semantics in the store's timezone.** Sales are stored at 00:00 UTC of the calendar day in `Asia/Kolkata`, so a sale at 01:00 IST lands on the right day and grouping by day is exact.
- **Validation in layers.** Zod validates the shape at the edge (`req.validated`, unknown keys rejected); Mongoose enforces invariants such as `sellingPrice ≥ costPrice`, which must hold even for partial updates; the client validates again only for instant feedback.
- **Zod 4 and `.partial()`.** Defaults are applied only on create, because Zod 4 applies defaults even inside `.partial()`, which would silently reset `currentStock` on a PATCH.
- **Express 5** forwards async errors to the error middleware natively, so there are no try/catch wrappers in controllers.
- **Thin controllers, fat service.** All maths sits in `forecastService.js` as pure functions, which is why it can be unit-tested without a database.
- **Frontend data layer.** An axios interceptor normalises errors; `useAsync` ignores stale responses and keeps previous data during reloads; Context holds only truly global state (festival mode, toasts).

## Known limitations

- **No trend component:** WMA lags a sustained rise or fall. Holt's double exponential smoothing would fix this.
- **Only weekly seasonality is learned.** Annual patterns (summer drinks, Diwali) rely on the manual festival toggle, since 45 days of data cannot reveal a yearly cycle.
- **Safety stock assumes a fixed lead time** and roughly normal daily demand; real supplier delays vary.
- **σ is measured on raw daily sales,** so the weekday/weekend swing counts as variability. This slightly over-sizes safety stock (the safe direction).
- **Whole units only:** loose goods sold by weight (e.g. 0.5 kg sugar) aren't supported.
- **Seed history doesn't reconcile with current stock:** stock is treated as today's count; past restocks aren't recorded.
- **CSV import is synchronous:** fine for a shop's files (up to 20,000 rows); very large imports would need a background job.
- **Restocks aren't logged** as purchase records, so there's no purchase history or supplier ledger.
- **Single store:** one shop per deployment; no multi-store tenancy.
- **Auth limits:** reset emails need SMTP settings in production (otherwise the link only appears in the server log); no email verification on sign-up; the login rate limiter is in-memory (per server process). Password changes/resets invalidate existing tokens through `tokenVersion`; ordinary logout only clears the current browser's cookie.
- **Bundle size:** the client bundle is ~790 KB (mostly Recharts); route-level code splitting would reduce it.

## Future improvements

- Holt-Winters forecasting with backtesting (MAPE per SKU) to choose the model automatically
- Purchase orders and a restock ledger, with supplier lead-time tracking
- Email verification, refresh tokens, and multi-store tenancy
- Direct integrations with billing software (no CSV export step); WhatsApp/SMS low-stock alerts
- Expiry tracking for dairy and other perishables

---

## Development log: Code0 VS Code extension

> *Template: fill in 3–5 concrete activities where you used the Code0 VS Code extension while building this project.*

| # | Activity | What I asked / did | Outcome | Files touched |
|---|---|---|---|---|
| 1 | _e.g. Scaffolding_ | _…_ | _…_ | _…_ |
| 2 | _e.g. Debugging_ | _…_ | _…_ | _…_ |
| 3 | _e.g. Writing tests_ | _…_ | _…_ | _…_ |
| 4 | _(optional)_ | | | |
| 5 | _(optional)_ | | | |

**Reflection.** _What worked well with Code0, where you had to step in or correct it, and what you would do differently._

---

**Author:** Arya Duttagupta · unpetrifiedstone2005
