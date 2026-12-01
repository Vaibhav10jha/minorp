import React, { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Truck,
  Package,
  Boxes,
  ReceiptIndianRupee,
  ShoppingCart,
  CreditCard,
  BookOpen,
  ClockAlert,
  Hammer,
  MapPin,
  Wallet,
  BarChart3,
  Bell,
  Settings,
  Building2,
  Search,
  Menu,
  X,
  Plus,
  LogOut,
  UserCircle,
} from 'lucide-react';
import { useAuth, UserRole } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { MaterialXLogo } from '../components/Logo';
import { GlobalSearchModal } from '../components/GlobalSearchModal';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
  badge?: number;
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { settings, unreadNotifications } = useSettings();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const navItems: NavItem[] = [
    { label: 'Dashboard', to: '/', icon: LayoutDashboard },
    { label: 'Customers', to: '/customers', icon: Users },
    { label: 'Suppliers', to: '/suppliers', icon: Building2, roles: ['owner', 'manager', 'accountant'] },
    { label: 'Products', to: '/products', icon: Package },
    { label: 'Inventory', to: '/inventory', icon: Boxes },
    { label: 'Sales & Billing', to: '/sales', icon: ReceiptIndianRupee },
    { label: 'Purchases', to: '/purchases', icon: ShoppingCart, roles: ['owner', 'manager', 'accountant'] },
    { label: 'Payments', to: '/payments', icon: CreditCard },
    { label: 'Customer Ledger', to: '/ledger', icon: BookOpen },
    { label: 'Overdue Payments', to: '/overdue', icon: ClockAlert },
    { label: 'Labour Management', to: '/labour', icon: Hammer, roles: ['owner', 'manager', 'accountant'] },
    { label: 'Deliveries', to: '/deliveries', icon: Truck, roles: ['owner', 'manager', 'billing_staff'] },
    { label: 'Construction Sites', to: '/sites', icon: MapPin },
    { label: 'Expenses', to: '/expenses', icon: Wallet, roles: ['owner', 'manager', 'accountant'] },
    { label: 'Reports & Analytics', to: '/reports', icon: BarChart3, roles: ['owner', 'manager', 'accountant'] },
    { label: 'Notifications', to: '/notifications', icon: Bell, badge: unreadNotifications },
    { label: 'Settings', to: '/settings', icon: Settings },
  ];

  const visibleItems = navItems.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  const currentTitle =
    navItems.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    )?.label || 'MaterialX';

  return (
    <div className="min-h-screen flex bg-[#F7F9FC] text-slate-900">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[260px] bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <MaterialXLogo size={32} />
            <div className="min-w-0">
              <div className="font-display font-bold text-base text-slate-900 tracking-tight leading-none">
                MaterialX
              </div>
              <div className="text-[11px] text-slate-500 truncate mt-1 max-w-[165px]">
                {settings?.shopName || 'Building Material ERP'}
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 shrink-0">
          <div className="flex items-center justify-between gap-2 px-2 py-1.5">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-80"
            >
              <UserCircle className="w-7 h-7 text-slate-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">{user?.name}</div>
                <div className="text-[11px] text-slate-500 capitalize truncate">
                  {user?.role.replace('_', ' ')}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb/Title — Global Search — 1 Primary Action */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-semibold text-base sm:text-lg text-slate-900 truncate">
              {currentTitle}
            </h1>
          </div>

          <div className="flex-1 max-w-md hidden md:block">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-xs text-slate-500 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">Search customers, invoices, products, IDs...</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">Search</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg md:hidden"
              aria-label="Global Search"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/sales?new=1')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Invoice</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
