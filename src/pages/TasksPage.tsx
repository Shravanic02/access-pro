import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { TableSkeleton } from '../components/LoadingSkeleton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { extractErrorMessage, tasksApi, usersApi } from '../services/api.ts';
import type { DirectoryUser, TaskItem, TaskPriority, TaskStatus } from '../types/index.ts';

export function TasksPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [assignees, setAssignees] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState(searchParams.get('search') || '');

  const [createOpen, setCreateOpen] = useState(false);
  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // New task form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');

  // Progress update form
  const [editStatus, setEditStatus] = useState<TaskStatus>('pending');
  const [editProgress, setEditProgress] = useState(0);
  const [editNotes, setEditNotes] = useState('');

  const roleSlug = user?.role?.slug || 'USER';
  const canCreateTasks = (roleSlug === 'ADMIN' || roleSlug === 'MANAGER') && hasPermission('tasks.create');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await tasksApi.list(
        statusFilter !== 'all' ? { status: statusFilter } : undefined
      );
      setTasks(data.tasks);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  const loadAssignees = useCallback(async () => {
    if (!canCreateTasks) return;
    try {
      if (roleSlug === 'ADMIN') {
        const res = await usersApi.list({ limit: 50, status: 'active' });
        setAssignees(res.users);
      } else if (roleSlug === 'MANAGER') {
        const res = await usersApi.getMyTeam();
        setAssignees(res.members);
      }
    } catch {
      // ignore
    }
  }, [canCreateTasks, roleSlug]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    void loadAssignees();
  }, [loadAssignees]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await tasksApi.create({
        title,
        description,
        priority,
        assignedTo: assignedTo || user?.id || '',
        dueDate: dueDate || null,
      });
      showToast('Task created and assigned.', 'success');
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setDueDate('');
      await loadTasks();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openTaskModal = (task: TaskItem) => {
    setActiveTask(task);
    setEditStatus(task.status);
    setEditProgress(task.progressPercent);
    setEditNotes(task.progressNotes || '');
  };

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    try {
      await tasksApi.updateStatus(activeTask._id, {
        status: editStatus,
        progressPercent: editStatus === 'completed' ? 100 : editProgress,
        progressNotes: editNotes,
      });
      showToast('Task progress updated.', 'success');
      setActiveTask(null);
      await loadTasks();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await tasksApi.delete(deleteTarget._id);
      showToast('Task deleted.', 'success');
      setDeleteTarget(null);
      await loadTasks();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      (t.assignedTo?.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {roleSlug === 'USER' ? 'My Tasks' : 'Task Operations'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {roleSlug === 'USER'
                ? 'Track assigned deliverables and update progress status.'
                : 'Assign tasks, monitor progress, and keep deliverables on schedule.'}
            </p>
          </div>
          {canCreateTasks && (
            <button
              type="button"
              onClick={() => {
                setAssignedTo(assignees[0]?._id || user?.id || '');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or assignees..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'pending', 'in_progress', 'completed', 'blocked'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : filteredTasks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <CheckSquare className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">No tasks found</h2>
            <p className="mt-1 text-sm text-slate-500">
              {canCreateTasks
                ? 'Create a task to assign work to your team.'
                : 'Tasks assigned to you by your manager will appear here.'}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3.5">Task</th>
                    <th className="px-5 py-3.5">Assignee</th>
                    <th className="px-5 py-3.5">Priority</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Progress</th>
                    <th className="px-5 py-3.5">Due Date</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTasks.map((task) => (
                    <tr key={task._id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 max-w-xs">
                        <button
                          type="button"
                          onClick={() => openTaskModal(task)}
                          className="font-medium text-slate-900 hover:text-blue-600 text-left"
                        >
                          {task.title}
                        </button>
                        {task.description && (
                          <p className="text-xs text-slate-500 truncate mt-0.5">{task.description}</p>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        <p className="font-medium text-slate-900">{task.assignedTo?.name || '—'}</p>
                        <p className="text-slate-500">{task.assignedTo?.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium capitalize">
                        <span
                          className={
                            task.priority === 'critical' || task.priority === 'high'
                              ? 'text-red-700'
                              : task.priority === 'medium'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium capitalize">
                        <span
                          className={
                            task.status === 'completed'
                              ? 'text-emerald-700'
                              : task.status === 'blocked'
                                ? 'text-red-700'
                                : task.status === 'in_progress'
                                  ? 'text-blue-700'
                                  : 'text-slate-600'
                          }
                        >
                          {task.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full bg-blue-600"
                              style={{ width: `${task.progressPercent}%` }}
                            />
                          </div>
                          <span className="text-xs font-mono tabular-nums text-slate-600">
                            {task.progressPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openTaskModal(task)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Update
                          </button>
                          {(roleSlug === 'ADMIN' || roleSlug === 'MANAGER') && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(task)}
                              title="Delete task"
                              className="p-1.5 rounded-md text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Create Task Modal */}
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">Assign New Task</h2>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleCreateTask} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Task Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Review quarterly role audit report"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Assignee</label>
                    <select
                      required
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      {assignees.map((a) => (
                        <option key={a._id} value={a._id}>
                          {a.name}
                        </option>
                      ))}
                      {user && !assignees.some((a) => a._id === user.id) && (
                        <option value={user.id}>{user.name} (Self)</option>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting ? 'Creating...' : 'Create Task'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Task Details & Progress Modal */}
        {activeTask && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{activeTask.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Assigned to {activeTask.assignedTo?.name} · {activeTask.priority} priority
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTask(null)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {activeTask.description && (
                <p className="mt-4 text-sm text-slate-600 leading-relaxed">{activeTask.description}</p>
              )}

              <form onSubmit={handleUpdateProgress} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => {
                        const next = e.target.value as TaskStatus;
                        setEditStatus(next);
                        if (next === 'completed') setEditProgress(100);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="blocked">Blocked</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Progress ({editStatus === 'completed' ? 100 : editProgress}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={editStatus === 'completed'}
                      value={editStatus === 'completed' ? 100 : editProgress}
                      onChange={(e) => setEditProgress(Number(e.target.value))}
                      className="w-full mt-2 accent-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Progress Notes</label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Add status update or blocker details..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveTask(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Save Progress'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Task"
          description={`Are you sure you want to delete "${deleteTarget?.title}"?`}
          confirmLabel="Delete Task"
          danger
          loading={submitting}
          onConfirm={() => void handleDeleteTask()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </DashboardLayout>
  );
}
