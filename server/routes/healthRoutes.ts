import { Router } from 'express';
import { getDBStatus } from '../config/db.ts';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDBStatus();
  res.json({
    status: db.state === 'connected' ? 'ok' : 'setup_required',
    database: db,
    timestamp: new Date().toISOString(),
  });
});

export default router;
