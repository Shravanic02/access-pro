import React, { useEffect, useState } from 'react';
import { Activity, KeyRound, Save, Shield } from 'lucide-react';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { authApi, extractErrorMessage, setAccessToken } from '../services/api.ts';
import type { AuditLogItem } from '../types/index.ts';

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [activity, setActivity] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setDepartment(user.department || '');
      setJobTitle(user.jobTitle || '');
      setPhone(user.phone || '');
      setBio(user.bio || '');
    }
  }, [user]);

  useEffect(() => {
    authApi
      .getMyActivity()
      .then((res) => setActivity(res.logs))
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await authApi.updateMe({ name, department, jobTitle, phone, bio });
      setUser(res.user);
      showToast('Profile information updated.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      setAccessToken(res.accessToken);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password updated and previous sessions rotated.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Profile &amp; Account Security
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your personal details, password credentials, and review assigned RBAC permissions.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Profile Details Form */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900">Personal Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Job Title</label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 010-2000"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          {/* Role & Password Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center gap-2.5">
                <Shield className="h-5 w-5 text-blue-600" />
                <h2 className="text-base font-semibold text-slate-900">Access &amp; Permissions</h2>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Assigned Role:{' '}
                <span className="font-semibold text-slate-900">{user?.role?.name}</span>{' '}
                <span className="font-mono text-xs text-slate-500">({user?.role?.slug})</span>
              </p>
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-xs font-medium text-slate-500 mb-2">Effective Permissions</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono text-slate-700">
                  {(user?.role?.permissions || []).map((perm) => (
                    <div key={perm} className="truncate py-0.5">
                      {perm}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <form
              onSubmit={handleChangePassword}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-slate-700" />
                <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <PasswordStrengthMeter password={newPassword} />
              </div>

              <button
                type="submit"
                disabled={savingPassword}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>

        {/* Personal Security Activity */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Account Activity</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {activity.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">No recent activity logged.</p>
            ) : (
              activity.slice(0, 10).map((item) => (
                <div key={item._id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Activity className="h-4 w-4 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-slate-900">{item.action}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {item.targetLabel || item.targetType} · IP {item.ipAddress || 'unknown'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                    {new Date(item.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
