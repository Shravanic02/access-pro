import crypto from 'crypto';

const generatedAccessSecret = crypto.randomBytes(32).toString('hex');
const generatedRefreshSecret = crypto.randomBytes(32).toString('hex');

export function getEnvConfig() {
  const port = Number(process.env.PORT || 3000);
  const nodeEnv = process.env.NODE_ENV || 'development';
  const mongoUri = (process.env.MONGODB_URI || '').trim();
  const accessSecret = (process.env.JWT_ACCESS_SECRET || '').trim() || generatedAccessSecret;
  const refreshSecret = (process.env.JWT_REFRESH_SECRET || '').trim() || generatedRefreshSecret;

  const allowedOrigins = new Set<string>();
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    allowedOrigins.add(process.env.APP_URL.replace(/\/+$/, ''));
  }
  if (process.env.CORS_ORIGIN) {
    for (const origin of process.env.CORS_ORIGIN.split(',')) {
      const cleaned = origin.trim().replace(/\/+$/, '');
      if (cleaned) allowedOrigins.add(cleaned);
    }
  }
  allowedOrigins.add('http://localhost:3000');
  allowedOrigins.add('http://127.0.0.1:3000');

  return {
    port,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    mongoUri,
    jwtAccessSecret: accessSecret,
    jwtRefreshSecret: refreshSecret,
    accessTokenTtlSeconds: 15 * 60,
    refreshTokenTtlDays: 7,
    allowedOrigins,
  };
}
