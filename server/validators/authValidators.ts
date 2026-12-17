import { body } from 'express-validator';
import { validatePasswordStrength } from '../utils/crypto.ts';

const passwordValidator = (field = 'password') =>
  body(field)
    .isString()
    .withMessage('Password is required.')
    .custom((val: string) => {
      const check = validatePasswordStrength(val);
      if (!check.valid) {
        throw new Error(check.reason || 'Weak password.');
      }
      return true;
    });

export const registerValidator = [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters.'),
  body('email').trim().isEmail().normalizeEmail().withMessage('Valid email address is required.'),
  passwordValidator('password'),
  body('department').optional().trim().isLength({ max: 80 }).withMessage('Department is too long.'),
  body('jobTitle').optional().trim().isLength({ max: 80 }).withMessage('Job title is too long.'),
];

export const loginValidator = [
  body('email').trim().isEmail().normalizeEmail().withMessage('Valid email address is required.'),
  body('password').isString().notEmpty().withMessage('Password is required.'),
];

export const forgotPasswordValidator = [
  body('email').trim().isEmail().normalizeEmail().withMessage('Valid email address is required.'),
];

export const resetPasswordValidator = [
  body('token').isString().isLength({ min: 20, max: 200 }).withMessage('Valid reset token is required.'),
  passwordValidator('newPassword'),
];

export const updateProfileValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  body('department').optional().trim().isLength({ max: 80 }).withMessage('Department must be under 80 characters.'),
  body('jobTitle').optional().trim().isLength({ max: 80 }).withMessage('Job title must be under 80 characters.'),
  body('phone').optional().trim().isLength({ max: 30 }).withMessage('Phone must be under 30 characters.'),
  body('bio').optional().trim().isLength({ max: 500 }).withMessage('Bio must be under 500 characters.'),
];

export const changePasswordValidator = [
  body('currentPassword').isString().notEmpty().withMessage('Current password is required.'),
  passwordValidator('newPassword'),
];
