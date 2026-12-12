import { useLayoutEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { FileUp, KeyRound, LayoutDashboard, LogOut, Moon, Package, ShoppingCart, Sparkles, Store, Sun, Users } from 'lucide-react';
import { useFestival } from '../hooks/useFestival.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import ChangePasswordModal from './ChangePasswordModal.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/import', label: 'Import', icon: FileUp, ownerOnly: true },
  { to: '/users', label: 'Users', icon: Users, ownerOnly: true },
];

function readDarkModePreference() {
  try {
    return window.localStorage.getItem('darkMode') === 'true';
  } catch (error) {
    console.warn('Unable to read dark mode preference from localStorage.', error);
    return false;
  }
}

function DarkModeToggle() {
  const [darkMode, setDarkMode] = useState(readDarkModePreference);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  function toggleDarkMode() {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    try {
      window.localStorage.setItem('darkMode', String(nextDarkMode));
    } catch (error) {
      console.warn('Unable to save dark mode preference to localStorage.', error);
    }
  }

  const ModeIcon = darkMode ? Sun : Moon;
  return (
    <button
      type="button"
      aria-pressed={darkMode}
      onClick={toggleDarkMode}
      title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
      className="btn-secondary rounded-full px-3 py-1.5 text-xs dark:text-[#0b1120]"
    >
      <ModeIcon className="size-3.5" />
      Dark mode
    </button>
  );
}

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
        festival ? 'border-accent-400 bg-accent-100 text-accent-600 dark:border-amber-300 dark:bg-amber-50 dark:text-amber-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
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

function UserMenu() {
  const { user, logout } = useAuth();
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  if (!user) return null; // e.g. the moment between signing out and the redirect to /login
  const initials = user.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
  return (
    <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
      <span className="flex size-8 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700" aria-hidden="true">
        {initials}
      </span>
      <div className="hidden text-right leading-tight sm:block">
        <p className="text-sm font-medium text-slate-700">{user.name}</p>
        <p className="text-xs text-slate-500 capitalize">{user.role}</p>
      </div>
      <div className="flex items-center">
        <button onClick={() => setChangePasswordOpen(true)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Change password">
          <KeyRound className="size-4" />
        </button>
        <button onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800" title="Sign out" aria-label="Sign out">
          <LogOut className="size-4" />
        </button>
      </div>
      {changePasswordOpen && <ChangePasswordModal open onClose={() => setChangePasswordOpen(false)} />}
    </div>
  );
}

export default function Layout() {
  const { isOwner } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[#ece6dc] bg-[#fffdf9]/90 backdrop-blur dark:border-slate-200 dark:bg-white/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Store className="size-4.5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Kirana<span className="text-brand-600">Projector</span>
            </span>
          </div>

          <nav className="order-3 flex w-full flex-nowrap gap-1 overflow-x-auto sm:order-none sm:w-auto sm:overflow-visible">
            {NAV.filter((item) => isOwner || !item.ownerOnly).map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-1.5 text-sm font-medium transition ${
                    isActive ? 'border-accent-400 text-brand-700' : 'border-transparent text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                <Icon className="size-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <DarkModeToggle />
            <FestivalToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
