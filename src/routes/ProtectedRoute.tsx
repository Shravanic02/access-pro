import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { RoleSlug } from '../types/index.ts';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: RoleSlug[];
  requiredPermission?: string;
}

export function getHomeRouteForRole(roleSlug?: RoleSlug | null): string {
  if (roleSlug === 'ADMIN') return '/admin';
  if (roleSlug === 'MANAGER') return '/manager';
  return '/workspace';
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermission,
}: ProtectedRouteProps) {
  const { user, initializing, hasPermission } = useAuth();

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
          <p className="text-sm font-medium text-slate-600">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const roleSlug = user.role?.slug || 'USER';

  if (allowedRoles && !allowedRoles.includes(roleSlug)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">Access Restricted</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your current role ({user.role?.name || roleSlug}) does not permit access to this
            administrative module.
          </p>
          <Link
            to={getHomeRouteForRole(roleSlug)}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Return to my dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">Permission Required</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your role lacks the <span className="font-mono text-slate-900">{requiredPermission}</span>{' '}
            permission required for this view.
          </p>
          <Link
            to={getHomeRouteForRole(roleSlug)}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Return to dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
