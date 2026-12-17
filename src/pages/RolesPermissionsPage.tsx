import React, { useCallback, useEffect, useState } from 'react';
import { Check, KeyRound, Plus, Save, Shield, X } from 'lucide-react';
import { TableSkeleton } from '../components/LoadingSkeleton.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { extractErrorMessage, rolesApi } from '../services/api.ts';
import type { PermissionItem, RoleSummary } from '../types/index.ts';

export function RolesPermissionsPage() {
  const { showToast } = useToast();
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [selectedPermIds, setSelectedPermIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleSlug, setNewRoleSlug] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleLevel, setNewRoleLevel] = useState(30);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        rolesApi.listRoles(),
        rolesApi.listPermissions(),
      ]);
      setRoles(rolesRes.roles);
      setPermissions(permsRes.permissions);

      const active =
        rolesRes.roles.find((r) => (r._id || r.id) === selectedRoleId) || rolesRes.roles[0];
      if (active) {
        const id = active._id || active.id || '';
        setSelectedRoleId(id);
        const ids = Array.isArray(active.permissions)
          ? active.permissions.map((p) => (typeof p === 'string' ? p : p._id))
          : [];
        setSelectedPermIds(new Set(ids));
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectRole = (role: RoleSummary) => {
    const id = role._id || role.id || '';
    setSelectedRoleId(id);
    const ids = Array.isArray(role.permissions)
      ? role.permissions.map((p) => (typeof p === 'string' ? p : p._id))
      : [];
    setSelectedPermIds(new Set(ids));
  };

  const togglePerm = (permId: string) => {
    setSelectedPermIds((prev) => {
      const next = new Set(prev);
      if (next.has(permId)) next.delete(permId);
      else next.add(permId);
      return next;
    });
  };

  const handleSavePermissions = async () => {
    if (!selectedRoleId) return;
    setSaving(true);
    try {
      await rolesApi.updateRolePermissions(selectedRoleId, Array.from(selectedPermIds));
      showToast('Role permissions updated and enforced.', 'success');
      await loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await rolesApi.createRole({
        name: newRoleName,
        slug: newRoleSlug.toUpperCase(),
        description: newRoleDesc,
        hierarchyLevel: newRoleLevel,
        permissionIds: [],
      });
      showToast('Custom role created.', 'success');
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleSlug('');
      setNewRoleDesc('');
      const createdId = res.role._id || res.role.id || '';
      setSelectedRoleId(createdId);
      await loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeRole = roles.find((r) => (r._id || r.id) === selectedRoleId);

  const groupedPermissions = permissions.reduce<Record<string, PermissionItem[]>>((acc, p) => {
    if (!acc[p.category]) acc[p.category] = [];
    acc[p.category].push(p);
    return acc;
  }, {});

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Roles &amp; RBAC Permissions
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Configure backend-enforced permissions per role with privilege escalation safeguards.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Custom Role
          </button>
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Roles List */}
            <div className="lg:col-span-4 space-y-3">
              {roles.map((r) => {
                const id = r._id || r.id || '';
                const isSelected = id === selectedRoleId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectRole(r)}
                    className={`w-full text-left rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Shield className={`h-4 w-4 ${isSelected ? 'text-blue-600' : 'text-slate-400'}`} />
                        <span className="font-semibold text-slate-900">{r.name}</span>
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {r.userCount ?? 0} users
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{r.description}</p>
                    <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span>{r.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span>Level {r.hierarchyLevel}</span>
                      {r.isSystem && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>System Role</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Permission Matrix */}
            <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {activeRole ? `${activeRole.name} Permissions` : 'Permissions'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {selectedPermIds.size} of {permissions.length} permissions enabled
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving || !activeRole}
                  onClick={() => void handleSavePermissions()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Permissions'}
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {Object.entries(groupedPermissions).map(([category, perms]) => (
                  <div key={category} className="p-6">
                    <h3 className="text-xs font-semibold text-slate-500 capitalize mb-3 flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5" />
                      {category} Capabilities
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {perms.map((perm) => {
                        const checked = selectedPermIds.has(perm._id);
                        return (
                          <button
                            key={perm._id}
                            type="button"
                            onClick={() => togglePerm(perm._id)}
                            className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                              checked
                                ? 'border-blue-200 bg-blue-50/40'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3 w-3" />}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900">{perm.name}</p>
                              <p className="text-[11px] font-mono text-slate-500 mt-0.5">{perm.key}</p>
                              <p className="text-xs text-slate-600 mt-1 leading-snug">
                                {perm.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {createOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="text-lg font-semibold text-slate-900">Create Custom Role</h2>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleCreateRole} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Role Name</label>
                  <input
                    type="text"
                    required
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    placeholder="Security Auditor"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Slug</label>
                    <input
                      type="text"
                      required
                      value={newRoleSlug}
                      onChange={(e) => setNewRoleSlug(e.target.value.toUpperCase())}
                      placeholder="AUDITOR"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hierarchy (1–95)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={95}
                      value={newRoleLevel}
                      onChange={(e) => setNewRoleLevel(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                  <textarea
                    required
                    rows={3}
                    value={newRoleDesc}
                    onChange={(e) => setNewRoleDesc(e.target.value)}
                    placeholder="Read-only compliance and audit log access."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    Create Role
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
