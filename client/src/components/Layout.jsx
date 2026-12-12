import { NavLink, Outlet } from 'react-router-dom';
import { FileUp, LayoutDashboard, Package, ShoppingCart, Sparkles, Store } from 'lucide-react';
import { useFestival } from '../hooks/useFestival.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/import', label: 'Import', icon: FileUp },
];

function FestivalToggle() {
  const { festival, setFestival } = useFestival();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={festival}
      onClick={() => setFestival(!festival)}
      title="Boosts forecasts: 1.5× for seasonal SKUs, 1.15× for everything else"
      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        festival ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
      }`}
    >
      <Sparkles className="size-3.5" />
      Festival mode
      <span className={`relative h-4 w-7 rounded-full transition ${festival ? 'bg-amber-500' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${festival ? 'left-3.5' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export default function Layout() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Store className="size-4.5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Kirana<span className="text-brand-600">Projector</span>
            </span>
          </div>

          <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="size-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto">
            <FestivalToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
