import { Router } from 'express';
import {
  createRole,
  listPermissions,
  listRoles,
  updateRole,
  updateRolePermissions,
} from '../controllers/roleController.ts';
import { authenticate, requirePermissions, requireRoles } from '../middleware/auth.ts';
import { handleValidation } from '../middleware/errorHandler.ts';
import { requireDb } from '../middleware/requireDb.ts';
import {
  createRoleValidator,
  roleIdParamValidator,
  updateRolePermissionsValidator,
  updateRoleValidator,
} from '../validators/roleValidators.ts';

export const roleRouter = Router();
roleRouter.use(requireDb, authenticate, requireRoles('ADMIN'));

roleRouter.get('/', requirePermissions('settings.manage'), listRoles);
roleRouter.post('/', requirePermissions('settings.manage'), createRoleValidator, handleValidation, createRole);
roleRouter.put('/:id', requirePermissions('settings.manage'), updateRoleValidator, handleValidation, updateRole);
roleRouter.put(
  '/:id/permissions',
  requirePermissions('settings.manage'),
  roleIdParamValidator,
  updateRolePermissionsValidator,
  handleValidation,
  updateRolePermissions
);

export const permissionRouter = Router();
permissionRouter.use(requireDb, authenticate, requireRoles('ADMIN'), requirePermissions('settings.manage'));
permissionRouter.get('/', listPermissions);
