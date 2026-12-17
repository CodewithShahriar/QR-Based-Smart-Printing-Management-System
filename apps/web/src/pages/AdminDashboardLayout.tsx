import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  LayoutDashboard,
  ListOrdered,
  Printer,
  QrCode,
  BarChart3,
  Settings,
  LogOut,
  Wifi,
} from 'lucide-react';
import { getAdminToken, setAdminToken, SOCKET_URL } from '../lib/api';

const navItems = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/jobs', label: 'Print Jobs', icon: ListOrdered },
  { to: '/admin/printers', label: 'Printers & Agent', icon: Printer },
  { to: '/admin/qr', label: 'Shop QR Code', icon: QrCode },
  { to: '/admin/reports', label: 'Reports & CSV', icon: BarChart3 },
  { to: '/admin/pricing', label: 'Pricing', icon: Settings },
];

export function AdminDashboardLayout() {
  const navigate = useNavigate();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!getAdminToken()) {
      navigate('/admin/login');
      return;
    }
    const socket = io(SOCKET_URL);
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    return () => {
      socket.disconnect();
    };
  }, [navigate]);

  function handleLogout() {
    setAdminToken(null);
    navigate('/admin/login');
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Printer className="h-5 w-5" />
          </div>
          <div>
            <p className="max-w-48 text-sm font-bold leading-tight text-slate-900">Smart QR-Based Printing Management System</p>
            <p className="mt-1 text-xs text-slate-500">Boteshwar Bazar, Sylhet</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Wifi className={`h-4 w-4 ${connected ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className={connected ? 'text-emerald-700' : 'text-slate-500'}>
              {connected ? 'Live updates connected' : 'Connecting...'}
            </span>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            Open Customer Page ↗
          </a>
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
