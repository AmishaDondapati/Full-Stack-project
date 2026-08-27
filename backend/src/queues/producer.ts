import { Queue } from 'bullmq';
import { createRedisConnection } from '../config/redis';
import { logger } from '../utils/logger';

// ─── Queue definitions ────────────────────────────────────────────────────────
// Each queue uses its own Redis connection (BullMQ requirement).

let resumeQueue: Queue | null = null;
let notificationQueue: Queue | null = null;

function getResumeQueue(): Queue {
  if (!resumeQueue) {
    resumeQueue = new Queue('resume-processing', {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    });
  }
  return resumeQueue;
}

function getNotificationQueue(): Queue {
  if (!notificationQueue) {
    notificationQueue = new Queue('notification', {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 200,
        removeOnFail: 100,
      },
    });
  }
  return notificationQueue;
}

// ─── Add resume processing job ────────────────────────────────────────────────
export async function addResumeProcessingJob(data: {
  applicationId: string;
  candidateId: string;
  jobId: string;
  resumeUrl: string | null;
}): Promise<void> {
  try {
    const queue = getResumeQueue();
    await queue.add('process-resume', data, {
      jobId: `resume-${data.applicationId}`, // Idempotency key
    });
    logger.info('Resume processing job queued', { applicationId: data.applicationId });
  } catch (err) {
    logger.error('Failed to add resume job to queue', { error: (err as Error).message });
    throw err;
  }
}

// ─── Add notification job ─────────────────────────────────────────────────────
export async function addNotificationJob(data: {
  userId: string;
  title: string;
  message: string;
  type: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const queue = getNotificationQueue();
    await queue.add('send-notification', data);
    logger.debug('Notification job queued', { userId: data.userId, type: data.type });
  } catch (err) {
    logger.warn('Failed to queue notification', { error: (err as Error).message });
  }
}
