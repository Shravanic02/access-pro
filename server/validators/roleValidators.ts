import { body, param } from 'express-validator';

export const roleIdParamValidator = [
  param('id').isMongoId().withMessage('Invalid role identifier.'),
];

export const createRoleValidator = [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Role name must be 2–50 characters.'),
  body('slug')
    .trim()
    .toUpperCase()
    .matches(/^[A-Z_]{2,32}$/)
    .withMessage('Role slug must be 2–32 uppercase letters or underscores.'),
  body('description').trim().isLength({ min: 4, max: 240 }).withMessage('Description must be 4–240 characters.'),
  body('hierarchyLevel').optional().isInt({ min: 1, max: 95 }).withMessage('Hierarchy level must be between 1 and 95.'),
  body('permissionIds').optional().isArray().withMessage('Permissions must be an array.'),
  body('permissionIds.*').optional().isMongoId().withMessage('Invalid permission ID.'),
];

export const updateRoleValidator = [
  ...roleIdParamValidator,
  body('name').optional().trim().isLength({ min: 2, max: 50 }),
  body('description').optional().trim().isLength({ min: 4, max: 240 }),
  body('hierarchyLevel').optional().isInt({ min: 1, max: 100 }),
];

export const updateRolePermissionsValidator = [
  ...roleIdParamValidator,
  body('permissionIds').isArray().withMessage('permissionIds must be an array of permission IDs.'),
  body('permissionIds.*').isMongoId().withMessage('Every permission entry must be a valid ID.'),
];
