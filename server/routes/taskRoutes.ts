import { Router } from 'express';
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
  updateTaskStatus,
} from '../controllers/taskController.ts';
import { authenticate, requirePermissions, requireRoles } from '../middleware/auth.ts';
import { handleValidation } from '../middleware/errorHandler.ts';
import { requireDb } from '../middleware/requireDb.ts';
import {
  createTaskValidator,
  taskIdParamValidator,
  updateTaskStatusValidator,
  updateTaskValidator,
} from '../validators/taskValidators.ts';

const router = Router();

router.use(requireDb, authenticate);

router.get('/', listTasks);
router.post(
  '/',
  requireRoles('ADMIN', 'MANAGER'),
  requirePermissions('tasks.create', 'tasks.assign'),
  createTaskValidator,
  handleValidation,
  createTask
);
router.put(
  '/:id',
  requireRoles('ADMIN', 'MANAGER'),
  requirePermissions('tasks.update'),
  updateTaskValidator,
  handleValidation,
  updateTask
);
router.patch(
  '/:id/status',
  requirePermissions('tasks.update'),
  updateTaskStatusValidator,
  handleValidation,
  updateTaskStatus
);
router.delete(
  '/:id',
  requireRoles('ADMIN', 'MANAGER'),
  taskIdParamValidator,
  handleValidation,
  deleteTask
);

export default router;
