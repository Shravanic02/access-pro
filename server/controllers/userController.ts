import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { RefreshToken } from '../models/RefreshToken.ts';
import { Role } from '../models/Role.ts';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';
import { createNotification, recordAuditLog } from '../services/auditService.ts';
import { generateOpaqueToken, hashPassword, hashToken } from '../utils/crypto.ts';

function sanitizeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listUsers(req: Request, res: Response): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const roleSlug = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
  const sortField = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const allowedSortFields = new Set(['name', 'email', 'status', 'createdAt', 'lastLoginAt']);
  const safeSortField = allowedSortFields.has(sortField) ? sortField : 'createdAt';

  const filter: Record<string, unknown> = {};

  if (search) {
    const safeRegex = new RegExp(sanitizeRegex(search), 'i');
    filter.$or = [{ name: safeRegex }, { email: safeRegex }, { department: safeRegex }];
  }

  if (status && ['active', 'suspended', 'pending'].includes(status)) {
    filter.status = status;
  }

  if (roleSlug && roleSlug !== 'ALL') {
    const roleDoc = await Role.findOne({ slug: roleSlug });
    if (roleDoc) {
      filter.role = roleDoc._id;
    } else {
      res.json({ users: [], total: 0, page, totalPages: 1 });
      return;
    }
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate('role', 'name slug hierarchyLevel')
      .populate('managerId', 'name email')
      .sort({ [safeSortField]: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.json({
    users,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}

export async function createUser(req: Request, res: Response): Promise<void> {
  const email = String(req.body.email).trim().toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({ error: 'EMAIL_EXISTS', message: 'A user with this email already exists.' });
    return;
  }

  let targetRole = null;
  if (req.body.roleId) {
    targetRole = await Role.findById(String(req.body.roleId));
  } else if (req.body.roleSlug) {
    targetRole = await Role.findOne({ slug: String(req.body.roleSlug).toUpperCase() });
  } else {
    targetRole = await Role.findOne({ slug: 'USER' });
  }

  if (!targetRole) {
    res.status(400).json({ error: 'INVALID_ROLE', message: 'Specified role does not exist.' });
    return;
  }

  if (targetRole.hierarchyLevel > (req.authUser?.hierarchyLevel || 0)) {
    res.status(403).json({
      error: 'PRIVILEGE_ESCALATION_BLOCKED',
      message: 'You cannot assign a role higher than your own.',
    });
    return;
  }

  let managerId: Types.ObjectId | null = null;
  if (req.body.managerId) {
    const manager = await User.findById(String(req.body.managerId)).populate('role');
    if (!manager) {
      res.status(400).json({ error: 'INVALID_MANAGER', message: 'Selected manager was not found.' });
      return;
    }
    managerId = manager._id;
  }

  const passwordHash = await hashPassword(String(req.body.password));
  const created = await User.create({
    name: String(req.body.name).trim(),
    email,
    passwordHash,
    role: targetRole._id,
    status: req.body.status || 'active',
    department: String(req.body.department || 'General Operations').trim(),
    jobTitle: String(req.body.jobTitle || 'Team Member').trim(),
    phone: String(req.body.phone || '').trim(),
    managerId,
  });

  const populated = await User.findById(created._id)
    .populate('role', 'name slug hierarchyLevel')
    .populate('managerId', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: 'USER_CREATED',
    targetType: 'user',
    targetId: created._id.toString(),
    targetLabel: created.email,
    status: 'success',
    metadata: { assignedRole: targetRole.slug, status: created.status },
  });

  await createNotification({
    userId: created._id,
    title: 'Account Provisioned',
    message: `Your AccessPro 360 account has been created with the ${targetRole.name} role.`,
    category: 'account',
  });

  res.status(201).json({ user: populated });
}

export async function getUserById(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.params.id)
    .populate('role', 'name slug hierarchyLevel')
    .populate('managerId', 'name email')
    .lean();

  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  res.json({ user });
}

export async function updateUser(req: Request, res: Response): Promise<void> {
  const updates: Record<string, unknown> = {};
  if (typeof req.body.name === 'string') updates.name = req.body.name.trim();
  if (typeof req.body.email === 'string') updates.email = req.body.email.trim().toLowerCase();
  if (typeof req.body.department === 'string') updates.department = req.body.department.trim();
  if (typeof req.body.jobTitle === 'string') updates.jobTitle = req.body.jobTitle.trim();
  if (typeof req.body.phone === 'string') updates.phone = req.body.phone.trim();
  if (typeof req.body.bio === 'string') updates.bio = req.body.bio.trim();

  if (req.body.managerId === null) {
    updates.managerId = null;
  } else if (typeof req.body.managerId === 'string') {
    if (req.body.managerId === req.params.id) {
      res.status(400).json({ error: 'INVALID_MANAGER', message: 'A user cannot be their own manager.' });
      return;
    }
    const mgr = await User.findById(req.body.managerId);
    if (!mgr) {
      res.status(400).json({ error: 'INVALID_MANAGER', message: 'Selected manager not found.' });
      return;
    }
    updates.managerId = mgr._id;
  }

  if (updates.email) {
    const conflict = await User.findOne({ email: updates.email, _id: { $ne: req.params.id } });
    if (conflict) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Another user already uses this email.' });
      return;
    }
  }

  const updated = await User.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  )
    .populate('role', 'name slug hierarchyLevel')
    .populate('managerId', 'name email')
    .lean();

  if (!updated) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  await recordAuditLog({
    req,
    action: 'USER_UPDATED',
    targetType: 'user',
    targetId: req.params.id,
    targetLabel: updated.email,
    status: 'success',
    metadata: { updatedFields: Object.keys(updates) },
  });

  res.json({ user: updated });
}

export async function updateUserRole(req: Request, res: Response): Promise<void> {
  const targetUser = await User.findById(req.params.id).populate('role');
  if (!targetUser) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  const nextRole = await Role.findById(String(req.body.roleId));
  if (!nextRole) {
    res.status(404).json({ error: 'ROLE_NOT_FOUND', message: 'Target role not found.' });
    return;
  }

  if (nextRole.hierarchyLevel > (req.authUser?.hierarchyLevel || 0)) {
    res.status(403).json({
      error: 'PRIVILEGE_ESCALATION_BLOCKED',
      message: 'You cannot assign a role above your own privilege level.',
    });
    return;
  }

  const prevRole = targetUser.role as unknown as { _id: Types.ObjectId; slug: string; name: string };
  if (prevRole?.slug === 'ADMIN' && nextRole.slug !== 'ADMIN') {
    const activeAdmins = await User.countDocuments({
      role: prevRole._id,
      status: 'active',
    });
    if (activeAdmins <= 1) {
      res.status(400).json({
        error: 'LAST_ADMIN_PROTECTION',
        message: 'Cannot demote the only active administrator in the system.',
      });
      return;
    }
  }

  targetUser.role = nextRole._id;
  targetUser.tokenVersion += 1;
  await targetUser.save();

  const populated = await User.findById(targetUser._id)
    .populate('role', 'name slug hierarchyLevel')
    .populate('managerId', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: 'USER_ROLE_CHANGED',
    targetType: 'user',
    targetId: targetUser._id.toString(),
    targetLabel: targetUser.email,
    status: 'success',
    metadata: { fromRole: prevRole?.slug, toRole: nextRole.slug },
  });

  await createNotification({
    userId: targetUser._id,
    title: 'Role Updated',
    message: `Your access role was changed from ${prevRole?.name || 'Previous'} to ${nextRole.name}.`,
    category: 'security',
  });

  res.json({ user: populated });
}

export async function updateUserStatus(req: Request, res: Response): Promise<void> {
  const targetUser = await User.findById(req.params.id).populate('role');
  if (!targetUser) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  const nextStatus = String(req.body.status) as 'active' | 'suspended' | 'pending';
  if (targetUser._id.toString() === req.authUser?.id && nextStatus !== 'active') {
    res.status(400).json({
      error: 'SELF_SUSPENSION_BLOCKED',
      message: 'You cannot suspend or deactivate your own administrator account.',
    });
    return;
  }

  const prevStatus = targetUser.status;
  targetUser.status = nextStatus;

  if (nextStatus === 'suspended') {
    targetUser.tokenVersion += 1;
    await RefreshToken.updateMany(
      { userId: targetUser._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  await targetUser.save();

  const populated = await User.findById(targetUser._id)
    .populate('role', 'name slug hierarchyLevel')
    .populate('managerId', 'name email')
    .lean();

  await recordAuditLog({
    req,
    action: nextStatus === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_STATUS_CHANGED',
    targetType: 'user',
    targetId: targetUser._id.toString(),
    targetLabel: targetUser.email,
    status: 'success',
    metadata: { fromStatus: prevStatus, toStatus: nextStatus },
  });

  await createNotification({
    userId: targetUser._id,
    title: 'Account Status Updated',
    message: `Your account status is now ${nextStatus}.`,
    category: 'security',
  });

  res.json({ user: populated });
}

export async function deleteUser(req: Request, res: Response): Promise<void> {
  if (req.params.id === req.authUser?.id) {
    res.status(400).json({
      error: 'SELF_DELETE_BLOCKED',
      message: 'You cannot delete your own active administrator account.',
    });
    return;
  }

  const targetUser = await User.findById(req.params.id).populate('role');
  if (!targetUser) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  const roleDoc = targetUser.role as unknown as { _id: Types.ObjectId; slug: string };
  if (roleDoc?.slug === 'ADMIN') {
    const adminCount = await User.countDocuments({ role: roleDoc._id, status: 'active' });
    if (adminCount <= 1) {
      res.status(400).json({
        error: 'LAST_ADMIN_PROTECTION',
        message: 'Cannot delete the sole active administrator.',
      });
      return;
    }
  }

  await Promise.all([
    RefreshToken.deleteMany({ userId: targetUser._id }),
    Task.updateMany({ teamManagerId: targetUser._id }, { $set: { teamManagerId: null } }),
    User.updateMany({ managerId: targetUser._id }, { $set: { managerId: null } }),
    User.findByIdAndDelete(targetUser._id),
  ]);

  await recordAuditLog({
    req,
    action: 'USER_DELETED',
    targetType: 'user',
    targetId: targetUser._id.toString(),
    targetLabel: targetUser.email,
    status: 'success',
    metadata: { deletedName: targetUser.name, deletedRole: roleDoc?.slug },
  });

  res.json({ message: 'User account permanently deleted.' });
}

export async function issueUserResetToken(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.params.id);
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  const rawReset = generateOpaqueToken(32);
  user.passwordResetTokenHash = hashToken(rawReset);
  user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();

  await recordAuditLog({
    req,
    action: 'ADMIN_ISSUED_PASSWORD_RESET',
    targetType: 'user',
    targetId: user._id.toString(),
    targetLabel: user.email,
    status: 'success',
  });

  res.json({
    resetToken: rawReset,
    expiresInMinutes: 15,
    message: 'One-time password reset token generated. Share securely with the user.',
  });
}

export async function getManagersList(_req: Request, res: Response): Promise<void> {
  const managerRole = await Role.findOne({ slug: 'MANAGER' });
  const adminRole = await Role.findOne({ slug: 'ADMIN' });
  const roleIds = [managerRole?._id, adminRole?._id].filter(Boolean);

  const managers = await User.find({
    role: { $in: roleIds },
    status: 'active',
  })
    .select('name email department jobTitle role')
    .populate('role', 'name slug')
    .sort({ name: 1 })
    .lean();

  res.json({ managers });
}

export async function getMyTeam(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
    return;
  }

  const filter =
    req.authUser.roleSlug === 'ADMIN'
      ? {}
      : { managerId: new Types.ObjectId(req.authUser.id) };

  const members = await User.find(filter)
    .select('name email department jobTitle status lastLoginAt createdAt role managerId')
    .populate('role', 'name slug')
    .sort({ name: 1 })
    .lean();

  const memberIds = members.map((m) => m._id);
  const taskStats = await Task.aggregate([
    { $match: { assignedTo: { $in: memberIds } } },
    {
      $group: {
        _id: '$assignedTo',
        totalTasks: { $sum: 1 },
        completedTasks: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
        },
        pendingTasks: {
          $sum: { $cond: [{ $in: ['$status', ['pending', 'in_progress', 'blocked']] }, 1, 0] },
        },
      },
    },
  ]);

  const statsMap = new Map(taskStats.map((s) => [s._id.toString(), s]));
  const enriched = members.map((m) => {
    const st = statsMap.get(m._id.toString());
    return {
      ...m,
      taskSummary: {
        total: st?.totalTasks || 0,
        completed: st?.completedTasks || 0,
        open: st?.pendingTasks || 0,
      },
    };
  });

  res.json({ members: enriched });
}
