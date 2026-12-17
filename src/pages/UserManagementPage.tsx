import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { TableSkeleton } from '../components/LoadingSkeleton.tsx';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { extractErrorMessage, rolesApi, usersApi } from '../services/api.ts';
import type { DirectoryUser, RoleSummary, UserStatus } from '../types/index.ts';

export function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [managers, setManagers] = useState<Array<{ _id: string; name: string; email: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<DirectoryUser | null>(null);
  const [viewUser, setViewUser] = useState<DirectoryUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DirectoryUser | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<DirectoryUser | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [generatedResetToken, setGeneratedResetToken] = useState('');

  // Form state for create/edit
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRoleId, setFormRoleId] = useState('');
  const [formStatus, setFormStatus] = useState<UserStatus>('active');
  const [formDepartment, setFormDepartment] = useState('General Operations');
  const [formJobTitle, setFormJobTitle] = useState('Team Member');
  const [formPhone, setFormPhone] = useState('');
  const [formManagerId, setFormManagerId] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await usersApi.list({
        page,
        limit: 10,
        search: search.trim() || undefined,
        role: roleFilter !== 'ALL' ? roleFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        sortBy,
        sortOrder,
      });
      setUsers(data.users);
      setTotalPages(data.totalPages);
      setTotal(data.total);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, statusFilter, sortBy, sortOrder, showToast]);

  const fetchReferenceData = useCallback(async () => {
    try {
      const [rolesRes, managersRes] = await Promise.all([
        rolesApi.listRoles(),
        usersApi.getManagers(),
      ]);
      setRoles(rolesRes.roles);
      setManagers(managersRes.managers);
    } catch {
      // handled silently if restricted
    }
  }, []);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    void fetchReferenceData();
  }, [fetchReferenceData]);

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const openCreateModal = () => {
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    const defaultRole = roles.find((r) => r.slug === 'USER') || roles[0];
    setFormRoleId(defaultRole?._id || defaultRole?.id || '');
    setFormStatus('active');
    setFormDepartment('General Operations');
    setFormJobTitle('Team Member');
    setFormPhone('');
    setFormManagerId('');
    setCreateOpen(true);
  };

  const openEditModal = (u: DirectoryUser) => {
    setFormName(u.name);
    setFormEmail(u.email);
    setFormDepartment(u.department || '');
    setFormJobTitle(u.jobTitle || '');
    setFormPhone(u.phone || '');
    const mgrId =
      typeof u.managerId === 'object' && u.managerId !== null
        ? u.managerId._id
        : typeof u.managerId === 'string'
          ? u.managerId
          : '';
    setFormManagerId(mgrId);
    setFormRoleId(u.role?._id || '');
    setEditUser(u);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await usersApi.create({
        name: formName,
        email: formEmail,
        password: formPassword,
        roleId: formRoleId || undefined,
        status: formStatus,
        department: formDepartment,
        jobTitle: formJobTitle,
        phone: formPhone,
        managerId: formManagerId || null,
      });
      showToast('User account created.', 'success');
      setCreateOpen(false);
      await Promise.all([fetchUsers(), fetchReferenceData()]);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSubmitting(true);
    try {
      await usersApi.update(editUser._id, {
        name: formName,
        email: formEmail,
        department: formDepartment,
        jobTitle: formJobTitle,
        phone: formPhone,
        managerId: formManagerId || null,
      });
      if (formRoleId && formRoleId !== editUser.role?._id) {
        await usersApi.updateRole(editUser._id, formRoleId);
      }
      showToast('User details updated.', 'success');
      setEditUser(null);
      await Promise.all([fetchUsers(), fetchReferenceData()]);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSuspend = async () => {
    if (!suspendTarget) return;
    setSubmitting(true);
    const nextStatus: UserStatus = suspendTarget.status === 'suspended' ? 'active' : 'suspended';
    try {
      await usersApi.updateStatus(suspendTarget._id, nextStatus);
      showToast(
        nextStatus === 'suspended' ? 'Account suspended.' : 'Account reactivated.',
        'success'
      );
      setSuspendTarget(null);
      await fetchUsers();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await usersApi.delete(deleteTarget._id);
      showToast('User permanently deleted.', 'success');
      setDeleteTarget(null);
      await fetchUsers();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateResetToken = async (userId: string) => {
    try {
      const res = await usersApi.issueResetToken(userId);
      setGeneratedResetToken(res.resetToken);
      showToast('One-time password reset token generated (valid 15 min).', 'info');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">User Management</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage organizational accounts, role assignments, manager hierarchy, and status.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-4 w-4" />
            Create User
          </button>
        </div>

        {/* Filters Toolbar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, email, or department..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Roles</option>
              {roles.map((r) => (
                <option key={r._id || r.slug} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'active', 'suspended'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Users Table */}
        {loading ? (
          <TableSkeleton rows={6} />
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <p className="text-base font-semibold text-slate-900">No matching users found</p>
            <p className="mt-1 text-sm text-slate-500">
              Try adjusting your search query or role/status filters, or provision a new user.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add New User
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Name
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort('email')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Email
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-5 py-3.5">Role</th>
                    <th className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Status
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleSort('createdAt')}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        Registration Date
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => {
                    const isSelf = u._id === currentUser?.id;
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.department || 'General'}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-700 font-mono text-xs">{u.email}</td>
                        <td className="px-5 py-3.5">
                          <span className="font-medium text-slate-800">
                            {u.role?.name || 'User'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              u.status === 'active'
                                ? 'text-emerald-700'
                                : u.status === 'suspended'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {u.status === 'active' ? 'Active' : u.status === 'suspended' ? 'Suspended' : 'Pending'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setGeneratedResetToken('');
                                setViewUser(u);
                              }}
                              title="View details"
                              className="p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Edit user"
                              className="p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setSuspendTarget(u)}
                                  title={u.status === 'suspended' ? 'Reactivate user' : 'Suspend user'}
                                  className={`p-2 rounded-md transition-colors ${
                                    u.status === 'suspended'
                                      ? 'text-emerald-600 hover:bg-emerald-50'
                                      : 'text-amber-600 hover:bg-amber-50'
                                  }`}
                                >
                                  {u.status === 'suspended' ? (
                                    <CheckCircle2 className="h-4 w-4" />
                                  ) : (
                                    <Ban className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(u)}
                                  title="Delete user"
                                  className="p-2 rounded-md text-red-600 hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3.5 text-xs text-slate-600">
              <span className="tabular-nums">
                Showing page {page} of {totalPages} · {total} total accounts
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Create User Modal */}
        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">Provision New User</h2>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Work Email</label>
                    <input
                      type="email"
                      required
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Initial Password</label>
                  <input
                    type="password"
                    required
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                  <PasswordStrengthMeter password={formPassword} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                    <select
                      value={formRoleId}
                      onChange={(e) => setFormRoleId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      {roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Manager</label>
                    <select
                      value={formManagerId}
                      onChange={(e) => setFormManagerId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">None</option>
                      {managers.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.email})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={formDepartment}
                      onChange={(e) => setFormDepartment(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
                    <input
                      type="text"
                      value={formJobTitle}
                      onChange={(e) => setFormJobTitle(e.target.value)}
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
                    {submitting ? 'Creating...' : 'Create User'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {editUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
            <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">Edit User Details</h2>
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleUpdateUser} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                    <input
                      type="email"
                      required
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                    <select
                      value={formRoleId}
                      onChange={(e) => setFormRoleId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      {roles.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Manager</label>
                    <select
                      value={formManagerId}
                      onChange={(e) => setFormManagerId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">None</option>
                      {managers
                        .filter((m) => m._id !== editUser._id)
                        .map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                    <input
                      type="text"
                      value={formDepartment}
                      onChange={(e) => setFormDepartment(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
                    <input
                      type="text"
                      value={formJobTitle}
                      onChange={(e) => setFormJobTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditUser(null)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* View User Details Modal */}
        {viewUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">Account Details</h2>
                <button
                  type="button"
                  onClick={() => setViewUser(null)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="font-medium text-slate-900">{viewUser.name}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Email</dt>
                  <dd className="font-mono text-xs text-slate-900">{viewUser.email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Role</dt>
                  <dd className="font-medium text-slate-900">{viewUser.role?.name || 'User'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Status</dt>
                  <dd className="capitalize font-medium text-slate-900">{viewUser.status}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="text-slate-900">{viewUser.department || '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Job Title</dt>
                  <dd className="text-slate-900">{viewUser.jobTitle || '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Last Login</dt>
                  <dd className="font-mono text-xs text-slate-700 tabular-nums">
                    {viewUser.lastLoginAt ? new Date(viewUser.lastLoginAt).toLocaleString() : 'Never'}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => void handleGenerateResetToken(viewUser._id)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Issue One-Time Password Reset Token
                </button>
                {generatedResetToken && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-medium text-amber-900">
                      One-time reset token (expires in 15 min):
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-900 break-all select-all">
                      {generatedResetToken}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(suspendTarget)}
          title={
            suspendTarget?.status === 'suspended'
              ? 'Reactivate User Account'
              : 'Suspend User Account'
          }
          description={
            suspendTarget?.status === 'suspended'
              ? `Restore active access for ${suspendTarget?.name} (${suspendTarget?.email})?`
              : `Suspending ${suspendTarget?.name} immediately revokes active sessions and blocks sign-in.`
          }
          confirmLabel={suspendTarget?.status === 'suspended' ? 'Reactivate' : 'Suspend'}
          danger={suspendTarget?.status !== 'suspended'}
          loading={submitting}
          onConfirm={() => void handleToggleSuspend()}
          onCancel={() => setSuspendTarget(null)}
        />

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete User Account"
          description={`Permanently delete ${deleteTarget?.name} (${deleteTarget?.email})? This action removes credentials and cannot be undone.`}
          confirmLabel="Delete Account"
          danger
          loading={submitting}
          onConfirm={() => void handleDeleteUser()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </DashboardLayout>
  );
}
