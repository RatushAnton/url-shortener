import { Router } from 'express';
import { prisma } from './prisma';
import { clickQueue } from './queue';
import crypto from 'crypto';

const router = Router();

function hashIP(ip?: string) {
  if (!ip) return undefined;
  return crypto.createHash('sha1').update(ip).digest('hex').slice(0, 16);
}

router.get('/:slug', async (req, res) => {
  const { slug } = req.params;
  const link = await prisma.link.findUnique({ where: { slug } });
  if (!link) return res.status(404).send('Not found');

  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress;
  const ua = req.headers['user-agent'];
  const ref = req.headers['referer'] as string | undefined;

  await clickQueue.add({
    linkId: link.id,
    payload: { ipHash: hashIP(ip ?? undefined), ua, ref },
  });

  return res.redirect(302, link.target);
});

export default router;
