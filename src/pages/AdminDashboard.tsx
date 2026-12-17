import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  KeyRound,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardSkeleton } from '../components/LoadingSkeleton.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { analyticsApi, extractErrorMessage } from '../services/api.ts';
import type { AuditLogItem, DirectoryUser } from '../types/index.ts';

const STATUS_COLORS = ['#16A34A', '#DC2626', '#D97706'];

export function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metrics, setMetrics] = useState({
    totalUsers: 0,
    activeUsers: 0,
    suspendedUsers: 0,
    pendingUsers: 0,
    totalManagers: 0,
    totalAdmins: 0,
    recentRegistrations: 0,
    totalTasks: 0,
    completedTasks: 0,
  });
  const [recentUsers, setRecentUsers] = useState<DirectoryUser[]>([]);
  const [recentAuditLogs, setRecentAuditLogs] = useState<AuditLogItem[]>([]);
  const [monthlyTrends, setMonthlyTrends] = useState<
    Array<{ month: string; registrations: number; totalUsers: number }>
  >([]);
  const [statusBreakdown, setStatusBreakdown] = useState<Array<{ name: string; value: number }>>([]);
  const [roleDistribution, setRoleDistribution] = useState<
    Array<{ name: string; slug: string; count: number }>
  >([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [overview, userStats, roleStats] = await Promise.all([
          analyticsApi.getOverview(),
          analyticsApi.getUsers(),
          analyticsApi.getRoles(),
        ]);
        if (!active) return;
        setMetrics(overview.metrics);
        setRecentUsers(overview.recentUsers);
        setRecentAuditLogs(overview.recentAuditLogs);
        setMonthlyTrends(userStats.monthlyTrends);
        setStatusBreakdown(userStats.statusBreakdown);
        setRoleDistribution(roleStats.distribution);
      } catch (err) {
        if (active) setError(extractErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    { label: 'Total Users', value: metrics.totalUsers, icon: Users, tone: 'text-slate-900' },
    { label: 'Active Users', value: metrics.activeUsers, icon: UserCheck, tone: 'text-emerald-700' },
    { label: 'Suspended Users', value: metrics.suspendedUsers, icon: UserX, tone: 'text-red-700' },
    { label: 'Total Managers', value: metrics.totalManagers, icon: ShieldCheck, tone: 'text-blue-700' },
    { label: 'Administrators', value: metrics.totalAdmins, icon: KeyRound, tone: 'text-slate-900' },
    { label: 'Recent (7d)', value: metrics.recentRegistrations, icon: UserPlus, tone: 'text-slate-900' },
  ];

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              System Overview &amp; Governance
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live directory metrics, role distribution, and security audit telemetry from MongoDB.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Manage Users
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/admin/permissions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Role Matrix
            </Link>
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Audit Trail
            </Link>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <DashboardSkeleton />
        ) : (
          <>
            {/* 6 KPI Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-500">{card.label}</span>
                      <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                    </div>
                    <p className={`mt-3 text-2xl font-bold font-mono tabular-nums ${card.tone}`}>
                      {card.value}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Primary Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      User Growth &amp; Monthly Registrations
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Cumulative accounts and new sign-ups over the past 6 months
                    </p>
                  </div>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlyTrends}>
                      <defs>
                        <linearGradient id="growthGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="totalUsers"
                        name="Total Users"
                        stroke="#2563EB"
                        strokeWidth={2}
                        fill="url(#growthGrad)"
                      />
                      <Area
                        type="monotone"
                        dataKey="registrations"
                        name="New Registrations"
                        stroke="#0F172A"
                        strokeWidth={2}
                        fill="transparent"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-6">
                  <h2 className="text-base font-semibold text-slate-900">
                    Role Distribution
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Accounts assigned per RBAC role
                  </p>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={roleDistribution} layout="vertical" margin={{ left: 10, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={100}
                        tick={{ fontSize: 12, fill: '#334155' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '8px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" name="Users" fill="#0F172A" radius={[0, 6, 6, 0]} barSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Secondary Analytics & Activity Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Active vs Inactive */}
              <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-slate-900">Account Status</h2>
                <p className="text-xs text-slate-500 mt-0.5">Active vs suspended accounts</p>
                <div className="h-56 w-full mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusBreakdown}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {statusBreakdown.map((entry, idx) => (
                          <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
                  {statusBreakdown.map((item, idx) => (
                    <div key={item.name}>
                      <p className="text-xs text-slate-500">{item.name}</p>
                      <p
                        className="mt-0.5 text-base font-bold font-mono tabular-nums"
                        style={{ color: STATUS_COLORS[idx % STATUS_COLORS.length] }}
                      >
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recently Registered Users */}
              <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Recent Registrations</h2>
                  <Link to="/admin/users" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    View all
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 flex-1">
                  {recentUsers.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">No registered users yet.</p>
                  ) : (
                    recentUsers.map((u) => (
                      <div key={u._id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{u.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {u.role?.name || 'User'} · {u.email}
                          </p>
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Recent Audit Activity */}
              <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Recent Audit Events</h2>
                  <Link to="/admin/audit-logs" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    Full log
                  </Link>
                </div>
                <div className="divide-y divide-slate-100 flex-1">
                  {recentAuditLogs.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">No audit activity recorded yet.</p>
                  ) : (
                    recentAuditLogs.slice(0, 6).map((log) => (
                      <div key={log._id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                              {log.action}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {log.actorEmail} · {log.targetLabel || log.targetType}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-medium shrink-0 ${
                            log.status === 'success'
                              ? 'text-emerald-700'
                              : log.status === 'denied'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
