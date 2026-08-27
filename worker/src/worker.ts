import dotenv from 'dotenv';
import path from 'path';

// Load env from root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
// Also try worker-local .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import OpenAI from 'openai';
import * as winston from 'winston';

// ─── Logger ───────────────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.colorize(),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const m = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} [Worker][${level}] ${message}${m}`;
    })
  ),
  transports: [new winston.transports.Console()],
});

// ─── Connections ──────────────────────────────────────────────────────────────
const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const prisma = new PrismaClient();
const openai = new OpenAI({
  apiKey: process.env.AI_API_KEY ?? '',
  baseURL: process.env.AI_BASE_URL ?? 'https://api.openai.com/v1',
});

function createRedisConn() {
  return new Redis(redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: false });
}

// ─── Resume Processing Worker ─────────────────────────────────────────────────
const resumeWorker = new Worker(
  'resume-processing',
  async (job: Job) => {
    const { applicationId, candidateId, jobId, resumeUrl } = job.data;
    logger.info('Processing resume analysis', { applicationId, jobId });

    // Get job requirements and candidate skills
    const [dbJob, candidate] = await Promise.all([
      prisma.job.findUnique({ where: { id: jobId }, select: { title: true, skills: true, description: true } }),
      prisma.candidate.findUnique({ where: { id: candidateId }, select: { skills: true, bio: true } }),
    ]);

    if (!dbJob) throw new Error(`Job ${jobId} not found`);

    // Build AI prompt
    const prompt = `
You are an expert ATS (Applicant Tracking System) analyst.

Analyze this candidate for the following job and return a JSON response.

JOB:
Title: ${dbJob.title}
Required Skills: ${dbJob.skills.join(', ')}
Description: ${dbJob.description}

CANDIDATE:
Skills: ${candidate?.skills?.join(', ') ?? 'Not provided'}
Bio: ${candidate?.bio ?? 'Not provided'}
Resume URL: ${resumeUrl ?? 'Not uploaded yet'}

Respond ONLY with valid JSON in this exact format:
{
  "skills": ["list", "of", "detected", "candidate", "skills"],
  "experience": "Brief summary of experience level",
  "education": "Brief education summary",
  "summary": "2-3 sentence professional summary",
  "matchingSkills": ["skills", "from", "job", "that", "candidate", "has"],
  "missingSkills": ["required", "skills", "candidate", "lacks"],
  "matchScore": 75,
  "feedback": "Actionable recruiter feedback in 2-3 sentences"
}
matchScore must be a number between 0-100.
`;

    let analysis;
    try {
      if (!process.env.AI_API_KEY || process.env.AI_API_KEY === 'sk-replace-with-your-openai-key') {
        // AI key not configured — create a placeholder analysis
        logger.warn('AI API key not configured — creating placeholder analysis', { applicationId });
        analysis = {
          skills: candidate?.skills ?? [],
          experience: 'Analysis pending — AI key not configured',
          education: 'Not analyzed',
          summary: 'Resume analysis requires AI API key configuration',
          matchingSkills: (candidate?.skills ?? []).filter((s: string) => dbJob.skills.includes(s)),
          missingSkills: dbJob.skills.filter(s => !(candidate?.skills ?? []).includes(s)),
          matchScore: 0,
          feedback: 'Configure AI_API_KEY in .env to enable AI-powered resume analysis',
        };
      } else {
        const completion = await openai.chat.completions.create({
          model: process.env.AI_MODEL ?? 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
        });

        const raw = completion.choices[0]?.message?.content ?? '{}';
        analysis = JSON.parse(raw);
      }
    } catch (aiErr) {
      logger.error('AI processing failed', { applicationId, error: (aiErr as Error).message });
      analysis = {
        skills: [],
        experience: 'AI processing failed',
        education: 'AI processing failed',
        summary: 'AI analysis could not be completed',
        matchingSkills: [],
        missingSkills: dbJob.skills,
        matchScore: 0,
        feedback: 'AI analysis failed — please review manually',
      };
    }

    // Upsert analysis result
    await prisma.resumeAnalysis.upsert({
      where: { applicationId },
      create: {
        applicationId,
        skills: analysis.skills ?? [],
        experience: analysis.experience,
        education: analysis.education,
        summary: analysis.summary,
        matchingSkills: analysis.matchingSkills ?? [],
        missingSkills: analysis.missingSkills ?? [],
        matchScore: analysis.matchScore ?? 0,
        feedback: analysis.feedback,
        rawResponse: JSON.stringify(analysis),
      },
      update: {
        skills: analysis.skills ?? [],
        experience: analysis.experience,
        education: analysis.education,
        summary: analysis.summary,
        matchingSkills: analysis.matchingSkills ?? [],
        missingSkills: analysis.missingSkills ?? [],
        matchScore: analysis.matchScore ?? 0,
        feedback: analysis.feedback,
        rawResponse: JSON.stringify(analysis),
        processedAt: new Date(),
      },
    });

    // Update application status to UNDER_REVIEW if it's still APPLIED
    await prisma.application.updateMany({
      where: { id: applicationId, status: 'APPLIED' },
      data: { status: 'UNDER_REVIEW' },
    });

    logger.info('Resume analysis complete', { applicationId, matchScore: analysis.matchScore });
    return { applicationId, matchScore: analysis.matchScore };
  },
  {
    connection: createRedisConn(),
    concurrency: 5,
  }
);

// ─── Notification Worker ──────────────────────────────────────────────────────
const notificationWorker = new Worker(
  'notification',
  async (job: Job) => {
    const { userId, title, message, type, metadata } = job.data;
    logger.info('Processing notification', { userId, type });

    await prisma.notification.create({
      data: { userId, title, message, type, metadata: metadata ?? {} },
    });

    // TODO Phase 19: broadcast via WebSocket here
    logger.info('Notification stored', { userId, type });
  },
  { connection: createRedisConn(), concurrency: 10 }
);

// ─── Event handlers ───────────────────────────────────────────────────────────
resumeWorker.on('completed', (job) => {
  logger.info('Job completed', { queue: 'resume-processing', jobId: job.id });
});
resumeWorker.on('failed', (job, err) => {
  logger.error('Job failed', { queue: 'resume-processing', jobId: job?.id, error: err.message });
});
notificationWorker.on('completed', (job) => {
  logger.info('Job completed', { queue: 'notification', jobId: job.id });
});
notificationWorker.on('failed', (job, err) => {
  logger.error('Job failed', { queue: 'notification', jobId: job?.id, error: err.message });
});

// ─── Startup ──────────────────────────────────────────────────────────────────
async function main() {
  try {
    await prisma.$connect();
    logger.info('Worker started', {
      queues: ['resume-processing', 'notification'],
      redis: redisUrl,
    });
  } catch (err) {
    logger.error('Worker startup failed', { error: (err as Error).message });
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  logger.info('Shutting down workers...');
  await resumeWorker.close();
  await notificationWorker.close();
  await prisma.$disconnect();
  process.exit(0);
});

main();
