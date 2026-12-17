import { Router } from 'express';
import {
  createUser,
  deleteUser,
  getManagersList,
  getMyTeam,
  getUserById,
  issueUserResetToken,
  listUsers,
  updateUser,
  updateUserRole,
  updateUserStatus,
} from '../controllers/userController.ts';
import { authenticate, requirePermissions, requireRoles } from '../middleware/auth.ts';
import { handleValidation } from '../middleware/errorHandler.ts';
import { requireDb } from '../middleware/requireDb.ts';
import {
  createUserValidator,
  updateUserRoleValidator,
  updateUserStatusValidator,
  updateUserValidator,
  userIdParamValidator,
} from '../validators/userValidators.ts';

const router = Router();

router.use(requireDb, authenticate);

router.get('/managers', requireRoles('ADMIN', 'MANAGER'), getManagersList);
router.get('/my-team', requireRoles('ADMIN', 'MANAGER'), getMyTeam);

router.get('/', requireRoles('ADMIN'), requirePermissions('users.view'), listUsers);
router.post('/', requireRoles('ADMIN'), requirePermissions('users.create'), createUserValidator, handleValidation, createUser);
router.get('/:id', requireRoles('ADMIN'), requirePermissions('users.view'), userIdParamValidator, handleValidation, getUserById);
router.put('/:id', requireRoles('ADMIN'), requirePermissions('users.update'), updateUserValidator, handleValidation, updateUser);
router.delete('/:id', requireRoles('ADMIN'), requirePermissions('users.delete'), userIdParamValidator, handleValidation, deleteUser);
router.patch('/:id/role', requireRoles('ADMIN'), requirePermissions('users.assign_role'), updateUserRoleValidator, handleValidation, updateUserRole);
router.patch('/:id/status', requireRoles('ADMIN'), requirePermissions('users.suspend'), updateUserStatusValidator, handleValidation, updateUserStatus);
router.post('/:id/reset-token', requireRoles('ADMIN'), requirePermissions('users.update'), userIdParamValidator, handleValidation, issueUserResetToken);

export default router;
