import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditController.ts';
import { authenticate, requirePermissions, requireRoles } from '../middleware/auth.ts';
import { requireDb } from '../middleware/requireDb.ts';

const router = Router();

router.use(requireDb, authenticate, requireRoles('ADMIN'), requirePermissions('audit.view'));
router.get('/', listAuditLogs);

export default router;
