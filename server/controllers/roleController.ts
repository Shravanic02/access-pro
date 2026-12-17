import type { Request, Response } from 'express';
import { Permission } from '../models/Permission.ts';
import { Role } from '../models/Role.ts';
import { User } from '../models/User.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { CORE_ADMIN_PERMISSION_KEYS, ensureDefaultRolesAndPermissions } from '../utils/bootstrap.ts';

export async function listRoles(_req: Request, res: Response): Promise<void> {
  await ensureDefaultRolesAndPermissions();

  const [roles, userCounts] = await Promise.all([
    Role.find()
      .populate('permissions', 'key name description category')
      .sort({ hierarchyLevel: -1, name: 1 })
      .lean(),
    User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
  ]);

  const countsMap = new Map(userCounts.map((c) => [String(c._id), c.count as number]));
  const enriched = roles.map((r) => ({
    ...r,
    userCount: countsMap.get(String(r._id)) || 0,
  }));

  res.json({ roles: enriched });
}

export async function createRole(req: Request, res: Response): Promise<void> {
  const slug = String(req.body.slug).trim().toUpperCase();
  const existing = await Role.findOne({ slug });
  if (existing) {
    res.status(409).json({ error: 'ROLE_EXISTS', message: 'A role with this slug already exists.' });
    return;
  }

  const hierarchyLevel = Math.min(95, Math.max(1, Number(req.body.hierarchyLevel || 25)));
  const requestedPermIds = Array.isArray(req.body.permissionIds) ? req.body.permissionIds : [];

  const validPerms = await Permission.find({ _id: { $in: requestedPermIds } });
  const role = await Role.create({
    name: String(req.body.name).trim(),
    slug,
    description: String(req.body.description).trim(),
    hierarchyLevel,
    isSystem: false,
    permissions: validPerms.map((p) => p._id),
  });

  const populated = await Role.findById(role._id)
    .populate('permissions', 'key name description category')
    .lean();

  await recordAuditLog({
    req,
    action: 'ROLE_CREATED',
    targetType: 'role',
    targetId: role._id.toString(),
    targetLabel: role.slug,
    status: 'success',
    metadata: { permissionCount: validPerms.length },
  });

  res.status(201).json({ role: populated });
}

export async function updateRole(req: Request, res: Response): Promise<void> {
  const role = await Role.findById(req.params.id);
  if (!role) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Role not found.' });
    return;
  }

  if (typeof req.body.name === 'string') role.name = req.body.name.trim();
  if (typeof req.body.description === 'string') role.description = req.body.description.trim();

  if (typeof req.body.hierarchyLevel === 'number' && !role.isSystem) {
    role.hierarchyLevel = Math.min(95, Math.max(1, req.body.hierarchyLevel));
  }

  await role.save();

  const populated = await Role.findById(role._id)
    .populate('permissions', 'key name description category')
    .lean();

  await recordAuditLog({
    req,
    action: 'ROLE_UPDATED',
    targetType: 'role',
    targetId: role._id.toString(),
    targetLabel: role.slug,
    status: 'success',
  });

  res.json({ role: populated });
}

export async function listPermissions(_req: Request, res: Response): Promise<void> {
  await ensureDefaultRolesAndPermissions();
  const permissions = await Permission.find().sort({ category: 1, key: 1 }).lean();
  res.json({ permissions });
}

export async function updateRolePermissions(req: Request, res: Response): Promise<void> {
  const role = await Role.findById(req.params.id);
  if (!role) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Role not found.' });
    return;
  }

  const requestedIds: string[] = Array.isArray(req.body.permissionIds)
    ? req.body.permissionIds.map(String)
    : [];

  const validPermissions = await Permission.find({ _id: { $in: requestedIds } });

  // Prevent locking out ADMIN system role from core security & governance capabilities
  if (role.slug === 'ADMIN') {
    const selectedKeys = new Set(validPermissions.map((p) => p.key));
    const missingCore = CORE_ADMIN_PERMISSION_KEYS.filter((k) => !selectedKeys.has(k));
    if (missingCore.length > 0) {
      res.status(400).json({
        error: 'CORE_ADMIN_PERMISSIONS_REQUIRED',
        message: `Administrator role must retain core governance permissions (${missingCore.join(', ')}).`,
      });
      return;
    }
  }

  // Prevent granting system-level privilege escalation permissions to non-Admin roles unless intentional?
  // Wait: Administrators can configure permissions for roles, while users cannot assign themselves admin permissions.
  // Also enforce that USER role cannot be given 'settings.manage' or 'users.assign_role' to prevent self-escalation accidents.
  if (role.slug === 'USER') {
    const dangerousKeys = new Set(['settings.manage', 'users.assign_role', 'users.delete']);
    const unsafe = validPermissions.find((p) => dangerousKeys.has(p.key));
    if (unsafe) {
      res.status(400).json({
        error: 'PRIVILEGE_ESCALATION_GUARD',
        message: `Cannot assign administrative permission "${unsafe.key}" to the base USER role.`,
      });
      return;
    }
  }

  role.permissions = validPermissions.map((p) => p._id);
  await role.save();

  // Invalidate active sessions for users with this role so permission changes apply immediately
  await User.updateMany({ role: role._id }, { $inc: { tokenVersion: 1 } });

  const populated = await Role.findById(role._id)
    .populate('permissions', 'key name description category')
    .lean();

  await recordAuditLog({
    req,
    action: 'ROLE_PERMISSIONS_UPDATED',
    targetType: 'permission',
    targetId: role._id.toString(),
    targetLabel: role.slug,
    status: 'success',
    metadata: { permissions: validPermissions.map((p) => p.key) },
  });

  res.json({ role: populated });
}
