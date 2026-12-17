export type RoleSlug = 'ADMIN' | 'MANAGER' | 'USER' | string;
export type UserStatus = 'active' | 'suspended' | 'pending';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'blocked';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface PermissionItem {
  _id: string;
  key: string;
  name: string;
  description: string;
  category: 'users' | 'tasks' | 'analytics' | 'audit' | 'settings';
}

export interface RoleSummary {
  id?: string;
  _id?: string;
  name: string;
  slug: RoleSlug;
  description?: string;
  hierarchyLevel: number;
  isSystem?: boolean;
  permissions: string[] | PermissionItem[];
  userCount?: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  department: string;
  jobTitle: string;
  phone: string;
  bio: string;
  managerId: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  role: {
    id: string;
    name: string;
    slug: RoleSlug;
    hierarchyLevel: number;
    permissions: string[];
  } | null;
}

export interface DirectoryUser {
  _id: string;
  name: string;
  email: string;
  status: UserStatus;
  department: string;
  jobTitle: string;
  phone?: string;
  bio?: string;
  managerId?: { _id: string; name: string; email: string } | string | null;
  role?: { _id: string; name: string; slug: RoleSlug; hierarchyLevel: number } | null;
  lastLoginAt?: string | null;
  createdAt: string;
  taskSummary?: {
    total: number;
    completed: number;
    open: number;
  };
}

export interface TaskItem {
  _id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedTo: { _id: string; name: string; email: string; department?: string; jobTitle?: string } | null;
  createdBy: { _id: string; name: string; email: string } | null;
  teamManagerId?: { _id: string; name: string; email: string } | null;
  dueDate: string | null;
  progressPercent: number;
  progressNotes: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogItem {
  _id: string;
  actorId: string | null;
  actorEmail: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: 'user' | 'role' | 'permission' | 'task' | 'auth' | 'system';
  targetId: string;
  targetLabel: string;
  status: 'success' | 'failure' | 'denied';
  ipAddress: string;
  userAgent: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  category: 'security' | 'task' | 'account' | 'system';
  isRead: boolean;
  link: string;
  createdAt: string;
}

export interface HealthResponse {
  status: 'ok' | 'setup_required';
  database: {
    state: 'connected' | 'connecting' | 'not_configured' | 'error';
    mode?: 'atlas' | 'local_embedded' | 'none';
    message: string;
  };
  timestamp: string;
}
