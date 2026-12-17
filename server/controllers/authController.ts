import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { getEnvConfig } from '../config/env.ts';
import { AuditLog } from '../models/AuditLog.ts';
import { Notification } from '../models/Notification.ts';
import { RefreshToken } from '../models/RefreshToken.ts';
import { Role } from '../models/Role.ts';
import { User } from '../models/User.ts';
import { createNotification, recordAuditLog } from '../services/auditService.ts';
import { ensureDefaultRolesAndPermissions } from '../utils/bootstrap.ts';
import {
  clearRefreshCookie,
  generateOpaqueToken,
  getClientIp,
  hashPassword,
  hashToken,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  signAccessToken,
  verifyPassword,
} from '../utils/crypto.ts';

function serializeUser(userDoc: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  status: string;
  department: string;
  jobTitle: string;
  phone?: string;
  bio?: string;
  managerId?: Types.ObjectId | null;
  lastLoginAt?: Date | null;
  createdAt: Date;
  role: unknown;
}) {
  const roleDoc = userDoc.role as {
    _id: Types.ObjectId;
    name: string;
    slug: string;
    hierarchyLevel: number;
    permissions?: Array<{ _id: Types.ObjectId; key: string; name: string; category: string }>;
  };

  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    status: userDoc.status,
    department: userDoc.department,
    jobTitle: userDoc.jobTitle,
    phone: userDoc.phone || '',
    bio: userDoc.bio || '',
    managerId: userDoc.managerId ? userDoc.managerId.toString() : null,
    lastLoginAt: userDoc.lastLoginAt || null,
    createdAt: userDoc.createdAt,
    role: roleDoc
      ? {
          id: roleDoc._id.toString(),
          name: roleDoc.name,
          slug: roleDoc.slug,
          hierarchyLevel: roleDoc.hierarchyLevel,
          permissions: Array.isArray(roleDoc.permissions)
            ? roleDoc.permissions.map((p) => p.key)
            : [],
        }
      : null,
  };
}

async function issueSessionTokens(
  req: Request,
  res: Response,
  user: { _id: Types.ObjectId; tokenVersion: number },
  roleSlug: string
): Promise<string> {
  const { refreshTokenTtlDays } = getEnvConfig();
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    roleSlug,
    tokenVersion: user.tokenVersion,
  });

  const rawRefresh = generateOpaqueToken(48);
  const expiresAt = new Date(Date.now() + refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(rawRefresh),
    expiresAt,
    ipAddress: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
  });

  setRefreshCookie(res, req, rawRefresh);
  return accessToken;
}

export async function getBootstrapStatus(_req: Request, res: Response): Promise<void> {
  const adminRole = await Role.findOne({ slug: 'ADMIN' });
  if (!adminRole) {
    res.json({ needsAdminClaim: true });
    return;
  }
  const adminCount = await User.countDocuments({ role: adminRole._id });
  res.json({ needsAdminClaim: adminCount === 0 });
}

export async function claimInitialAdmin(req: Request, res: Response): Promise<void> {
  const { rolesBySlug } = await ensureDefaultRolesAndPermissions();
  const adminRole = rolesBySlug.get('ADMIN');
  if (!adminRole) {
    res.status(500).json({ error: 'BOOTSTRAP_FAILED', message: 'Could not initialize system roles.' });
    return;
  }

  const existingAdminCount = await User.countDocuments({ role: adminRole._id });
  if (existingAdminCount > 0) {
    res.status(409).json({
      error: 'ADMIN_ALREADY_CLAIMED',
      message: 'An initial administrator account already exists. Please sign in.',
    });
    return;
  }

  const name = String(req.body.name).trim();
  const email = String(req.body.email).trim().toLowerCase();
  const password = String(req.body.password);

  const duplicate = await User.findOne({ email });
  if (duplicate) {
    res.status(409).json({ error: 'EMAIL_EXISTS', message: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = await hashPassword(password);
  const adminUser = await User.create({
    name,
    email,
    passwordHash,
    role: adminRole._id,
    status: 'active',
    department: String(req.body.department || 'Security & Governance').trim(),
    jobTitle: String(req.body.jobTitle || 'System Administrator').trim(),
    lastLoginAt: new Date(),
    lastLoginIp: getClientIp(req),
  });

  const populated = await User.findById(adminUser._id).populate({
    path: 'role',
    populate: { path: 'permissions' },
  });

  const accessToken = await issueSessionTokens(req, res, adminUser, 'ADMIN');

  await recordAuditLog({
    req,
    actor: { id: adminUser._id, email: adminUser.email, name: adminUser.name, roleSlug: 'ADMIN' },
    action: 'INITIAL_ADMIN_CLAIMED',
    targetType: 'user',
    targetId: adminUser._id.toString(),
    targetLabel: adminUser.email,
    status: 'success',
  });

  await createNotification({
    userId: adminUser._id,
    title: 'Administrator Workspace Initialized',
    message: 'Your initial administrator account is active. Configure roles, permissions, and team directories.',
    category: 'security',
    link: '/admin/permissions',
  });

  res.status(201).json({
    accessToken,
    user: populated ? serializeUser(populated) : null,
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  const { rolesBySlug } = await ensureDefaultRolesAndPermissions();
  const userRole = rolesBySlug.get('USER');
  if (!userRole) {
    res.status(500).json({ error: 'ROLE_INIT_FAILED', message: 'Default user role unavailable.' });
    return;
  }

  const name = String(req.body.name).trim();
  const email = String(req.body.email).trim().toLowerCase();
  const password = String(req.body.password);

  const existing = await User.findOne({ email });
  if (existing) {
    res.status(409).json({ error: 'EMAIL_EXISTS', message: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: userRole._id,
    status: 'active',
    department: String(req.body.department || 'General Operations').trim(),
    jobTitle: String(req.body.jobTitle || 'Team Member').trim(),
    lastLoginAt: new Date(),
    lastLoginIp: getClientIp(req),
  });

  const populated = await User.findById(user._id).populate({
    path: 'role',
    populate: { path: 'permissions' },
  });

  const accessToken = await issueSessionTokens(req, res, user, 'USER');

  await recordAuditLog({
    req,
    actor: { id: user._id, email: user.email, name: user.name, roleSlug: 'USER' },
    action: 'USER_REGISTERED',
    targetType: 'user',
    targetId: user._id.toString(),
    targetLabel: user.email,
    status: 'success',
  });

  await createNotification({
    userId: user._id,
    title: 'Welcome to AccessPro 360',
    message: 'Your account has been created with standard workspace access.',
    category: 'account',
    link: '/profile',
  });

  res.status(201).json({
    accessToken,
    user: populated ? serializeUser(populated) : null,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const email = String(req.body.email).trim().toLowerCase();
  const password = String(req.body.password);

  const user = await User.findOne({ email })
    .select('+passwordHash')
    .populate({
      path: 'role',
      populate: { path: 'permissions' },
    });

  if (!user) {
    await recordAuditLog({
      req,
      actor: { email, name: 'Unauthenticated', roleSlug: 'NONE' },
      action: 'LOGIN_FAILED',
      targetType: 'auth',
      targetLabel: email,
      status: 'failure',
      metadata: { reason: 'unknown_email' },
    });
    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
    return;
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    await recordAuditLog({
      req,
      actor: { id: user._id, email: user.email, name: user.name, roleSlug: 'LOCKED' },
      action: 'LOGIN_BLOCKED_LOCKOUT',
      targetType: 'auth',
      targetId: user._id.toString(),
      targetLabel: user.email,
      status: 'denied',
    });
    res.status(423).json({
      error: 'ACCOUNT_LOCKED',
      message: `Too many failed sign-in attempts. Try again in ${minutesLeft} minute(s).`,
    });
    return;
  }

  const valid = await verifyPassword(password, user.passwordHash);
  const roleDoc = user.role as unknown as { slug: string } | null;
  const roleSlug = roleDoc?.slug || 'USER';

  if (!valid) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
    }
    await user.save();

    await recordAuditLog({
      req,
      actor: { id: user._id, email: user.email, name: user.name, roleSlug },
      action: 'LOGIN_FAILED',
      targetType: 'auth',
      targetId: user._id.toString(),
      targetLabel: user.email,
      status: 'failure',
      metadata: { failedAttempts: user.failedLoginAttempts },
    });

    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' });
    return;
  }

  if (user.status === 'suspended') {
    await recordAuditLog({
      req,
      actor: { id: user._id, email: user.email, name: user.name, roleSlug },
      action: 'LOGIN_DENIED_SUSPENDED',
      targetType: 'auth',
      targetId: user._id.toString(),
      targetLabel: user.email,
      status: 'denied',
    });
    res.status(403).json({
      error: 'ACCOUNT_SUSPENDED',
      message: 'Your account is currently suspended. Contact an administrator.',
    });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({
      error: 'ACCOUNT_INACTIVE',
      message: 'Your account is pending activation.',
    });
    return;
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  user.lastLoginIp = getClientIp(req);
  await user.save();

  const accessToken = await issueSessionTokens(req, res, user, roleSlug);

  await recordAuditLog({
    req,
    actor: { id: user._id, email: user.email, name: user.name, roleSlug },
    action: 'LOGIN_SUCCESS',
    targetType: 'auth',
    targetId: user._id.toString(),
    targetLabel: user.email,
    status: 'success',
  });

  res.json({
    accessToken,
    user: serializeUser(user),
  });
}

export async function refreshSession(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string') {
    res.status(401).json({ error: 'NO_REFRESH_TOKEN', message: 'No active session found.' });
    return;
  }

  const tokenHash = hashToken(rawToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    clearRefreshCookie(res, req);
    res.status(401).json({ error: 'INVALID_REFRESH_TOKEN', message: 'Session is invalid.' });
    return;
  }

  if (existing.revokedAt) {
    // Reuse detection: revoke all active refresh tokens for this user
    await RefreshToken.updateMany(
      { userId: existing.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    clearRefreshCookie(res, req);
    res.status(401).json({
      error: 'REFRESH_TOKEN_REUSED',
      message: 'Security warning: session token reuse detected. Please sign in again.',
    });
    return;
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    clearRefreshCookie(res, req);
    res.status(401).json({ error: 'SESSION_EXPIRED', message: 'Session expired. Please sign in again.' });
    return;
  }

  const user = await User.findById(existing.userId).populate({
    path: 'role',
    populate: { path: 'permissions' },
  });

  if (!user || user.status !== 'active') {
    existing.revokedAt = new Date();
    await existing.save();
    clearRefreshCookie(res, req);
    res.status(403).json({
      error: user?.status === 'suspended' ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_INACTIVE',
      message: 'Account access is disabled.',
    });
    return;
  }

  const roleDoc = user.role as unknown as { slug: string } | null;
  const roleSlug = roleDoc?.slug || 'USER';

  const { refreshTokenTtlDays } = getEnvConfig();
  const nextRawRefresh = generateOpaqueToken(48);
  const nextHash = hashToken(nextRawRefresh);

  existing.revokedAt = new Date();
  existing.replacedByHash = nextHash;
  await existing.save();

  await RefreshToken.create({
    userId: user._id,
    tokenHash: nextHash,
    expiresAt: new Date(Date.now() + refreshTokenTtlDays * 24 * 60 * 60 * 1000),
    ipAddress: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
  });

  setRefreshCookie(res, req, nextRawRefresh);

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    roleSlug,
    tokenVersion: user.tokenVersion,
  });

  res.json({
    accessToken,
    user: serializeUser(user),
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  let actorUser: { id?: Types.ObjectId; email?: string; name?: string; roleSlug?: string } | undefined;

  if (req.authUser) {
    actorUser = {
      id: new Types.ObjectId(req.authUser.id),
      email: req.authUser.email,
      name: req.authUser.name,
      roleSlug: req.authUser.roleSlug,
    };
  }

  if (rawToken && typeof rawToken === 'string') {
    const tokenDoc = await RefreshToken.findOneAndUpdate(
      { tokenHash: hashToken(rawToken), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    if (!actorUser && tokenDoc) {
      const user = await User.findById(tokenDoc.userId).populate('role');
      if (user) {
        const roleDoc = user.role as unknown as { slug?: string } | null;
        actorUser = {
          id: user._id,
          email: user.email,
          name: user.name,
          roleSlug: roleDoc?.slug || 'USER',
        };
      }
    }
  }

  clearRefreshCookie(res, req);

  if (actorUser) {
    await recordAuditLog({
      req,
      actor: actorUser,
      action: 'LOGOUT',
      targetType: 'auth',
      targetId: actorUser.id?.toString(),
      targetLabel: actorUser.email,
      status: 'success',
    });
  }

  res.json({ message: 'Signed out successfully.' });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const email = String(req.body.email).trim().toLowerCase();
  const user = await User.findOne({ email }).populate('role');

  if (user && user.status !== 'suspended') {
    const rawReset = generateOpaqueToken(32);
    user.passwordResetTokenHash = hashToken(rawReset);
    user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    const roleDoc = user.role as unknown as { slug?: string } | null;
    await recordAuditLog({
      req,
      actor: { id: user._id, email: user.email, name: user.name, roleSlug: roleDoc?.slug || 'USER' },
      action: 'PASSWORD_RESET_REQUESTED',
      targetType: 'auth',
      targetId: user._id.toString(),
      targetLabel: user.email,
      status: 'success',
    });

    await createNotification({
      userId: user._id,
      title: 'Password Reset Requested',
      message: 'A password reset request was recorded for your account. Contact an administrator if you did not initiate this.',
      category: 'security',
      link: '/profile',
    });
  }

  res.json({
    message:
      'If an active account with that email exists, password reset instructions have been issued. For organizations without SMTP configured, contact an administrator to generate a secure reset token.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const rawToken = String(req.body.token).trim();
  const newPassword = String(req.body.newPassword);
  const tokenHash = hashToken(rawToken);

  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  })
    .select('+passwordResetTokenHash')
    .populate('role');

  if (!user) {
    res.status(400).json({
      error: 'INVALID_OR_EXPIRED_RESET_TOKEN',
      message: 'This password reset token is invalid or has expired.',
    });
    return;
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.tokenVersion += 1;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  const roleDoc = user.role as unknown as { slug?: string } | null;
  await recordAuditLog({
    req,
    actor: { id: user._id, email: user.email, name: user.name, roleSlug: roleDoc?.slug || 'USER' },
    action: 'PASSWORD_RESET_COMPLETED',
    targetType: 'auth',
    targetId: user._id.toString(),
    targetLabel: user.email,
    status: 'success',
  });

  res.json({ message: 'Password has been reset successfully. You can now sign in with your new password.' });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }
  const user = await User.findById(req.authUser.id).populate({
    path: 'role',
    populate: { path: 'permissions' },
  });
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }
  res.json({ user: serializeUser(user) });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }

  const allowedUpdates: Record<string, string> = {};
  if (typeof req.body.name === 'string') allowedUpdates.name = req.body.name.trim();
  if (typeof req.body.department === 'string') allowedUpdates.department = req.body.department.trim();
  if (typeof req.body.jobTitle === 'string') allowedUpdates.jobTitle = req.body.jobTitle.trim();
  if (typeof req.body.phone === 'string') allowedUpdates.phone = req.body.phone.trim();
  if (typeof req.body.bio === 'string') allowedUpdates.bio = req.body.bio.trim();

  const updated = await User.findByIdAndUpdate(
    req.authUser.id,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  ).populate({
    path: 'role',
    populate: { path: 'permissions' },
  });

  if (!updated) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  await recordAuditLog({
    req,
    action: 'PROFILE_UPDATED',
    targetType: 'user',
    targetId: updated._id.toString(),
    targetLabel: updated.email,
    status: 'success',
    metadata: { fields: Object.keys(allowedUpdates) },
  });

  res.json({ user: serializeUser(updated) });
}

export async function changeMyPassword(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }

  const user = await User.findById(req.authUser.id).select('+passwordHash');
  if (!user) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
    return;
  }

  const currentPassword = String(req.body.currentPassword);
  const newPassword = String(req.body.newPassword);

  const matches = await verifyPassword(currentPassword, user.passwordHash);
  if (!matches) {
    res.status(400).json({ error: 'INVALID_PASSWORD', message: 'Current password is incorrect.' });
    return;
  }

  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion += 1;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  const accessToken = await issueSessionTokens(req, res, user, req.authUser.roleSlug);

  await recordAuditLog({
    req,
    action: 'PASSWORD_CHANGED',
    targetType: 'auth',
    targetId: user._id.toString(),
    targetLabel: user.email,
    status: 'success',
  });

  res.json({
    message: 'Password updated successfully.',
    accessToken,
  });
}

export async function getMyNotifications(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }
  const notifications = await Notification.find({ userId: req.authUser.id })
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  const unreadCount = await Notification.countDocuments({
    userId: req.authUser.id,
    isRead: false,
  });

  res.json({ notifications, unreadCount });
}

export async function markNotificationRead(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }

  const id = req.params.id;
  if (id === 'all') {
    await Notification.updateMany(
      { userId: req.authUser.id, isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ message: 'All notifications marked as read.' });
    return;
  }

  if (!Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: 'INVALID_ID', message: 'Invalid notification ID.' });
    return;
  }

  await Notification.findOneAndUpdate(
    { _id: id, userId: req.authUser.id },
    { $set: { isRead: true } }
  );
  res.json({ message: 'Notification marked as read.' });
}

export async function getMyActivity(req: Request, res: Response): Promise<void> {
  if (!req.authUser) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Not authenticated.' });
    return;
  }
  const logs = await AuditLog.find({ actorId: req.authUser.id })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  res.json({ logs });
}
