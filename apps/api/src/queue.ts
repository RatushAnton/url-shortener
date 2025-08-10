import Queue from 'bull';
import { CONFIG } from './config';
import { prisma } from './prisma';

export const clickQueue = new Queue('clicks', CONFIG.redisUrl);

// background processor
clickQueue.process(async (job) => {
  const { linkId, payload } = job.data as {
    linkId: string; payload: Record<string, string | undefined>;
  };
  await prisma.click.create({
    data: {
      linkId,
      ipHash: payload.ipHash,
      ua: payload.ua,
      ref: payload.ref,
      country: payload.country,
      device: payload.device,
    },
  });
});
