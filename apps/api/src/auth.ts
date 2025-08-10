import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { prisma } from './prisma';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { CONFIG } from './config';

const router: ExpressRouter = Router();

const credsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

function setAuthCookie(res: any, token: string) {
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: CONFIG.cookieSecure,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

router.post('/register', async (req, res) => {
  const parse = credsSchema.safeParse(req.body);
  if (!parse.success) {
    const details = parse.error.flatten();
    return res.status(400).json({ message: 'Invalid input', ...details });
  }
  const { email, password } = parse.data;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ message: 'Email in use' });

  const hash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({ data: { email, password: hash } });

  const token = jwt.sign({ uid: user.id }, CONFIG.jwtSecret, { expiresIn: '7d' });
  setAuthCookie(res, token);
  res.json({ id: user.id, email: user.email });
});

router.post('/login', async (req, res) => {
  const parse = credsSchema.safeParse(req.body);
  if (!parse.success) {
    const details = parse.error.flatten();
    return res.status(400).json({ message: 'Invalid input', ...details });
  }
  const { email, password } = parse.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

  const token = jwt.sign({ uid: user.id }, CONFIG.jwtSecret, { expiresIn: '7d' });
  setAuthCookie(res, token);
  res.json({ id: user.id, email: user.email });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('token', { path: '/' });
  res.json({ ok: true });
});

export default router;
