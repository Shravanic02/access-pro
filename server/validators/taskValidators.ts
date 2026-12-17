import { body, param } from 'express-validator';

export const taskIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid task identifier.'),
];

export const createTaskValidator = [
  body('title').trim().isLength({ min: 2, max: 140 }).withMessage('Task title must be 2–140 characters.'),
  body('description').optional().trim().isLength({ max: 1500 }),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']).withMessage('Invalid priority level.'),
  body('assignedTo').isMongoId().withMessage('Valid assignee user ID is required.'),
  body('dueDate').optional({ values: 'null' }).isISO8601().withMessage('Due date must be a valid date.'),
];

export const updateTaskValidator = [
  ...taskIdParamValidator,
  body('title').optional().trim().isLength({ min: 2, max: 140 }),
  body('description').optional().trim().isLength({ max: 1500 }),
  body('priority').optional().isIn(['low', 'medium', 'high', 'critical']),
  body('status').optional().isIn(['pending', 'in_progress', 'completed', 'blocked']),
  body('assignedTo').optional().isMongoId(),
  body('dueDate').optional({ values: 'null' }).isISO8601(),
  body('progressPercent').optional().isInt({ min: 0, max: 100 }),
  body('progressNotes').optional().trim().isLength({ max: 600 }),
];

export const updateTaskStatusValidator = [
  ...taskIdParamValidator,
  body('status').isIn(['pending', 'in_progress', 'completed', 'blocked']).withMessage('Invalid task status.'),
  body('progressPercent').optional().isInt({ min: 0, max: 100 }).withMessage('Progress must be 0–100.'),
  body('progressNotes').optional().trim().isLength({ max: 600 }).withMessage('Progress notes max 600 characters.'),
];
