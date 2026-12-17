import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, notifications, unreadCount, markNotificationRead } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const roleSlug = user?.role?.slug || 'USER';

  const navItems: NavItem[] = useMemo(() => {
    if (roleSlug === 'ADMIN') {
      return [
        { label: 'Overview', to: '/admin', icon: LayoutDashboard },
        { label: 'User Directory', to: '/admin/users', icon: Users },
        { label: 'Roles & Permissions', to: '/admin/permissions', icon: KeyRound },
        { label: 'Tasks Oversight', to: '/tasks', icon: CheckSquare },
        { label: 'Audit Logs', to: '/admin/audit-logs', icon: Activity },
        { label: 'Profile & Security', to: '/profile', icon: Settings },
      ];
    }
    if (roleSlug === 'MANAGER') {
      return [
        { label: 'Team Dashboard', to: '/manager', icon: LayoutDashboard },
        { label: 'Team Directory', to: '/manager/team', icon: UserCheck },
        { label: 'Team Tasks', to: '/tasks', icon: CheckSquare },
        { label: 'Profile & Security', to: '/profile', icon: Settings },
      ];
    }
    return [
      { label: 'My Workspace', to: '/workspace', icon: LayoutDashboard },
      { label: 'My Tasks', to: '/tasks', icon: CheckSquare },
      { label: 'Profile & Security', to: '/profile', icon: Settings },
    ];
  }, [roleSlug]);

  const breadcrumbs = useMemo(() => {
    const path = location.pathname;
    const map: Record<string, string[]> = {
      '/admin': ['Administration', 'System Overview'],
      '/admin/users': ['Administration', 'User Management'],
      '/admin/permissions': ['Administration', 'Roles & Permissions'],
      '/admin/audit-logs': ['Administration', 'Audit Logs'],
      '/manager': ['Manager Workspace', 'Team Analytics'],
      '/manager/team': ['Manager Workspace', 'Team Directory'],
      '/workspace': ['Workspace', 'Personal Overview'],
      '/tasks': [roleSlug === 'USER' ? 'Workspace' : 'Operations', 'Tasks'],
      '/profile': ['Account', 'Profile & Security'],
    };
    return map[path] || ['AccessPro 360', 'Dashboard'];
  }, [location.pathname, roleSlug]);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    if (roleSlug === 'ADMIN') {
      navigate(`/admin/users?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/tasks?search=${encodeURIComponent(q)}`);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-slate-900 text-slate-200 border-r border-slate-800 transition-all duration-200 lg:static ${
          mobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-[76px]' : 'lg:w-64'}`}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800 shrink-0">
          <Link
            to={roleSlug === 'ADMIN' ? '/admin' : roleSlug === 'MANAGER' ? '/manager' : '/workspace'}
            className="flex items-center gap-2.5 overflow-hidden whitespace-nowrap"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Shield className="h-5 w-5" />
            </div>
            {!collapsed && (
              <span className="font-display text-base font-bold tracking-tight text-white">
                AccessPro 360
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden h-8 w-8 flex items-center justify-center rounded-md text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 shrink-0">
          {!collapsed ? (
            <div className="px-2 py-1.5">
              <p className="text-xs font-medium text-slate-400 truncate">{user?.role?.name || roleSlug}</p>
              <p className="text-xs text-slate-300 truncate mt-0.5">{user?.email}</p>
            </div>
          ) : (
            <div className="flex justify-center">
              <span className="text-xs font-mono font-semibold text-slate-400">{roleSlug.slice(0, 3)}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap">{breadcrumbs[0]}</span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900 truncate">{breadcrumbs[1]}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={roleSlug === 'ADMIN' ? 'Search users...' : 'Search tasks...'}
                aria-label="Quick search"
                className="w-56 lg:w-64 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none transition-colors"
              />
            </form>

            {/* Notifications Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                aria-label="Open notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead('all')}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-sm text-slate-500">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) void markNotificationRead(n._id);
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.isRead ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {n.title}
                            </span>
                            {!n.isRead && (
                              <span className="text-[11px] font-medium text-blue-600 shrink-0">
                                New
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Account Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 hover:bg-slate-50 transition-colors"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-semibold text-white">
                  {initials}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-none truncate max-w-[120px]">
                    {user?.name}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-none">
                    {user?.role?.name || roleSlug}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white shadow-xl z-50 py-1.5">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    Profile &amp; Security
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
