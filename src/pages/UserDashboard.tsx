import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertCircle, ArrowUpRight, CheckCircle2, Clock, ListChecks } from 'lucide-react';
import { DashboardSkeleton } from '../components/LoadingSkeleton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { analyticsApi, authApi, extractErrorMessage, tasksApi } from '../services/api.ts';
import type { AuditLogItem, TaskItem } from '../types/index.ts';

export function UserDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState({
    totalTasks: 0,
    completed: 0,
    inProgress: 0,
    pending: 0,
    blocked: 0,
    completionRate: 0,
  });
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [activity, setActivity] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [stats, taskRes, actRes] = await Promise.all([
          analyticsApi.getPersonal(),
          tasksApi.list(),
          authApi.getMyActivity(),
        ]);
        if (!active) return;
        setSummary(stats.summary);
        setTasks(taskRes.tasks);
        setActivity(actRes.logs);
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

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Welcome back, {user?.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {user?.jobTitle || 'Team Member'} · {user?.department || 'Operations'} · Manage your
              tasks and account activity.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/tasks"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Update My Tasks
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              to="/profile"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Profile Settings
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
                  <span className="text-xs font-medium text-slate-500">Assigned Tasks</span>
                  <ListChecks className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {summary.totalTasks}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">In Progress</span>
                  <Clock className="h-4 w-4 text-blue-600" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-blue-700">
                  {summary.inProgress}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Completed</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {summary.completed}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Completion Rate</span>
                  <CheckCircle2 className="h-4 w-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {summary.completionRate}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">My Assigned Tasks</h2>
                  <Link to="/tasks" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    Manage all
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {tasks.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                      You have no tasks assigned right now.
                    </p>
                  ) : (
                    tasks.slice(0, 6).map((task) => (
                      <div key={task._id} className="px-6 py-4 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{task.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {task.priority} priority ·{' '}
                            {task.dueDate
                              ? `Due ${new Date(task.dueDate).toLocaleDateString()}`
                              : 'No deadline'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-xs font-medium ${
                              task.status === 'completed'
                                ? 'text-emerald-700'
                                : task.status === 'blocked'
                                  ? 'text-red-700'
                                  : task.status === 'in_progress'
                                    ? 'text-blue-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            {task.status.replace('_', ' ')}
                          </span>
                          <p className="text-[11px] font-mono tabular-nums text-slate-400">
                            {task.progressPercent}%
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                  <h2 className="text-base font-semibold text-slate-900">Personal Activity</h2>
                  <Link to="/profile" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                    Security settings
                  </Link>
                </div>
                <div className="divide-y divide-slate-100">
                  {activity.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">No recent activity.</p>
                  ) : (
                    activity.slice(0, 7).map((item) => (
                      <div key={item._id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <p className="text-xs font-mono font-semibold text-slate-900 truncate">
                              {item.action}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {item.targetLabel || item.targetType}
                          </p>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {new Date(item.createdAt).toLocaleDateString()}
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
