import { Response } from 'express';
import OpenAI from 'openai';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AuthRequest, Role } from '../types';
import { sendSuccess, sendBadRequest, sendError } from '../utils/apiResponse';
import { logger } from '../utils/logger';

// â”€â”€ AI Chat assistant (recruiter/company_admin only) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function aiChat(req: AuthRequest, res: Response): Promise<void> {
  const { message, context } = req.body;
  if (!message?.trim()) { sendBadRequest(res, 'message is required'); return; }

  if (!env.AI_API_KEY || env.AI_API_KEY === 'sk-replace-with-your-openai-key') {
    sendError(res,
      'AI API key not configured. Set AI_API_KEY in backend/.env to enable AI features.',
      503
    );
    return;
  }

  const user      = req.user!;
  const tenantId  = user.tenantId;

  // Build real data context (only from authorized tenant)
  let dataContext = '';
  if (tenantId) {
    const [jobs, apps] = await Promise.all([
      prisma.job.findMany({
        where: { tenantId },
        select: { title: true, status: true, _count: { select: { applications: true } } },
        take: 15,
      }),
      prisma.application.findMany({
        where: { job: { tenantId } },
        select: {
          status: true,
          candidate: { select: { user: { select: { firstName: true, lastName: true } }, skills: true } },
          job:       { select: { title: true } },
          analysis:  { select: { matchScore: true, matchingSkills: true, missingSkills: true, summary: true } },
        },
        take: 20,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const jobSummary = jobs.map(j => `Job: ${j.title} | Status: ${j.status} | Apps: ${j._count.applications}`).join('\n');
    const appSummary = apps.map(a =>
      `Candidate: ${a.candidate?.user?.firstName} ${a.candidate?.user?.lastName} | Job: ${a.job?.title} | Status: ${a.status} | AI Score: ${a.analysis?.matchScore ?? 'N/A'}%`
    ).join('\n');

    dataContext = `\n\n=== YOUR RECRUITMENT DATA ===\nJOBS:\n${jobSummary}\n\nAPPLICATIONS:\n${appSummary}`;
  }

  const systemPrompt = `You are an expert AI recruitment assistant for the company's hiring team.
You ONLY have access to the data provided below. Never fabricate candidate details.
Always be concise and actionable.
You are serving: ${user.role} (tenantId: ${tenantId ?? 'platform'})
${dataContext}`;

  try {
    const openai   = new OpenAI({ apiKey: env.AI_API_KEY, baseURL: env.AI_BASE_URL });
    const response = await openai.chat.completions.create({
      model: env.AI_MODEL,
      messages: [
        { role: 'system',  content: systemPrompt },
        { role: 'user',    content: message },
      ],
      max_tokens: 800,
      temperature: 0.4,
    });

    const reply = response.choices[0]?.message?.content ?? 'No response from AI.';
    logger.info('AI chat response', { userId: user.id, messageLength: message.length });
    sendSuccess(res, { reply });
  } catch (err: any) {
    logger.error('AI chat error', { error: err.message });
    sendError(res, `AI service error: ${err.message}`, 502);
  }
}

// â”€â”€ AI resume analysis trigger (manual retry) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export async function getResumeAnalysis(req: AuthRequest, res: Response): Promise<void> {
  const applicationId = req.params.applicationId as string;
  const user = req.user!;

  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { job: { select: { tenantId: true } }, analysis: true },
  });
  if (!application) { sendBadRequest(res, 'Application not found'); return; }

  // Tenant isolation
  if (user.role !== Role.PLATFORM_ADMIN && application.job.tenantId !== user.tenantId) {
    sendBadRequest(res, 'Access denied'); return;
  }

  if (!application.analysis) {
    sendSuccess(res, null, 'Analysis pending â€” resume is being processed in the background');
    return;
  }
  sendSuccess(res, application.analysis);
}

