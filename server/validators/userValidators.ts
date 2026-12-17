import { body, param } from 'express-validator';
import { validatePasswordStrength } from '../utils/crypto.ts';

export const userIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid user identifier.'),
];

export const createUserValidator = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  body('email').trim().isEmail().normalizeEmail().withMessage('Valid email address is required.'),
  body('password')
    .isString()
    .custom((val: string) => {
      const check = validatePasswordStrength(val);
      if (!check.valid) throw new Error(check.reason || 'Weak password.');
      return true;
    }),
  body('roleId').optional().isMongoId().withMessage('Invalid role identifier.'),
  body('roleSlug').optional().trim().isString().isLength({ min: 2, max: 32 }),
  body('status').optional().isIn(['active', 'suspended', 'pending']).withMessage('Invalid account status.'),
  body('department').optional().trim().isLength({ max: 80 }),
  body('jobTitle').optional().trim().isLength({ max: 80 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('managerId').optional({ values: 'null' }).isMongoId().withMessage('Invalid manager identifier.'),
];

export const updateUserValidator = [
  ...userIdParamValidator,
  body('name').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  body('email').optional().trim().isEmail().normalizeEmail().withMessage('Valid email address is required.'),
  body('department').optional().trim().isLength({ max: 80 }),
  body('jobTitle').optional().trim().isLength({ max: 80 }),
  body('phone').optional().trim().isLength({ max: 30 }),
  body('bio').optional().trim().isLength({ max: 500 }),
  body('managerId').optional({ values: 'null' }).isMongoId().withMessage('Invalid manager identifier.'),
];

export const updateUserRoleValidator = [
  ...userIdParamValidator,
  body('roleId').isMongoId().withMessage('Valid role ID is required.'),
];

export const updateUserStatusValidator = [
  ...userIdParamValidator,
  body('status').isIn(['active', 'suspended', 'pending']).withMessage('Status must be active, suspended, or pending.'),
];
