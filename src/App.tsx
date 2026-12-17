import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AuditLogsPage } from './pages/AuditLogsPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { ManagerDashboard } from './pages/ManagerDashboard.tsx';
import { ManagerTeamPage } from './pages/ManagerTeamPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RolesPermissionsPage } from './pages/RolesPermissionsPage.tsx';
import { TasksPage } from './pages/TasksPage.tsx';
import { UserDashboard } from './pages/UserDashboard.tsx';
import { UserManagementPage } from './pages/UserManagementPage.tsx';
import { getHomeRouteForRole, ProtectedRoute } from './routes/ProtectedRoute.tsx';

function RootRedirect() {
  const { user, initializing } = useAuth();
  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
          <p className="text-sm font-medium text-slate-600">Loading AccessPro 360...</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomeRouteForRole(user.role?.slug)} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<AuthPage initialMode="login" />} />
            <Route path="/register" element={<AuthPage initialMode="register" />} />
            <Route path="/forgot-password" element={<AuthPage initialMode="forgot" />} />
            <Route path="/reset-password" element={<AuthPage initialMode="reset" />} />

            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']} requiredPermission="analytics.view">
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']} requiredPermission="users.view">
                  <UserManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/permissions"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']} requiredPermission="settings.manage">
                  <RolesPermissionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/audit-logs"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']} requiredPermission="audit.view">
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />

            {/* Manager Routes */}
            <Route
              path="/manager"
              element={
                <ProtectedRoute allowedRoles={['MANAGER', 'ADMIN']} requiredPermission="analytics.view">
                  <ManagerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/manager/team"
              element={
                <ProtectedRoute allowedRoles={['MANAGER', 'ADMIN']} requiredPermission="users.view">
                  <ManagerTeamPage />
                </ProtectedRoute>
              }
            />

            {/* Regular User & Shared Authenticated Routes */}
            <Route
              path="/workspace"
              element={
                <ProtectedRoute allowedRoles={['USER', 'MANAGER', 'ADMIN']}>
                  <UserDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tasks"
              element={
                <ProtectedRoute allowedRoles={['USER', 'MANAGER', 'ADMIN']}>
                  <TasksPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['USER', 'MANAGER', 'ADMIN']}>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
