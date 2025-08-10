import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { CONFIG } from './config';

export function auth(req: Request, res: Response, next: NextFunction) {
  const token = (req as any).cookies?.token;
  if (!token) return res.status(401).json({ message: 'Unauthenticated' });
  try {
    const payload = jwt.verify(token, CONFIG.jwtSecret) as { uid: string };
    (req as any).uid = payload.uid;
    next();
  } catch {
    return res.status(401).json({ message: 'Invalid token' });
  }
}
