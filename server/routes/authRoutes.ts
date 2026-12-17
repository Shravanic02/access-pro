import { Router } from 'express';
import { body } from 'express-validator';
import {
  changeMyPassword,
  claimInitialAdmin,
  forgotPassword,
  getBootstrapStatus,
  getMe,
  getMyActivity,
  getMyNotifications,
  login,
  logout,
  markNotificationRead,
  refreshSession,
  register,
  resetPassword,
  updateMe,
} from '../controllers/authController.ts';
import { authenticate } from '../middleware/auth.ts';
import { handleValidation } from '../middleware/errorHandler.ts';
import { authLimiter, resetLimiter } from '../middleware/rateLimiters.ts';
import { requireDb } from '../middleware/requireDb.ts';
import {
  changePasswordValidator,
  forgotPasswordValidator,
  loginValidator,
  registerValidator,
  resetPasswordValidator,
  updateProfileValidator,
} from '../validators/authValidators.ts';

const router = Router();

router.use(requireDb);

router.get('/bootstrap-status', getBootstrapStatus);
router.post(
  '/claim-admin',
  authLimiter,
  [
    ...registerValidator,
    body('department').optional().trim().isLength({ max: 80 }),
    body('jobTitle').optional().trim().isLength({ max: 80 }),
  ],
  handleValidation,
  claimInitialAdmin
);

router.post('/register', authLimiter, registerValidator, handleValidation, register);
router.post('/login', authLimiter, loginValidator, handleValidation, login);
router.post('/refresh', refreshSession);
router.post('/logout', logout);
router.post('/forgot-password', resetLimiter, forgotPasswordValidator, handleValidation, forgotPassword);
router.post('/reset-password', resetLimiter, resetPasswordValidator, handleValidation, resetPassword);

router.get('/me', authenticate, getMe);
router.put('/me', authenticate, updateProfileValidator, handleValidation, updateMe);
router.post('/change-password', authenticate, changePasswordValidator, handleValidation, changeMyPassword);
router.get('/notifications', authenticate, getMyNotifications);
router.patch('/notifications/:id/read', authenticate, markNotificationRead);
router.get('/my-activity', authenticate, getMyActivity);

export default router;
