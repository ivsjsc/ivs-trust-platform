import { Worker } from 'bullmq';

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  console.log('Worker started without REDIS_URL; no queues are attached.');
} else {
  const worker = new Worker(
    'qr-anchoring',
    async (job) => {
      console.log(`Mock QR anchoring job received: ${job.id}`);
    },
    {
      connection: {
        url: redisUrl
      }
    }
  );

  worker.on('failed', (job, error) => {
    console.error(`Job ${job?.id ?? 'unknown'} failed`, error);
  });
}
