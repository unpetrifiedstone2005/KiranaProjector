# KiranaProjector: Smart Inventory & Demand Forecasting

> A MERN application that tells a kirana store owner **what to reorder, how much, and when**, using an explainable statistical forecast built from the store's own sales history.

![KiranaProjector dashboard](docs/dashboard.png)

**Live demo:** _add link after deployment_ · **Demo logins:** see [Getting started](#2-install-seed-run)

---

## Table of contents

1. [Problem](#problem)
2. [Features](#features)
3. [Tech stack](#tech-stack)
4. [Architecture](#architecture)
5. [The forecasting engine](#the-forecasting-engine)
6. [Getting started](#getting-started)
7. [Importing real data](#importing-real-data)
8. [Accounts, roles and passwords](#accounts-roles-and-passwords)
9. [API reference](#api-reference)
10. [Testing](#testing)
11. [Design decisions](#design-decisions)
12. [Known limitations](#known-limitations)
13. [Future improvements](#future-improvements)
14. [AI-assisted development and the Code0 log](#ai-assisted-development-and-the-code0-log)

---

## Problem - RazorPay SaaS problem

Small kirana stores carry hundreds of SKUs but reorder by guesswork. They run out of fast movers such as milk and Maggi, and they over-stock slow sellers that tie up cash. Affordable tools that turn historical sales into demand forecasts and reorder decisions are rare.

**KiranaProjector** lets the owner manage SKUs, log daily sales, and get:

- a **7-day demand forecast** per SKU (with weekend patterns and a festival toggle)
- **days of stock remaining**, **safety stock** and **reorder point**
- a **reorder list sorted by urgency**, with the exact quantity to order

## Features

| Area | What it does |
|---|---|
| **SKU management** | Create, edit and delete products (name, SKU code, category, unit, stock, cost/selling price, supplier lead time, seasonal flag). Search by name/SKU, filter by category and by stock status (*Stockout Risk*, *Healthy*, *Overstocked*). |
| **Sales logging** | **Daily sales sheet**: every product on one screen; type the day's quantities and save them together (all-or-nothing, Enter jumps to the next row, over-stock warnings while typing). Or log a **single sale**. Stock is decremented **atomically** and can never go below zero, even with concurrent requests. Price is snapshotted at sale time. |
| **CSV import** | Import **products** (create/update by SKU code) and **sales history** from Excel or billing-app exports. Every row is validated first; any error means nothing is imported, and you get the line numbers. Flexible headers (`SKU`, `Qty`, `MRP`, `Bill Date`…), ₹/comma-formatted numbers, DD-MM-YYYY dates. Re-uploading never double-counts. |
| **Forecast & reorder engine** | Weighted moving average, learned weekend multiplier, festival boost, safety stock, reorder point, order-up-to quantity, and four-way classification. Pure Node.js, no Python service. |
| **Dashboard** | KPI cards (Total SKUs, Critical alerts, Overstocked, Inventory value), a reorder table with **Mark Restocked**, and a Recharts chart of 14 days of actual sales vs. 7 days of forecast. |
| **Accounts & roles** | Login with a JWT in an **httpOnly cookie**, bcrypt-hashed passwords, first-run **"Set up shop"** for the owner, **owner** and **staff** roles enforced on the server, an owner-only **Users** page, login rate limiting. |
| **Password recovery** | Logged-out **"Forgot password?"** sends a one-time reset link (30 minutes, single use); owners can reset a staff member's password; a command-line recovery for a locked-out owner. |
| **Look & feel** | Warm "kirana ledger" light theme and a "kirana at night" dark mode (toggle in the header, remembered per browser), responsive tables, loading skeletons. |
| **Festival mode** | One header toggle re-forecasts the whole app (×1.5 for seasonal SKUs, ×1.15 for everything else). |
| **Seed data** | 15 real Indian kirana SKUs with 45 days of synthetic Poisson-distributed sales, including weekend spikes, trends and deliberately overstocked items, plus demo owner and staff logins. |

## Tech stack

- **Database:** MongoDB (local or Atlas) + Mongoose 9
- **Backend:** Node.js (ES modules), Express 5, Zod 4 (validation), centralised error middleware, JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, CORS allow-list with credentials, `nodemailer` for reset emails
- **Frontend:** React 19 (Vite), Tailwind CSS v4, Recharts, Lucide icons, React Router, Axios
- **Testing:** Vitest, Supertest, mongodb-memory-server (server); React Testing Library + jsdom (client)

## Architecture

```
┌──────────────────────── client (React + Vite) ─────────────────────────┐
│ pages/        Login · ForgotPassword · ResetPassword · Dashboard ·      │
│               Inventory · Sales · Import · Users                        │
│ components/   Layout · RequireAuth · KpiCards · ReorderTable ·          │
│               ForecastChart · ProductTable · DailySalesSheet · …        │
│ hooks/        useAuth · useAsync · useDebounce · useFestival · useToast │
│ api/          axios instance (cookies, error normalising) + modules     │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ JSON / CSV over HTTP  (/api/*)
┌────────────────────────────────▼──────── server (Express 5) ────────────┐
│ app.js        CORS allow-list · cookie parser · JSON body · routes      │
│ routes/       URL → requireAuth / requireRole → validate → controller   │
│ middleware/   auth · rateLimit · validate (Zod) · errorHandler          │
│ controllers/  HTTP concerns only: read req.validated, shape responses   │
│ services/     forecastService (maths) · importService (CSV) ·           │
│               authService (JWT, cookies) · mailService (reset emails)   │
│ models/       Product · Sale · User                                     │
│ utils/        ApiError · store-timezone dates · CSV parser              │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ Mongoose
                         ┌───────▼───────┐
                         │   MongoDB     │  products · sales · users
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
│   ├── server.js             # checks JWT_SECRET, connects DB, starts listening, graceful shutdown
│   ├── seed.js               # 15 SKUs × 45 days of sales + demo logins
│   ├── scripts/              # resetPassword.js (owner recovery)
│   ├── config/               # db.js, constants.js (categories, units, statuses, roles)
│   ├── models/               # Product.js, Sale.js, User.js
│   ├── services/             # forecastService, importService, authService, mailService
│   ├── controllers/          # product, sale, analytics, import, auth, user
│   ├── routes/               # index (access rules) + one router per resource
│   ├── middleware/           # auth.js, rateLimit.js, validate.js, errorHandler.js
│   ├── validators/           # Zod schemas
│   ├── utils/                # ApiError.js, dates.js, csv.js
│   └── tests/                # unit + API tests, helpers/testDb.js
└── client/
    └── src/
        ├── api/  components/  hooks/  pages/  utils/
        └── App.jsx · main.jsx · index.css (theme tokens, light + dark)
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

Create **`server/.env`** (it is git-ignored and must never be committed):

```dotenv
PORT=5000
# Local:  mongodb://127.0.0.1:27017/kiranaprojector
# Atlas:  mongodb+srv://<user>:<password>@<cluster>.mongodb.net/kiranaprojector?retryWrites=true&w=majority
MONGO_URI=mongodb://127.0.0.1:27017/kiranaprojector
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173
STORE_TIMEZONE=Asia/Kolkata
# Required. Generate: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=<long random string>
```

Create **`client/.env`** from the example:

```bash
cp client/.env.example client/.env      # Windows: copy client\.env.example client\.env
```

> ⚠️ The database name in `MONGO_URI` must **not** end in `_test`. The test suite uses `<your db>_test` and wipes it; if the app uses that database too, your accounts and data disappear after every test run.

All server variables:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `5000` | API port |
| `MONGO_URI` | *(required)* | Keep the database name (`/kiranaprojector`) before the `?`, or Mongoose uses a database called `test`. URL-encode special characters in the password (`@` → `%40`) |
| `NODE_ENV` | `development` | `production` switches cookies to `SameSite=None; Secure` |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allow-list; comma-separate several origins (e.g. local + deployed frontend). No trailing slash |
| `JWT_SECRET` | *(required)* | Signs login tokens. The server refuses to start without it (and requires ≥ 32 characters in production) |
| `JWT_EXPIRES_IN` | `7d` | Login lifetime |
| `STORE_TIMEZONE` | `Asia/Kolkata` | Decides which calendar day a sale belongs to |
| `APP_URL` | first `CLIENT_ORIGIN` | Frontend address used in password-reset links |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | *(unset)* | Email settings for reset links (e.g. Gmail with an app password, port 587). If unset, the link is printed in the server terminal, which is fine for local development |
| `SEED_OWNER_PASSWORD` / `SEED_STAFF_PASSWORD` | `owner12345` / `staff12345` | Passwords for the demo logins created by the seed |
| `MONGO_TEST_URI` | *(unset)* | Optional explicit test database; its name must contain `test` |

### 2. Install, seed, run

```bash
npm run install:all   # root + server + client
npm run seed          # wipes and loads 15 SKUs + 45 days of sales; adds demo logins if there are no users
npm run dev           # API on :5000, frontend on :5173
```

Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`, so the login cookie matches `CLIENT_ORIGIN`) and sign in. Health check: http://localhost:5000/api/health.

**Demo logins** (created by `npm run seed` only when the database has no users yet, so re-seeding never resets real accounts):

| Role | Email | Password | Can do |
|---|---|---|---|
| Owner | `owner@kiranaprojector.local` | `owner12345` | Everything: products, imports, users |
| Staff | `staff@kiranaprojector.local` | `staff12345` | View stock and dashboard, log sales, mark deliveries |

On an empty database without seeding, the login page opens on **Set up shop**, which creates the owner account.

> The seed is deterministic (fixed PRNG seed), so every run gives the same data: 3 critical, 3 reorder-soon, 3 overstocked and 6 healthy SKUs.

### Troubleshooting

| Symptom | Fix |
|---|---|
| `MONGO_URI is not set` / `JWT_SECRET is not set` | `server/.env` is missing or incomplete (on Windows, check it isn't saved as `.env.txt`) |
| `Cannot find package …` / `'vite' is not recognized` | Run `npm install` inside `server/` or `client/` (or `npm run install:all`) |
| Atlas timeout / `bad auth` | Add your IP under *Network Access*; URL-encode special characters in the password |
| `querySrv ECONNREFUSED` | DNS issue: switch DNS to 8.8.8.8, or use the non-SRV (`mongodb://`) connection string |
| `Invalid namespace specified: /…` | Double slash in `MONGO_URI` (`.net//kiranaprojector`); use a single `/` |
| Accounts vanish / "Set up shop" appears again after `npm test` | `MONGO_URI` points at a `…_test` database; rename it (see the warning above) and re-seed |
| Login succeeds but bounces back to the login page | Open the app at `http://localhost:5173` and make `CLIENT_ORIGIN` match it exactly |
| "Too many failed logins" | 5 wrong attempts lock that email for 15 minutes; restarting the server clears it |
| No password-reset email | Without SMTP settings, the link is printed in the server terminal (`[mail] …`) |
| Seeded data not visible in Compass | Open the database named in the server's `MongoDB connected: …` line, then refresh |
| `ENOSPC` while testing | Only happens with the in-memory test database download; free disk space or set `MONGO_URI` so tests use your MongoDB |

## Importing real data

The seed is synthetic. To run KiranaProjector on a real shop's data, open **Import** in the app (owner only):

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

## Accounts, roles and passwords

| | Owner | Staff |
|---|---|---|
| View dashboard, stock, forecasts | ✓ | ✓ |
| Log sales, mark deliveries (restock) | ✓ | ✓ |
| Add / edit / delete products | ✓ | — |
| CSV import | ✓ | — |
| Manage accounts (Users page) | ✓ | — |

- **First run:** with no accounts, the login page opens on **Set up shop**, which creates the owner. After that, there is no open sign-up: the owner creates staff accounts on the Users page.
- **Forgot password (logged out):** "Forgot password?" on the sign-in form emails a one-time link. It works once, expires after 30 minutes, and resetting signs out every session. The reply is the same whether or not the email has an account. In development without SMTP, the link is printed in the server terminal.
- **Owner resets a staff password:** Users page → **Reset password**; the staff member is signed out everywhere and signs in with the new password.
- **Locked-out owner:** run from `server/`:
  ```bash
  npm run reset-password -- owner@yourshop.in newpassword123
  ```

## API reference

Base URL: `/api`. All routes except `/health`, `/auth/setup-status`, `/auth/setup`, `/auth/login`, `/auth/logout`, `/auth/forgot-password` and `/auth/reset-password` need a login (httpOnly cookie, or `Authorization: Bearer <token>` for API clients). **Owner-only:** creating/editing/deleting products, `/import/*`, `/users/*`. Missing login → `401 UNAUTHENTICATED`; wrong role → `403 FORBIDDEN`.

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
| GET / POST | `/users` | List / create accounts *(owner)* | 200 / 201 | 403, 409 |
| POST | `/users/:id/reset-password` | `{ newPassword }`; reset another account's password and sign out its sessions *(owner)* | 200 | 403, 404, 409 `CANNOT_RESET_SELF` |
| DELETE | `/users/:id` | Remove an account *(owner; not yourself, not the last owner)* | 200 | 403, 404, 409 |
| GET | `/products?search=&category=&stockStatus=&festival=` | List with forecast attached. `stockStatus`: `stockout_risk` \| `healthy` \| `overstocked` | 200 | 400 |
| POST | `/products` | Create *(owner)* | 201 + `Location` | 400, 403, 409 `DUPLICATE_KEY` |
| GET | `/products/:id` | One product + forecast | 200 | 400, 404 |
| PATCH | `/products/:id` | Partial update *(owner)* | 200 | 400, 403, 404, 409 |
| DELETE | `/products/:id` | Delete product **and its sales** *(owner)* | 200 | 403, 404 |
| POST | `/products/:id/restock` | `{ quantity? }`; omitted → engine's recommended qty | 200 | 404, 409 `NO_RESTOCK_NEEDED` |
| GET | `/sales?productId=&from=&to=&page=&limit=` | Paginated, newest first | 200 | 400 |
| POST | `/sales` | `{ productId, quantity, date? }` (date `YYYY-MM-DD`, defaults to today) | 201 | 400, 404, 409 `INSUFFICIENT_STOCK` |
| POST | `/sales/bulk` | Daily sheet: `{ date?, items: [{ productId, quantity }] }`, all-or-nothing | 201 | 400, 409 `BULK_SALE_FAILED` (details carry `productId`) |
| POST | `/import/products` | Body: CSV text (`Content-Type: text/csv`); upsert by SKU *(owner)* | 200 | 400 (row errors), 413 |
| POST | `/import/sales` | Body: CSV text; historical sales, idempotent per SKU + day *(owner)* | 200 | 400 (row errors), 413 |
| GET | `/analytics/summary?festival=` | KPI cards | 200 | 400 |
| GET | `/analytics/reorders?festival=` | SKUs needing reorder, most urgent first | 200 | 400 |
| GET | `/analytics/forecast/:id?festival=` | 14 days actual + 7 days forecast + metrics | 200 | 400, 404 |
| GET | `/analytics/config` | Forecast model parameters | 200 | — |

## Testing

```bash
npm test                   # server, then client
npm test --prefix server   # 100 server tests
npm test --prefix client   # 28 client tests (no database needed)
```

**Which database the server tests use:** `MONGO_TEST_URI` if set; otherwise the same server as `MONGO_URI` (local or Atlas) with a separate database named `<your db>_test`, which is wiped between tests and dropped at the end; only if neither is set, a temporary in-memory MongoDB (downloaded on first use). The suite prints the database it connects to, and refuses to run against a database whose name doesn't contain `test`.

**What's covered (128 tests)**

Server (`server/tests/`):

- `forecastService.test.js` (27, pure): WMA weighting, standard deviation, learned weekend ratio (clamping and fallbacks), day indices summing to a 7-day week, festival multipliers, every classification branch, hand-calculated ROP / safety stock / order quantity, zero-demand and short-history edge cases, urgency sorting.
- `importValidation.test.js` (14, pure): CSV quoting/CRLF/BOM handling, header aliases, flexible and impossible dates, messy-value normalisation, row-numbered errors, duplicate SKUs, summing repeated sales rows, unknown SKUs, the history window.
- `api.test.js` (24): CRUD, validation details, duplicate SKUs, partial updates that don't reset fields, the price rule on PATCH, regex-safe search, status filtering, cascading delete, stock deduction, overselling refused with stock untouched, **concurrent sales never pushing stock below zero**, date validation, pagination, recommended/explicit restock, KPI counts, reorder ordering, chart shape, festival effect, 404 / malformed-JSON handling.
- `import.test.js` (11): daily sheet saves and merges, **all-or-nothing rollback** when one item is short, product upsert, sales import that leaves stock untouched yet feeds the forecast, **re-import without double-counting**, row errors importing nothing.
- `auth.test.js` (15): first-run setup, httpOnly cookie flags, bcrypt storage, identical errors for unknown email vs wrong password, `/me` + logout, Bearer tokens, **login lockout after 5 failures**, 401 for missing / forged / expired tokens and deleted users, **staff blocked (403) from catalogue changes, imports and users**, owner account management, **CORS allow-list with credentials**.
- `forgotPassword.test.js` (7): identical reply for unknown emails (no email sent), a 64-character token emailed while only its hash is stored, reset signs out old sessions and swaps old/new passwords, single-use tokens, only the newest link works, expired and made-up tokens rejected, a 4th request in 15 minutes blocked.
- `passwords.test.js` (2): owner resets a staff password and the old session is signed out; staff can't reset, owners can't reset themselves here, unknown users return 404.

Client (`client/src/`, React Testing Library + jsdom, API mocked):

- `components/RequireAuth.test.jsx` (6): redirect to login when logged out, staff kept out of owner pages, logout on an expired session.
- `pages/LoginPage.test.jsx` (6): sign in, server errors under the right field, first-run setup, the Sign in / Set up shop switch.
- `pages/ForgotPasswordPage.test.jsx` (7): "Forgot password?" link, generic confirmation, rate-limit error, expired/missing-token screen, mismatched passwords, successful reset.
- `components/Layout.test.jsx` (5): owner-only links hidden from staff, sign out, edit/delete buttons hidden from staff.
- `utils/format.test.js` (4): INR formatting with Indian grouping, ∞ days, UTC-safe dates.

## Design decisions

- **Atomic stock decrement.** A sale runs `findOneAndUpdate({ _id, currentStock: { $gte: qty } }, { $inc: { currentStock: -qty } })`, so the check and the write happen in one operation. A "read → check in JS → save" flow would let two simultaneous sales both pass. Multi-document transactions need a replica set, so if inserting the Sale fails afterwards, a compensating `$inc` restores the stock. The daily sheet applies the same rule per item and rolls every item back if one fails.
- **Status is computed, not stored.** Forecast status depends on time, recent sales and the festival toggle; storing it would make it stale. Products are forecast on read with **one aggregation for all SKUs** (no N+1 queries).
- **Date-only semantics in the store's timezone.** Sales are stored at 00:00 UTC of the calendar day in `Asia/Kolkata`, so a sale at 01:00 IST lands on the right day and grouping by day is exact.
- **Validation in layers.** Zod validates the shape at the edge (`req.validated`, unknown keys rejected); Mongoose enforces invariants such as `sellingPrice ≥ costPrice`, which must hold even for partial updates; the client validates again only for instant feedback.
- **Zod 4 and `.partial()`.** Defaults are applied only on create, because Zod 4 applies defaults even inside `.partial()`, which would silently reset `currentStock` on a PATCH.
- **JWT in an httpOnly cookie, not localStorage.** JavaScript can't read the cookie, so a cross-site-scripting bug can't steal the session. The frontend learns who is logged in by asking `/auth/me`. The user is re-loaded from the database on every request, so deleting a user or changing a role takes effect immediately. A `tokenVersion` claim lets a password reset sign out every session issued before it.
- **CORS with credentials.** Only origins listed in `CLIENT_ORIGIN` get CORS approval, and `credentials: true` lets the browser send the cookie to them. Cookies are `SameSite=Lax` in development and `SameSite=None; Secure` in production (frontend and API on different domains, HTTPS required).
- **Roles are enforced on the server.** The UI hides owner-only screens for staff, but every protected route checks `requireRole` itself, because a UI can always be bypassed.
- **Login hardening.** bcrypt (cost 10) password hashes that are never returned by the API, the same error for unknown email and wrong password (with equal timing), and a lockout after 5 failed attempts per IP + email for 15 minutes.
- **Password reset by email link only.** Reset tokens are 32 random bytes; only their SHA-256 hash is stored, they expire after 30 minutes, work once, and a new request replaces the old link. Requests are limited to 3 per IP + email per 15 minutes. Changing your own password always goes through your email, so a stolen session alone can't lock you out.
- **Express 5** forwards async errors to the error middleware natively, so there are no try/catch wrappers in controllers.
- **Thin controllers, fat services.** The maths sits in `forecastService.js` and the CSV logic in `importService.js` as pure functions, which is why they can be unit-tested without a database.
- **Theming through tokens.** Colours are Tailwind v4 CSS variables in `index.css`; dark mode remaps the palette inside a `.dark` scope, so components need no per-colour `dark:` classes and light mode is never affected.
- **Frontend data layer.** An axios interceptor normalises errors and logs out on an expired session; `useAsync` ignores stale responses and keeps previous data during reloads; Context holds only truly global state (auth, festival mode, toasts).

## Known limitations

- **No trend component:** WMA lags a sustained rise or fall. Holt's double exponential smoothing would fix this.
- **Only weekly seasonality is learned.** Annual patterns (summer drinks, Diwali) rely on the manual festival toggle, since 45 days of data cannot reveal a yearly cycle.
- **Safety stock assumes a fixed lead time** and roughly normal daily demand; real supplier delays vary.
- **σ is measured on raw daily sales,** so the weekday/weekend swing counts as variability. This slightly over-sizes safety stock (the safe direction).
- **Whole units only:** loose goods sold by weight (e.g. 0.5 kg sugar) aren't supported.
- **Seed history doesn't reconcile with current stock:** stock is treated as today's count; past restocks aren't recorded.
- **Restocks aren't logged** as purchase records, so there's no purchase history or supplier ledger.
- **CSV import is synchronous:** fine for a shop's files (up to 20,000 rows); very large imports would need a background job.
- **Single store:** one shop per deployment; no multi-store tenancy.
- **Auth limits:** reset emails need SMTP settings in production (otherwise the link only appears in the server log); no email verification; the rate limiters are in-memory (per server process); ordinary logout clears only the current browser's cookie.
- **Bundle size:** the client bundle is ~800 KB (mostly Recharts); route-level code splitting would reduce it.

## Future improvements

- Holt-Winters forecasting with backtesting (MAPE per SKU) to choose the model automatically
- Purchase orders and a restock ledger, with supplier lead-time tracking
- Email verification, refresh tokens, and multi-store tenancy
- Security headers (`helmet`), a general API rate limit, and start-up validation of all environment variables
- A CI workflow running the tests on every push; deployment (Render + Vercel)
- Direct integrations with billing software (no CSV export step); WhatsApp/SMS low-stock alerts
- Expiry tracking for dairy and other perishables

---

## AI-assisted development and the Code0 log

This project was built with AI assistance. I used **Claude** (Anthropic) to plan the build in phases and to write most of the initial backend, frontend, tests and documentation. I ran everything locally, set up MongoDB Atlas, debugged the Windows-specific problems (environment files, disk space, line endings, Git), and decided what to build next. I then used the **Code0 (CodeZero) VS Code extension** to extend and polish the app.

### How I used Code0

I worked in Code0's plan mode: one change per request, review the plan, approve it, then run the build and tests myself before committing. Every request set the same rules: only touch the files I name, don't change props, API calls or data flow, keep existing labels and aria-labels (the tests rely on them), add no packages, and run no terminal commands. Each approved plan is recorded in [`.code0/tasks/`](.code0/tasks/):

| # | Code0 plan (log) | What I asked | Result | What I checked or changed |
|---|---|---|---|---|
| 1 | [`6b1d7e6d`](.code0/tasks/6b1d7e6dcefa7ecc4366e5ab.md) | Replace the dashboard's first-load spinner with skeleton placeholders (4 KPI cards and a 5-row table) without changing behaviour | Added a reusable `Skeleton` component and used it on the dashboard | Ran the build and client tests; the other pages still use the existing `Spinner` |
| 2 | [`6b1d860b`](.code0/tasks/6b1d860ba25f3964b64a0980.md) | A warm "kirana ledger" light theme: new fonts, warm neutrals, a turmeric accent, limited to four files | Light theme restyled | It broke dark mode (light header, invisible nav text, white buttons), which led to plan 3 |
| 3 | [`6b1d871d`](.code0/tasks/6b1d871d64032c3550532532.md) | Fix dark mode in `index.css` only, as a warm "kirana at night" palette, covering every hard-coded light surface, without changing light mode | Dark palette replaced; dark-only overrides added for the header, buttons, inputs, tables and chart | Checked every page in both modes; light mode unchanged |
| 4 | [`6b1d8f61`](.code0/tasks/6b1d8f6164032c355053299f.md) | Server: sign out other devices via a token version, a change-password endpoint, owner reset of staff passwords, a recovery script, and tests | All three tasks done: endpoints, `npm run reset-password` script, `passwords.test.js` | Reviewed the token-version check (it must not break existing logins); ran the server tests |
| 5 | [`6b1d9399`](.code0/tasks/6b1d9399cefa7ecc4366f0e4.md) | Client: API helpers, a change-password dialog in the user menu, an owner "Reset password" dialog on the Users page | Done | Later I decided your own password should only change through an emailed "Forgot password?" link, so I removed the in-app dialog and its endpoint and kept the owner reset |
| 6 | [`6b1d94b7`](.code0/tasks/6b1d94b7d7eb80308e122a61.md) | Tests for the change-password dialog, and README updates for password management | Done | The dialog and its tests were removed with plan 5's dialog; I deleted the leftover files and updated the README |
| 7 | [`6b1d9676`](.code0/tasks/6b1d9676d7eb80308e122b15.md) | A Sign in / Set up shop switch on the login page, limited to `LoginPage.jsx` and its test | Done, with updated tests | Checked "Set up shop" shows a message instead of creating an account once the shop exists |

### What I learned

- **Plan mode worked as a safety net.** Once, Code0 tried to run a command that wasn't in the approved plan (`Set-Location` with a mistyped project path); it was blocked. From then on, my requests said "run no terminal commands", and I ran the build and tests myself.
- **Check what the tool is reading.** At one point Code0 reported that `Layout.jsx` had no sign-out button and `UsersPage.jsx` didn't exist. It was reading an older copy of the project, and it **stopped to ask** rather than inventing the files. I removed the old copies, refreshed its index and redid the affected work.
- **Narrow requests beat broad ones.** Naming exact files and listing what must not change gave clean results; the broad light-theme change is the one that broke dark mode.
- **AI changes still need review.** Running the full test suite before each commit caught regressions, and reading the diffs caught dead code left behind after I changed direction (plans 5 and 6).
---

**Author:** Arya Duttagupta · unpetrifiedstone2005