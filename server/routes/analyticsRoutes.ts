import { Router } from 'express';
import {
  getManagerTeamAnalytics,
  getOverviewAnalytics,
  getRoleAnalytics,
  getUserAnalytics,
  getUserPersonalAnalytics,
} from '../controllers/analyticsController.ts';
import { authenticate, requirePermissions, requireRoles } from '../middleware/auth.ts';
import { requireDb } from '../middleware/requireDb.ts';

const router = Router();

router.use(requireDb, authenticate);

router.get('/overview', requireRoles('ADMIN'), requirePermissions('analytics.view'), getOverviewAnalytics);
router.get('/users', requireRoles('ADMIN'), requirePermissions('analytics.view'), getUserAnalytics);
router.get('/roles', requireRoles('ADMIN'), requirePermissions('analytics.view'), getRoleAnalytics);

router.get('/team', requireRoles('ADMIN', 'MANAGER'), requirePermissions('analytics.view'), getManagerTeamAnalytics);
router.get('/personal', getUserPersonalAnalytics);

export default router;
