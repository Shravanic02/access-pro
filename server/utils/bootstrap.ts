import { Permission, type IPermission } from '../models/Permission.ts';
import { Role, type IRole } from '../models/Role.ts';

export const DEFAULT_PERMISSIONS: Array<{
  key: string;
  name: string;
  description: string;
  category: IPermission['category'];
}> = [
  { key: 'users.view', name: 'View Users', description: 'View user accounts and directory profiles.', category: 'users' },
  { key: 'users.create', name: 'Create Users', description: 'Provision new user accounts in the organization.', category: 'users' },
  { key: 'users.update', name: 'Update Users', description: 'Edit user profile attributes and manager assignments.', category: 'users' },
  { key: 'users.delete', name: 'Delete Users', description: 'Permanently remove user accounts.', category: 'users' },
  { key: 'users.assign_role', name: 'Assign Roles', description: 'Change user role assignments.', category: 'users' },
  { key: 'users.suspend', name: 'Suspend & Reactivate', description: 'Suspend or reactivate user account access.', category: 'users' },
  { key: 'tasks.create', name: 'Create Tasks', description: 'Create new operational tasks.', category: 'tasks' },
  { key: 'tasks.assign', name: 'Assign Tasks', description: 'Assign tasks to team members.', category: 'tasks' },
  { key: 'tasks.update', name: 'Update Tasks', description: 'Update task status, progress, and details.', category: 'tasks' },
  { key: 'analytics.view', name: 'View Analytics', description: 'Access system and team analytics dashboards.', category: 'analytics' },
  { key: 'audit.view', name: 'View Audit Logs', description: 'Inspect security and operational audit trails.', category: 'audit' },
  { key: 'settings.manage', name: 'Manage Roles & Permissions', description: 'Configure roles and RBAC permission matrices.', category: 'settings' },
];

export const CORE_ADMIN_PERMISSION_KEYS = [
  'users.view',
  'users.create',
  'users.update',
  'users.delete',
  'users.assign_role',
  'users.suspend',
  'analytics.view',
  'audit.view',
  'settings.manage',
];

export async function ensureDefaultRolesAndPermissions(): Promise<{
  permissionsByKey: Map<string, IPermission>;
  rolesBySlug: Map<string, IRole>;
}> {
  const permissionsByKey = new Map<string, IPermission>();

  for (const item of DEFAULT_PERMISSIONS) {
    const doc = await Permission.findOneAndUpdate(
      { key: item.key },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
    permissionsByKey.set(doc.key, doc);
  }

  const allPermissionIds = Array.from(permissionsByKey.values()).map((p) => p._id);
  const managerPermissionKeys = [
    'users.view',
    'tasks.create',
    'tasks.assign',
    'tasks.update',
    'analytics.view',
  ];
  const managerPermissionIds = managerPermissionKeys
    .map((k) => permissionsByKey.get(k)?._id)
    .filter(Boolean);

  const userPermissionIds = ['tasks.update']
    .map((k) => permissionsByKey.get(k)?._id)
    .filter(Boolean);

  const roleDefs = [
    {
      slug: 'ADMIN',
      name: 'Administrator',
      description: 'Full organizational control over users, RBAC permissions, audit logs, and analytics.',
      permissions: allPermissionIds,
      isSystem: true,
      hierarchyLevel: 100,
    },
    {
      slug: 'MANAGER',
      name: 'Manager',
      description: 'Team-scoped oversight for assigned employees, task delegation, and team analytics.',
      permissions: managerPermissionIds,
      isSystem: true,
      hierarchyLevel: 50,
    },
    {
      slug: 'USER',
      name: 'Regular User',
      description: 'Standard workspace access for personal profile management and assigned task updates.',
      permissions: userPermissionIds,
      isSystem: true,
      hierarchyLevel: 10,
    },
  ];

  const rolesBySlug = new Map<string, IRole>();
  for (const def of roleDefs) {
    const role = await Role.findOneAndUpdate(
      { slug: def.slug },
      { $setOnInsert: def },
      { upsert: true, new: true }
    );
    rolesBySlug.set(role.slug, role);
  }

  return { permissionsByKey, rolesBySlug };
}
