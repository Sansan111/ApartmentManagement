import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const OWNER_NAV = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Buildings & Units', href: '/buildings' },
  { label: 'Contracts', href: '/contracts' },
  { label: 'Invoices', href: '/invoices' },
  { label: 'Meter Readings', href: '/meter-readings' },
  { label: 'Payments', href: '/payments' },
  { label: 'Maintenance', href: '/maintenance' },
  { label: 'Chat', href: '/chat' },
  { label: 'Announcements', href: '/announcements' },
  { label: 'Parcels', href: '/parcels' },
  { label: 'Staff', href: '/staff' },
  { label: 'Settings', href: '/settings' },
];

const STAFF_NAV = [
  { label: 'Buildings & Units', href: '/buildings' },
  { label: 'Contracts', href: '/contracts' },
  { label: 'Invoices', href: '/invoices' },
  { label: 'Meter Readings', href: '/meter-readings' },
  { label: 'Payments', href: '/payments' },
  { label: 'Maintenance', href: '/maintenance' },
  { label: 'Chat', href: '/chat' },
  { label: 'Announcements', href: '/announcements' },
  { label: 'Parcels', href: '/parcels' },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const nav = user?.role === 'owner' ? OWNER_NAV : STAFF_NAV;

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-56 flex-shrink-0 bg-gray-900 text-gray-100 flex flex-col">
        <div className="px-4 py-5 border-b border-gray-700">
          <span className="text-sm font-semibold text-white">Apt Management</span>
          <p className="text-xs text-gray-400 mt-0.5 capitalize">{user?.role}</p>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {nav.map((item) => (
            <NavLink
              key={item.href}
              to={item.href}
              className={({ isActive }) =>
                `block px-4 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-4 py-4 border-t border-gray-700">
          <p className="text-xs text-gray-400 truncate">{user?.name}</p>
          <button
            onClick={handleLogout}
            className="mt-1 text-xs text-red-400 hover:text-red-300"
          >
            Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
