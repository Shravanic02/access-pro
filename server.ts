import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import app from './server/app.ts';
import { connectDB, disconnectDB } from './server/config/db.ts';
import { getEnvConfig } from './server/config/env.ts';
import { ensureDefaultRolesAndPermissions } from './server/utils/bootstrap.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const { port, isProduction } = getEnvConfig();

  const dbConnected = await connectDB();
  if (dbConnected) {
    await ensureDefaultRolesAndPermissions();
  }

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`[AccessPro 360] Server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

startServer().catch((err) => {
  console.error('[AccessPro 360] Fatal startup error:', err);
  process.exit(1);
});
