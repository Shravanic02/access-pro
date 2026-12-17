import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, CheckCircle2, Clock, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardSkeleton } from '../components/LoadingSkeleton.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { analyticsApi, extractErrorMessage, tasksApi } from '../services/api.ts';
import type { TaskItem } from '../types/index.ts';

export function ManagerDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({
    teamSize: 0,
    activeMembers: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
  });
  const [statusChart, setStatusChart] = useState<Array<{ name: string; count: number }>>([]);
  const [memberChart, setMemberChart] = useState<
    Array<{ name: string; completed: number; active: number }>
  >([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [teamStats, taskData] = await Promise.all([
          analyticsApi.getTeam(),
          tasksApi.list(),
        ]);
        if (!active) return;
        setSummary(teamStats.summary);
        setStatusChart(teamStats.taskStatusChart);
        setMemberChart(teamStats.memberPerformanceChart);
        setTasks(taskData.tasks);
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

  const pendingList = tasks.filter((t) => t.status !== 'completed').slice(0, 5);
  const completedList = tasks.filter((t) => t.status === 'completed').slice(0, 5);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Manager Team Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Monitor your assigned team members, workload distribution, and task completion velocity.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Assign &amp; Manage Tasks
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/manager/team"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Team Directory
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Assigned Team</span>
                  <Users className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {summary.teamSize}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {summary.activeMembers} active members
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Total Team Tasks</span>
                  <Clock className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {summary.totalTasks}
                </p>
                <p className="mt-1 text-xs text-slate-500">Across your direct reports</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Open / Pending</span>
                  <Clock className="h-4 w-4 text-amber-600" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-amber-700">
                  {summary.pendingTasks}
                </p>
                <p className="mt-1 text-xs text-slate-500">Requires tracking</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Completed Tasks</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {summary.completedTasks}
                </p>
                <p className="mt-1 text-xs text-slate-500">Verified deliverables</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-slate-900">Team Performance by Member</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Completed vs active tasks per assigned employee
                </p>
                <div className="h-72 w-full mt-4">
                  {memberChart.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-500">
                      No team members assigned to you yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={memberChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                        <Tooltip />
                        <Bar dataKey="completed" name="Completed" fill="#16A34A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="active" name="Open" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-semibold text-slate-900">Task Status Breakdown</h2>
                <p className="text-xs text-slate-500 mt-0.5">Current state across team assignments</p>
                <div className="h-72 w-full mt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statusChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Tasks" fill="#0F172A" radius={[4, 4, 0, 0]} barSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Pending &amp; Active Tasks</h2>
                  <Link to="/tasks" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    Open board
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {pendingList.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">No open team tasks.</p>
                  ) : (
                    pendingList.map((task) => (
                      <div key={task._id} className="px-6 py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{task.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {task.assignedTo?.name || 'Unassigned'} · {task.priority} priority
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                          {task.progressPercent}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Recently Completed</h2>
                  <Link to="/tasks" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    View all
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {completedList.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 text-center">No completed tasks yet.</p>
                  ) : (
                    completedList.map((task) => (
                      <div key={task._id} className="px-6 py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{task.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            Completed by {task.assignedTo?.name || 'Team member'}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-emerald-700 shrink-0">
                          Completed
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
