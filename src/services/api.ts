import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type {
  AuditLogItem,
  AuthUser,
  DirectoryUser,
  HealthResponse,
  NotificationItem,
  PermissionItem,
  RoleSummary,
  TaskItem,
  TaskPriority,
  TaskStatus,
  UserStatus,
} from '../types/index.ts';

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function registerUnauthorizedHandler(cb: () => void): void {
  onUnauthorizedCallback = cb;
}

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

async function attemptTokenRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ accessToken: string }>(
        '/api/auth/refresh',
        {},
        {
          withCredentials: true,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }
      )
      .then((res) => {
        const nextToken = res.data.accessToken || null;
        inMemoryAccessToken = nextToken;
        return nextToken;
      })
      .catch(() => {
        inMemoryAccessToken = null;
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const url = original?.url || '';

    const isAuthRoute =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/claim-admin');

    if (status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      const newToken = await attemptTokenRefresh();
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
      if (onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(err: unknown, fallback = 'Operation failed. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; error?: string } | undefined;
    if (data?.message) return data.message;
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const systemApi = {
  getHealth: () => api.get<HealthResponse>('/health').then((r) => r.data),
};

export const authApi = {
  getBootstrapStatus: () => api.get<{ needsAdminClaim: boolean }>('/auth/bootstrap-status').then((r) => r.data),
  claimAdmin: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    jobTitle?: string;
  }) => api.post<{ accessToken: string; user: AuthUser }>('/auth/claim-admin', payload).then((r) => r.data),
  register: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    jobTitle?: string;
  }) => api.post<{ accessToken: string; user: AuthUser }>('/auth/register', payload).then((r) => r.data),
  login: (payload: { email: string; password: string }) =>
    api.post<{ accessToken: string; user: AuthUser }>('/auth/login', payload).then((r) => r.data),
  refresh: () => api.post<{ accessToken: string; user: AuthUser }>('/auth/refresh').then((r) => r.data),
  logout: () => api.post<{ message: string }>('/auth/logout').then((r) => r.data),
  forgotPassword: (email: string) =>
    api.post<{ message: string }>('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload: { token: string; newPassword: string }) =>
    api.post<{ message: string }>('/auth/reset-password', payload).then((r) => r.data),
  getMe: () => api.get<{ user: AuthUser }>('/auth/me').then((r) => r.data),
  updateMe: (payload: {
    name?: string;
    department?: string;
    jobTitle?: string;
    phone?: string;
    bio?: string;
  }) => api.put<{ user: AuthUser }>('/auth/me', payload).then((r) => r.data),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    api.post<{ message: string; accessToken: string }>('/auth/change-password', payload).then((r) => r.data),
  getNotifications: () =>
    api.get<{ notifications: NotificationItem[]; unreadCount: number }>('/auth/notifications').then((r) => r.data),
  markNotificationRead: (id: string) =>
    api.patch<{ message: string }>(`/auth/notifications/${id}/read`).then((r) => r.data),
  getMyActivity: () => api.get<{ logs: AuditLogItem[] }>('/auth/my-activity').then((r) => r.data),
};

export const usersApi = {
  list: (params: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) =>
    api
      .get<{ users: DirectoryUser[]; total: number; page: number; totalPages: number }>('/users', { params })
      .then((r) => r.data),
  create: (payload: {
    name: string;
    email: string;
    password: string;
    roleId?: string;
    roleSlug?: string;
    status?: UserStatus;
    department?: string;
    jobTitle?: string;
    phone?: string;
    managerId?: string | null;
  }) => api.post<{ user: DirectoryUser }>('/users', payload).then((r) => r.data),
  getById: (id: string) => api.get<{ user: DirectoryUser }>(`/users/${id}`).then((r) => r.data),
  update: (
    id: string,
    payload: {
      name?: string;
      email?: string;
      department?: string;
      jobTitle?: string;
      phone?: string;
      bio?: string;
      managerId?: string | null;
    }
  ) => api.put<{ user: DirectoryUser }>(`/users/${id}`, payload).then((r) => r.data),
  delete: (id: string) => api.delete<{ message: string }>(`/users/${id}`).then((r) => r.data),
  updateRole: (id: string, roleId: string) =>
    api.patch<{ user: DirectoryUser }>(`/users/${id}/role`, { roleId }).then((r) => r.data),
  updateStatus: (id: string, status: UserStatus) =>
    api.patch<{ user: DirectoryUser }>(`/users/${id}/status`, { status }).then((r) => r.data),
  issueResetToken: (id: string) =>
    api
      .post<{ resetToken: string; expiresInMinutes: number; message: string }>(`/users/${id}/reset-token`)
      .then((r) => r.data),
  getManagers: () =>
    api
      .get<{ managers: Array<{ _id: string; name: string; email: string; department: string }> }>('/users/managers')
      .then((r) => r.data),
  getMyTeam: () => api.get<{ members: DirectoryUser[] }>('/users/my-team').then((r) => r.data),
};

export const rolesApi = {
  listRoles: () => api.get<{ roles: RoleSummary[] }>('/roles').then((r) => r.data),
  createRole: (payload: {
    name: string;
    slug: string;
    description: string;
    hierarchyLevel: number;
    permissionIds: string[];
  }) => api.post<{ role: RoleSummary }>('/roles', payload).then((r) => r.data),
  updateRole: (id: string, payload: { name?: string; description?: string; hierarchyLevel?: number }) =>
    api.put<{ role: RoleSummary }>(`/roles/${id}`, payload).then((r) => r.data),
  listPermissions: () => api.get<{ permissions: PermissionItem[] }>('/permissions').then((r) => r.data),
  updateRolePermissions: (id: string, permissionIds: string[]) =>
    api.put<{ role: RoleSummary }>(`/roles/${id}/permissions`, { permissionIds }).then((r) => r.data),
};

export const tasksApi = {
  list: (params?: { status?: string; priority?: string }) =>
    api.get<{ tasks: TaskItem[] }>('/tasks', { params }).then((r) => r.data),
  create: (payload: {
    title: string;
    description?: string;
    priority: TaskPriority;
    assignedTo: string;
    dueDate?: string | null;
  }) => api.post<{ task: TaskItem }>('/tasks', payload).then((r) => r.data),
  update: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      priority?: TaskPriority;
      status?: TaskStatus;
      assignedTo?: string;
      dueDate?: string | null;
    }
  ) => api.put<{ task: TaskItem }>(`/tasks/${id}`, payload).then((r) => r.data),
  updateStatus: (
    id: string,
    payload: { status: TaskStatus; progressPercent?: number; progressNotes?: string }
  ) => api.patch<{ task: TaskItem }>(`/tasks/${id}/status`, payload).then((r) => r.data),
  delete: (id: string) => api.delete<{ message: string }>(`/tasks/${id}`).then((r) => r.data),
};

export const analyticsApi = {
  getOverview: () =>
    api
      .get<{
        metrics: {
          totalUsers: number;
          activeUsers: number;
          suspendedUsers: number;
          pendingUsers: number;
          totalManagers: number;
          totalAdmins: number;
          recentRegistrations: number;
          totalTasks: number;
          completedTasks: number;
        };
        recentUsers: DirectoryUser[];
        recentAuditLogs: AuditLogItem[];
      }>('/analytics/overview')
      .then((r) => r.data),
  getUsers: () =>
    api
      .get<{
        monthlyTrends: Array<{ month: string; registrations: number; totalUsers: number }>;
        statusBreakdown: Array<{ name: string; value: number }>;
      }>('/analytics/users')
      .then((r) => r.data),
  getRoles: () =>
    api
      .get<{
        distribution: Array<{ name: string; slug: string; count: number }>;
      }>('/analytics/roles')
      .then((r) => r.data),
  getTeam: () =>
    api
      .get<{
        summary: {
          teamSize: number;
          activeMembers: number;
          totalTasks: number;
          completedTasks: number;
          pendingTasks: number;
        };
        taskStatusChart: Array<{ name: string; count: number }>;
        memberPerformanceChart: Array<{ name: string; completed: number; active: number }>;
      }>('/analytics/team')
      .then((r) => r.data),
  getPersonal: () =>
    api
      .get<{
        summary: {
          totalTasks: number;
          completed: number;
          inProgress: number;
          pending: number;
          blocked: number;
          completionRate: number;
        };
      }>('/analytics/personal')
      .then((r) => r.data),
};

export const auditApi = {
  list: (params: { page?: number; limit?: number; search?: string; action?: string; status?: string }) =>
    api
      .get<{
        logs: AuditLogItem[];
        total: number;
        page: number;
        totalPages: number;
        actions: string[];
      }>('/audit-logs', { params })
      .then((r) => r.data),
};
