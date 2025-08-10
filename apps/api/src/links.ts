import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { prisma } from './prisma';
import { auth } from './middleware';
import { nanoid } from 'nanoid';
import QRCode from 'qrcode';
import { CONFIG } from './config';

const router: ExpressRouter = Router();

// ----- Schemas -----
const createSchema = z.object({
  // normalize scheme: if missing, prepend https:// then validate
  target: z.preprocess((val) => {
    const s = String(val ?? '').trim();
    return /^https?:\/\//i.test(s) ? s : `https://${s}`;
  }, z.string().url()),
  slug: z.string().min(1).max(40).regex(/^[a-zA-Z0-9-_]+$/).optional(),
});

const idParams = z.object({ id: z.string().min(1) });

/** Create link */
router.post('/', auth, async (req, res) => {
  const parse = createSchema.safeParse(req.body);
  if (!parse.success) return res.status(400).json(parse.error.flatten());
  let { target, slug } = parse.data;
  if (!slug) slug = nanoid(7);

  const existing = await prisma.link.findUnique({ where: { slug } });
  if (existing) return res.status(409).json({ message: 'Slug taken' });

  const link = await prisma.link.create({
    data: { slug, target, userId: (req as any).uid as string },
  });
  res.status(201).json(link);
});

/** List my links */
router.get('/', auth, async (req, res) => {
  const uid = (req as any).uid as string;
  const links = await prisma.link.findMany({
    where: { userId: uid },
    orderBy: { createdAt: 'desc' },
  });
  res.json(links);
});

/** Delete by id */
router.delete('/:id', auth, async (req, res) => {
  const { id } = idParams.parse(req.params);
  const uid = (req as any).uid as string;

  const link = await prisma.link.findFirst({ where: { id, userId: uid } });
  if (!link) return res.status(404).json({ message: 'Not found' });

  await prisma.link.delete({ where: { id } });
  res.json({ ok: true });
});

/** QR code: GET /links/:id/qr */
router.get('/:id/qr', auth, async (req, res) => {
  const { id } = idParams.parse(req.params);
  const uid = (req as any).uid as string;

  const link = await prisma.link.findFirst({ where: { id, userId: uid } });
  if (!link) return res.status(404).json({ message: 'Not found' });

  const base = CONFIG.shortBaseUrl || `${req.protocol}://${req.get('host')}`;
  const shortUrl = `${base}/${link.slug}`;

  const scale = Math.min(12, Math.max(2, parseInt(String(req.query.scale ?? '6'), 10) || 6));
  const margin = Math.min(4, Math.max(0, parseInt(String(req.query.margin ?? '1'), 10) || 1));

  const png = await QRCode.toBuffer(shortUrl, { type: 'png', scale, margin });

  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `inline; filename="${link.slug}-qr.png"`);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(png);
});

export default router;
