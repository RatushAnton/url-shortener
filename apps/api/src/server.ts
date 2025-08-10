import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pino from 'pino';
import pinoHttp from 'pino-http';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { CONFIG } from './config';
import authRoutes from './auth';
import linkRoutes from './links';
import redirectRoutes from './redirect';
import analyticsRoutes from './analytics';

const app = express();
const logger = pino();

app.use(pinoHttp({ logger }));
app.use(helmet());
app.use(cookieParser());
app.use(express.json());
app.use(cors({ origin: CONFIG.corsOrigin, credentials: true }));
app.use(rateLimit({ windowMs: 60_000, max: 100 }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/auth', authRoutes);
app.use('/links', linkRoutes);
app.use('/analytics', analyticsRoutes);

// keep last: dynamic redirect
app.use('/', redirectRoutes);

app.listen(CONFIG.port, () => {
  logger.info(`API listening on http://localhost:${CONFIG.port}`);
});
