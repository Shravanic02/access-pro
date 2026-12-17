import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Plus, Users } from 'lucide-react';
import { TableSkeleton } from '../components/LoadingSkeleton.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { DashboardLayout } from '../layouts/DashboardLayout.tsx';
import { extractErrorMessage, usersApi } from '../services/api.ts';
import type { DirectoryUser } from '../types/index.ts';

export function ManagerTeamPage() {
  const { showToast } = useToast();
  const [members, setMembers] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await usersApi.getMyTeam();
        if (active) setMembers(res.members);
      } catch (err) {
        if (active) showToast(extractErrorMessage(err), 'error');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [showToast]);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Team Directory</h1>
            <p className="mt-1 text-sm text-slate-600">
              Employees directly assigned to your supervision and their current workload.
            </p>
          </div>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Assign Team Task
          </Link>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : members.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-3 text-base font-semibold text-slate-900">No Team Members Assigned</h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              An administrator can assign employees to report to you from the User Management directory.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {members.map((member) => (
              <div
                key={member._id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 truncate">
                        {member.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {member.jobTitle || 'Team Member'} · {member.department || 'Operations'}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        member.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {member.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-2 text-xs text-slate-600 font-mono truncate">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{member.email}</span>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
                  <div>
                    <p className="text-[11px] text-slate-500">Total Tasks</p>
                    <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900">
                      {member.taskSummary?.total ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Open</p>
                    <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-blue-700">
                      {member.taskSummary?.open ?? 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Completed</p>
                    <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-emerald-700">
                      {member.taskSummary?.completed ?? 0}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
