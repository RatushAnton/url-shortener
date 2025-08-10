import 'dotenv/config';
export const CONFIG = {
  port: parseInt(process.env.API_PORT || '4000', 10),
  jwtSecret: process.env.API_JWT_SECRET || 'dev',
  corsOrigin: process.env.API_CORS_ORIGIN || 'http://localhost:5173',
  cookieSecure: process.env.API_COOKIE_SECURE === 'true',
  dbUrl: process.env.DATABASE_URL!,
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  shortBaseUrl: process.env.SHORT_BASE_URL || '', // <-- add this line

};
