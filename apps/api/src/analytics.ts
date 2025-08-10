import { Router } from 'express';
import type { Router as ExpressRouter } from 'express';
import { z } from 'zod';
import { auth } from './middleware';
import { prisma } from './prisma';

const router: ExpressRouter = Router();

// Strongly type route params so `id` is a definite string
const paramsSchema = z.object({ id: z.string().min(1) });

/** Daily counts (cast to int to avoid BigInt-in-JSON issues) */
router.get('/links/:id/daily', auth, async (req, res) => {

  const offset = Number(req.query.offset ?? 0); // minutes from JS getTimezoneOffset()
  const { id } = paramsSchema.parse(req.params);
  const uid = (req as any).uid as string;

  const link = await prisma.link.findFirst({ where: { id, userId: uid } });
  if (!link) return res.status(404).json({ message: 'Not found' });

  const rows = await prisma.$queryRaw<{ day: string; count: number }[]>`
    SELECT to_char(date_trunc('day', "ts" - (${offset} * interval '1 minute')), 'YYYY-MM-DD') AS day, count(*)::int AS count
    FROM "Click"
    WHERE "linkId" = ${id}
    GROUP BY 1
    ORDER BY 1 ASC
  `;
  res.json(rows);
});

/** Summary: total, last24h, lastClick */
router.get('/links/:id/summary', auth, async (req, res) => {
  const { id } = paramsSchema.parse(req.params);
  const uid = (req as any).uid as string;

  const link = await prisma.link.findFirst({ where: { id, userId: uid } });
  if (!link) return res.status(404).json({ message: 'Not found' });

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [total, last24h, last] = await Promise.all([
    prisma.click.count({ where: { linkId: id } }),
    prisma.click.count({ where: { linkId: id, ts: { gt: since } } }),
    prisma.click.findFirst({
      where: { linkId: id },
      orderBy: { ts: 'desc' },
      select: { ts: true },
    }),
  ]);

  res.json({ total, last24h, lastClick: last?.ts ?? null });
});

export default router;
