import type { NextFunction, Request, Response } from 'express';
import { User } from '../models/User.ts';
import { verifyAccessToken } from '../utils/crypto.ts';
import { recordAuditLog } from '../services/auditService.ts';

export interface AuthenticatedUserContext {
  id: string;
  name: string;
  email: string;
  status: 'active' | 'suspended' | 'pending';
  roleId: string;
  roleSlug: string;
  roleName: string;
  hierarchyLevel: number;
  permissions: string[];
  managerId: string | null;
  department: string;
  jobTitle: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUserContext;
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication token is required.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication token is missing.' });
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub).populate({
      path: 'role',
      populate: { path: 'permissions' },
    });

    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'User account no longer exists.' });
      return;
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      res.status(401).json({ error: 'SESSION_REVOKED', message: 'Session has been invalidated. Please sign in again.' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({
        error: 'ACCOUNT_SUSPENDED',
        message: 'Your account has been suspended by an administrator.',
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

    const roleDoc = user.role as unknown as {
      _id: { toString(): string };
      slug: string;
      name: string;
      hierarchyLevel: number;
      permissions?: Array<{ key: string }>;
    };

    if (!roleDoc || !roleDoc.slug) {
      res.status(403).json({ error: 'ROLE_MISSING', message: 'Assigned role could not be resolved.' });
      return;
    }

    req.authUser = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      status: user.status,
      roleId: roleDoc._id.toString(),
      roleSlug: roleDoc.slug,
      roleName: roleDoc.name,
      hierarchyLevel: roleDoc.hierarchyLevel,
      permissions: Array.isArray(roleDoc.permissions) ? roleDoc.permissions.map((p) => p.key) : [],
      managerId: user.managerId ? user.managerId.toString() : null,
      department: user.department,
      jobTitle: user.jobTitle,
    };

    next();
  } catch {
    res.status(401).json({ error: 'TOKEN_EXPIRED_OR_INVALID', message: 'Session expired or invalid token.' });
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.authUser) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    if (!allowedRoles.includes(req.authUser.roleSlug)) {
      await recordAuditLog({
        req,
        action: 'ACCESS_DENIED_ROLE',
        targetType: 'system',
        targetLabel: req.originalUrl,
        status: 'denied',
        metadata: { requiredRoles: allowedRoles, actualRole: req.authUser.roleSlug },
      });
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'You do not have the required role to perform this action.',
      });
      return;
    }
    next();
  };
}

export function requirePermissions(...requiredPermissions: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.authUser) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required.' });
      return;
    }

    const hasAll = requiredPermissions.every((perm) => req.authUser!.permissions.includes(perm));
    if (!hasAll) {
      await recordAuditLog({
        req,
        action: 'ACCESS_DENIED_PERMISSION',
        targetType: 'permission',
        targetLabel: req.originalUrl,
        status: 'denied',
        metadata: { requiredPermissions },
      });
      res.status(403).json({
        error: 'INSUFFICIENT_PERMISSIONS',
        message: 'Missing required permission for this operation.',
      });
      return;
    }
    next();
  };
}
