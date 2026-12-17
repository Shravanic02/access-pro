import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { getEnvConfig } from './config/env.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { apiLimiter } from './middleware/rateLimiters.ts';
import { sanitizeNoSql } from './middleware/sanitize.ts';
import analyticsRoutes from './routes/analyticsRoutes.ts';
import auditRoutes from './routes/auditRoutes.ts';
import authRoutes from './routes/authRoutes.ts';
import healthRoutes from './routes/healthRoutes.ts';
import { permissionRouter, roleRouter } from './routes/roleRoutes.ts';
import taskRoutes from './routes/taskRoutes.ts';
import userRoutes from './routes/userRoutes.ts';

const app = express();
const { allowedOrigins } = getEnvConfig();

app.set('trust proxy', 1);

app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(normalized)) {
        callback(null, true);
        return;
      }
      try {
        const url = new URL(normalized);
        if (url.hostname.endsWith('.run.app') || url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
          callback(null, true);
          return;
        }
      } catch {
        // invalid URL
      }
      callback(new Error('Origin not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(sanitizeNoSql);

// CSRF origin / custom header check for cookie-authenticated session endpoints
app.use('/api/auth', (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'POST' && (req.path === '/refresh' || req.path === '/logout')) {
    const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    let sameHost = false;
    if (origin && host) {
      try {
        sameHost = new URL(origin).host === String(host);
      } catch {
        sameHost = false;
      }
    }
    if (!hasCustomHeader && !sameHost) {
      res.status(403).json({ error: 'CSRF_CHECK_FAILED', message: 'Missing required request verification header.' });
      return;
    }
  }
  next();
});

app.use('/api', apiLimiter);

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRouter);
app.use('/api/permissions', permissionRouter);
app.use('/api/tasks', taskRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/audit-logs', auditRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API_ROUTE_NOT_FOUND', message: 'The requested API endpoint does not exist.' });
});

app.use(errorHandler);

export default app;
