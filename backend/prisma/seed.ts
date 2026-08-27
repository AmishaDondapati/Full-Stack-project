/**
 * Seed Script — Recruitment Platform
 *
 * Creates realistic development data:
 *   - 1 Platform Admin
 *   - 3 Companies (TechCorp, FinServe, MediaHub)
 *   - Each company: 1 Admin, 2 Recruiters, 2 Interviewers
 *   - 5 Candidates who apply to jobs across multiple companies
 *   - Jobs, Applications with status history, Interviews, Feedback
 *   - Audit log entries
 *
 * Run: npx ts-node prisma/seed.ts
 */

import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const HASH_ROUNDS = 10;
const DEFAULT_PASSWORD = process.env.SEED_PASSWORD || 'Seed@1234';

async function hash(pw: string) { return bcrypt.hash(pw, HASH_ROUNDS); }

async function main() {
  console.log('🌱 Seeding database...');
  console.log('   Default password for all seed accounts:', DEFAULT_PASSWORD);

  // ── Clean in correct order (FK-safe) ───────────────────────────────────────
  await prisma.auditLog.deleteMany();
  await prisma.webhookDelivery.deleteMany();
  await prisma.webhookEndpoint.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.interviewFeedback.deleteMany();
  await prisma.interviewPanelist.deleteMany();
  await prisma.interview.deleteMany();
  await prisma.resumeAnalysis.deleteMany();
  await prisma.applicationStatusHistory.deleteMany();
  await prisma.application.deleteMany();
  await prisma.job.deleteMany();
  await prisma.experience.deleteMany();
  await prisma.education.deleteMany();
  await prisma.candidate.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();
  console.log('   ✓ Cleaned existing data');

  // ── 1. Platform Admin ───────────────────────────────────────────────────────
  const platformAdmin = await prisma.user.create({
    data: {
      email:        'admin@recruitai.platform',
      passwordHash: await hash(DEFAULT_PASSWORD),
      firstName:    'Platform',
      lastName:     'Admin',
      role:         'PLATFORM_ADMIN',
    },
  });
  console.log('   ✓ Platform Admin:', platformAdmin.email);

  // ── 2. Companies ────────────────────────────────────────────────────────────
  const companies = await Promise.all([
    prisma.tenant.create({ data: { name: 'TechCorp Solutions', slug: 'techcorp', industry: 'Technology', website: 'https://techcorp.example.com', description: 'Leading software development company' } }),
    prisma.tenant.create({ data: { name: 'FinServe Capital',  slug: 'finserve',  industry: 'Finance',    website: 'https://finserve.example.com',  description: 'Financial services and investment firm' } }),
    prisma.tenant.create({ data: { name: 'MediaHub Inc',      slug: 'mediahub',  industry: 'Media',      website: 'https://mediahub.example.com',  description: 'Digital media and content platform' } }),
  ]);
  const [techcorp, finserve, mediahub] = companies;
  console.log('   ✓ Companies: TechCorp, FinServe, MediaHub');

  // ── Helper: create company users ────────────────────────────────────────────
  async function createCompanyUsers(tenant: typeof techcorp, prefix: string) {
    const admin = await prisma.user.create({ data: {
      email: `admin@${tenant.slug}.example.com`, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: `${prefix}Admin`, lastName: 'User', role: 'COMPANY_ADMIN', tenantId: tenant.id,
    }});
    const r1 = await prisma.user.create({ data: {
      email: `recruiter1@${tenant.slug}.example.com`, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: `${prefix}Rec1`, lastName: 'Recruiter', role: 'RECRUITER', tenantId: tenant.id,
    }});
    const r2 = await prisma.user.create({ data: {
      email: `recruiter2@${tenant.slug}.example.com`, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: `${prefix}Rec2`, lastName: 'Recruiter', role: 'RECRUITER', tenantId: tenant.id,
    }});
    const i1 = await prisma.user.create({ data: {
      email: `interviewer1@${tenant.slug}.example.com`, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: `${prefix}Int1`, lastName: 'Interviewer', role: 'INTERVIEWER', tenantId: tenant.id,
    }});
    const i2 = await prisma.user.create({ data: {
      email: `interviewer2@${tenant.slug}.example.com`, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: `${prefix}Int2`, lastName: 'Interviewer', role: 'INTERVIEWER', tenantId: tenant.id,
    }});
    return { admin, r1, r2, i1, i2 };
  }

  const tcUsers = await createCompanyUsers(techcorp, 'TC');
  const fsUsers = await createCompanyUsers(finserve, 'FS');
  const mhUsers = await createCompanyUsers(mediahub, 'MH');
  console.log('   ✓ Company users created (3 admins, 6 recruiters, 6 interviewers)');

  // ── 3. Candidates ───────────────────────────────────────────────────────────
  async function createCandidate(
    email: string, first: string, last: string,
    skills: string[], headline: string, bio: string
  ) {
    const user = await prisma.user.create({ data: {
      email, passwordHash: await hash(DEFAULT_PASSWORD),
      firstName: first, lastName: last, role: 'CANDIDATE',
    }});
    const candidate = await prisma.candidate.create({ data: {
      userId: user.id, headline, bio, skills,
      location: 'Bangalore, India', phone: '+91 98765 43210',
    }});
    return { user, candidate };
  }

  const alice   = await createCandidate('alice@candidate.example.com',   'Alice',   'Johnson',  ['React','Node.js','TypeScript','PostgreSQL'], 'Full-Stack Developer', 'Experienced full-stack developer with 4 years in web apps');
  const bob     = await createCandidate('bob@candidate.example.com',     'Bob',     'Smith',    ['Java','Spring Boot','MySQL','Docker'],        'Java Backend Engineer','Java developer specializing in enterprise applications');
  const carol   = await createCandidate('carol@candidate.example.com',   'Carol',   'Williams', ['Python','Django','Machine Learning','AWS'],   'Data Engineer',        'Data engineer with ML background');
  const david   = await createCandidate('david@candidate.example.com',   'David',   'Brown',    ['React','Vue.js','CSS','Figma'],               'Frontend Developer',   'UI/UX focused frontend developer');
  const eva     = await createCandidate('eva@candidate.example.com',     'Eva',     'Martinez', ['Node.js','MongoDB','Redis','TypeScript'],      'Backend Developer',    'Backend specialist with distributed systems experience');
  console.log('   ✓ Candidates: Alice, Bob, Carol, David, Eva');

  // ── 4. Jobs ─────────────────────────────────────────────────────────────────
  async function makeJob(tenantId: string, createdById: string, title: string, desc: string, skills: string[], status: 'PUBLISHED'|'DRAFT'|'CLOSED' = 'PUBLISHED') {
    return prisma.job.create({ data: {
      title, description: desc, location: 'Bangalore, India',
      employmentType: 'FULL_TIME', skills, status,
      salaryMin: 800000, salaryMax: 1500000, currency: 'INR',
      tenantId, createdById,
    }});
  }

  // TechCorp jobs
  const tcJob1 = await makeJob(techcorp.id, tcUsers.r1.id, 'Senior Full-Stack Developer',    'Build scalable web applications using React and Node.js',     ['React','Node.js','TypeScript','PostgreSQL']);
  const tcJob2 = await makeJob(techcorp.id, tcUsers.r1.id, 'DevOps Engineer',               'Manage CI/CD pipelines and cloud infrastructure',             ['Docker','Kubernetes','AWS','Linux'],        'PUBLISHED');
  const tcJob3 = await makeJob(techcorp.id, tcUsers.r2.id, 'Junior React Developer',        'Join our growing frontend team',                              ['React','JavaScript','CSS','HTML'],          'DRAFT');

  // FinServe jobs
  const fsJob1 = await makeJob(finserve.id, fsUsers.r1.id, 'Java Backend Engineer',         'Develop core banking system modules',                         ['Java','Spring Boot','MySQL','Microservices']);
  const fsJob2 = await makeJob(finserve.id, fsUsers.r1.id, 'Data Analyst',                  'Analyze financial data and create reports',                   ['Python','SQL','Pandas','Excel'],            'PUBLISHED');
  const fsJob3 = await makeJob(finserve.id, fsUsers.r2.id, 'Risk Analyst',                  'Assess financial risk for investment products',               ['Excel','SQL','Risk Management'],            'CLOSED');

  // MediaHub jobs
  const mhJob1 = await makeJob(mediahub.id, mhUsers.r1.id, 'Frontend Developer',            'Build engaging content delivery interfaces',                  ['React','Vue.js','CSS','JavaScript']);
  const mhJob2 = await makeJob(mediahub.id, mhUsers.r2.id, 'Content Engineer',              'Build and maintain content management systems',               ['Node.js','MongoDB','GraphQL','Redis'],      'PUBLISHED');
  console.log('   ✓ Jobs created (3 TechCorp, 3 FinServe, 2 MediaHub)');

  // ── 5. Applications with full history ──────────────────────────────────────
  async function apply(
    candidateId: string, jobId: string, coverLetter: string,
    statusFlow: Array<{ status: string; changedById: string; note: string }>
  ) {
    const app = await prisma.application.create({ data: {
      jobId, candidateId, coverLetter,
      status: statusFlow[statusFlow.length - 1].status as any,
    }});
    for (let i = 0; i < statusFlow.length; i++) {
      await prisma.applicationStatusHistory.create({ data: {
        applicationId: app.id,
        fromStatus:    i === 0 ? null : statusFlow[i-1].status as any,
        toStatus:      statusFlow[i].status as any,
        changedById:   statusFlow[i].changedById,
        note:          statusFlow[i].note,
      }});
    }
    return app;
  }

  // Alice applies to TechCorp (SHORTLISTED) and FinServe (UNDER_REVIEW)
  const aliceApp1 = await apply(alice.candidate.id, tcJob1.id, 'Excited to join TechCorp!', [
    { status: 'APPLIED',       changedById: alice.user.id,   note: 'Application submitted' },
    { status: 'UNDER_REVIEW',  changedById: tcUsers.r1.id,   note: 'Reviewing application' },
    { status: 'SHORTLISTED',   changedById: tcUsers.r1.id,   note: 'Strong candidate for interview' },
  ]);
  const aliceApp2 = await apply(alice.candidate.id, fsJob2.id, 'Interested in data analysis', [
    { status: 'APPLIED',       changedById: alice.user.id,   note: 'Application submitted' },
    { status: 'UNDER_REVIEW',  changedById: fsUsers.r1.id,   note: 'Initial review' },
  ]);

  // Bob applies to FinServe (INTERVIEW_SCHEDULED) and TechCorp (REJECTED)
  const bobApp1 = await apply(bob.candidate.id, fsJob1.id, 'Java expert with banking experience', [
    { status: 'APPLIED',              changedById: bob.user.id,    note: 'Application submitted' },
    { status: 'UNDER_REVIEW',         changedById: fsUsers.r1.id,  note: 'Reviewed' },
    { status: 'SHORTLISTED',          changedById: fsUsers.r1.id,  note: 'Good Java skills' },
    { status: 'INTERVIEW_SCHEDULED',  changedById: fsUsers.r1.id,  note: 'Technical round scheduled' },
  ]);
  const bobApp2 = await apply(bob.candidate.id, tcJob1.id, 'Looking to expand into TypeScript', [
    { status: 'APPLIED',      changedById: bob.user.id,   note: 'Application submitted' },
    { status: 'UNDER_REVIEW', changedById: tcUsers.r1.id, note: 'Reviewed resume' },
    { status: 'REJECTED',     changedById: tcUsers.r1.id, note: 'Insufficient TypeScript experience' },
  ]);

  // Carol applies to MediaHub (SELECTED) and FinServe
  const carolApp1 = await apply(carol.candidate.id, mhJob2.id, 'Backend specialist with MongoDB', [
    { status: 'APPLIED',             changedById: carol.user.id,   note: 'Application submitted' },
    { status: 'UNDER_REVIEW',        changedById: mhUsers.r2.id,   note: 'Initial review' },
    { status: 'SHORTLISTED',         changedById: mhUsers.r2.id,   note: 'Excellent profile' },
    { status: 'INTERVIEW_SCHEDULED', changedById: mhUsers.r2.id,   note: 'Technical interview' },
    { status: 'INTERVIEW_COMPLETED', changedById: mhUsers.i1.id,   note: 'Strong performance' },
    { status: 'SELECTED',            changedById: mhUsers.admin.id, note: 'Offer extended' },
  ]);
  const carolApp2 = await apply(carol.candidate.id, fsJob2.id, 'Data engineering experience', [
    { status: 'APPLIED',      changedById: carol.user.id,  note: 'Application submitted' },
    { status: 'UNDER_REVIEW', changedById: fsUsers.r1.id,  note: 'Under review' },
  ]);

  // David applies to MediaHub and TechCorp
  const davidApp1 = await apply(david.candidate.id, mhJob1.id, 'Frontend dev with design sense', [
    { status: 'APPLIED',      changedById: david.user.id,  note: 'Application submitted' },
    { status: 'UNDER_REVIEW', changedById: mhUsers.r1.id,  note: 'Reviewing portfolio' },
    { status: 'SHORTLISTED',  changedById: mhUsers.r1.id,  note: 'Good portfolio' },
  ]);
  const davidApp2 = await apply(david.candidate.id, tcJob3.id, 'React specialist', [
    { status: 'APPLIED',      changedById: david.user.id,  note: 'Application submitted' },
    { status: 'UNDER_REVIEW', changedById: tcUsers.r2.id,  note: 'Initial review' },
  ]);

  // Eva applies to TechCorp and MediaHub
  const evaApp1 = await apply(eva.candidate.id, tcJob1.id, 'Node.js expert seeking new challenges', [
    { status: 'APPLIED',             changedById: eva.user.id,    note: 'Application submitted' },
    { status: 'UNDER_REVIEW',        changedById: tcUsers.r1.id,  note: 'Strong backend skills' },
    { status: 'SHORTLISTED',         changedById: tcUsers.r1.id,  note: 'Excellent Redis/Node.js background' },
    { status: 'INTERVIEW_SCHEDULED', changedById: tcUsers.r1.id,  note: 'System design interview' },
  ]);
  const evaApp2 = await apply(eva.candidate.id, mhJob2.id, 'Backend developer with content platform experience', [
    { status: 'APPLIED',      changedById: eva.user.id,   note: 'Application submitted' },
    { status: 'UNDER_REVIEW', changedById: mhUsers.r2.id, note: 'Reviewing' },
  ]);
  console.log('   ✓ Applications created (10 total with full status history)');

  // ── 6. Interviews ───────────────────────────────────────────────────────────
  const futureDate = (daysFromNow: number) => new Date(Date.now() + daysFromNow * 86400000);

  const aliceInterview = await prisma.interview.create({ data: {
    applicationId: aliceApp1.id,
    scheduledAt:   futureDate(3),
    duration:      60, type: 'VIDEO',
    meetingUrl:    'https://meet.google.com/abc-defg-hij',
    status:        'SCHEDULED',
    notes:         'System design + React deep dive',
    panelists: { create: [{ userId: tcUsers.i1.id }, { userId: tcUsers.i2.id }] },
  }});

  const bobInterview = await prisma.interview.create({ data: {
    applicationId: bobApp1.id,
    scheduledAt:   futureDate(5),
    duration:      90, type: 'TECHNICAL',
    meetingUrl:    'https://meet.google.com/xyz-mnop-rst',
    status:        'SCHEDULED',
    notes:         'Java coding round + banking domain knowledge',
    panelists: { create: [{ userId: fsUsers.i1.id }] },
  }});

  const carolInterview = await prisma.interview.create({ data: {
    applicationId: carolApp1.id,
    scheduledAt:   futureDate(-7), // Past — already completed
    duration:      60, type: 'VIDEO',
    status:        'COMPLETED',
    notes:         'Node.js backend assessment',
    panelists: { create: [{ userId: mhUsers.i1.id }, { userId: mhUsers.i2.id }] },
  }});

  // Feedback for completed interview
  await prisma.interviewFeedback.create({ data: {
    interviewId:         carolInterview.id,
    userId:              mhUsers.i1.id,
    rating:              9,
    technicalScore:      9,
    communicationScore:  8,
    problemSolvingScore: 9,
    notes:               'Excellent MongoDB and Node.js knowledge. Solved all problems efficiently. Great communication.',
    recommendation:      'STRONG_YES',
  }});

  const evaInterview = await prisma.interview.create({ data: {
    applicationId: evaApp1.id,
    scheduledAt:   futureDate(7),
    duration:      90, type: 'TECHNICAL',
    meetingUrl:    'https://meet.google.com/eva-tech-round',
    status:        'SCHEDULED',
    notes:         'System design: distributed cache + Redis',
    panelists: { create: [{ userId: tcUsers.i1.id }] },
  }});
  console.log('   ✓ Interviews created (4 interviews, 1 with feedback)');

  // ── 7. Notifications ────────────────────────────────────────────────────────
  await prisma.notification.createMany({ data: [
    { userId: alice.user.id,   title: 'Application Shortlisted',    message: 'Your application for Senior Full-Stack Developer at TechCorp has been shortlisted!',    type: 'APPLICATION_STATUS_CHANGED', isRead: false, metadata: { applicationId: aliceApp1.id, status: 'SHORTLISTED' } },
    { userId: alice.user.id,   title: 'Interview Scheduled',        message: 'Your interview for Senior Full-Stack Developer is scheduled in 3 days',                  type: 'INTERVIEW_SCHEDULED', isRead: false },
    { userId: bob.user.id,     title: 'Interview Scheduled',        message: 'Your interview for Java Backend Engineer at FinServe is scheduled',                      type: 'INTERVIEW_SCHEDULED', isRead: true },
    { userId: bob.user.id,     title: 'Application Status Update',  message: 'Your application at TechCorp was not shortlisted this time',                            type: 'APPLICATION_STATUS_CHANGED', isRead: false },
    { userId: carol.user.id,   title: '🎉 Congratulations!',        message: 'You have been SELECTED for the Content Engineer role at MediaHub!',                     type: 'APPLICATION_STATUS_CHANGED', isRead: true },
    { userId: eva.user.id,     title: 'Application Shortlisted',    message: 'Your application for Senior Full-Stack Developer has been shortlisted at TechCorp',      type: 'APPLICATION_STATUS_CHANGED', isRead: false },
    // Recruiter notifications
    { userId: tcUsers.r1.id,   tenantId: techcorp.id, title: 'New Application', message: 'New application for Senior Full-Stack Developer from Alice Johnson',        type: 'APPLICATION_SUBMITTED' },
    { userId: fsUsers.r1.id,   tenantId: finserve.id, title: 'New Application', message: 'New application for Java Backend Engineer from Bob Smith',                  type: 'APPLICATION_SUBMITTED' },
    { userId: mhUsers.r2.id,   tenantId: mediahub.id, title: 'New Application', message: 'New application for Content Engineer from Carol Williams',                  type: 'APPLICATION_SUBMITTED' },
  ]});
  console.log('   ✓ Notifications created');

  // ── 8. Audit Logs ───────────────────────────────────────────────────────────
  const auditEntries = [
    { actorId: platformAdmin.id, action: 'COMPANY_CREATED', entityType: 'Company', entityId: techcorp.id, description: `Platform Admin created company: TechCorp Solutions` },
    { actorId: platformAdmin.id, action: 'COMPANY_CREATED', entityType: 'Company', entityId: finserve.id,  description: `Platform Admin created company: FinServe Capital` },
    { actorId: platformAdmin.id, action: 'COMPANY_CREATED', entityType: 'Company', entityId: mediahub.id,  description: `Platform Admin created company: MediaHub Inc` },
    { actorId: tcUsers.admin.id, tenantId: techcorp.id, action: 'USER_CREATED', entityType: 'User', entityId: tcUsers.r1.id, description: `Company Admin created Recruiter: TechCorp Rec1` },
    { actorId: tcUsers.admin.id, tenantId: techcorp.id, action: 'USER_CREATED', entityType: 'User', entityId: tcUsers.r2.id, description: `Company Admin created Recruiter: TechCorp Rec2` },
    { actorId: tcUsers.r1.id,    tenantId: techcorp.id, action: 'JOB_CREATED',   entityType: 'Job', entityId: tcJob1.id,    description: `Recruiter created job: Senior Full-Stack Developer` },
    { actorId: tcUsers.r1.id,    tenantId: techcorp.id, action: 'JOB_PUBLISHED', entityType: 'Job', entityId: tcJob1.id,    description: `Job published: Senior Full-Stack Developer` },
    { actorId: alice.user.id,    action: 'APPLICATION_CREATED', entityType: 'Application', entityId: aliceApp1.id, description: `Alice Johnson applied for Senior Full-Stack Developer at TechCorp` },
    { actorId: bob.user.id,      action: 'APPLICATION_CREATED', entityType: 'Application', entityId: bobApp1.id,   description: `Bob Smith applied for Java Backend Engineer at FinServe` },
    { actorId: carol.user.id,    action: 'APPLICATION_CREATED', entityType: 'Application', entityId: carolApp1.id, description: `Carol Williams applied for Content Engineer at MediaHub` },
    { actorId: tcUsers.r1.id,    tenantId: techcorp.id, action: 'APPLICATION_STATUS_CHANGED', entityType: 'Application', entityId: aliceApp1.id, description: `Application shortlisted: Alice Johnson for Full-Stack role` },
    { actorId: mhUsers.admin.id, tenantId: mediahub.id, action: 'APPLICATION_STATUS_CHANGED', entityType: 'Application', entityId: carolApp1.id, description: `Carol Williams SELECTED for Content Engineer role` },
    { actorId: tcUsers.r1.id,    tenantId: techcorp.id, action: 'INTERVIEW_CREATED', entityType: 'Interview', entityId: aliceInterview.id, description: `Interview scheduled for Alice Johnson` },
    { actorId: mhUsers.i1.id,    tenantId: mediahub.id, action: 'FEEDBACK_SUBMITTED', entityType: 'Interview', entityId: carolInterview.id, description: `Interview feedback submitted: Carol Williams rated 9/10` },
  ];

  for (const entry of auditEntries) {
    await prisma.auditLog.create({ data: entry as any });
  }
  console.log('   ✓ Audit log entries created');

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log('\n✅ Seeding complete!\n');
  console.log('═══════════════════════════════════════════════════════');
  console.log('  LOGIN CREDENTIALS (password:', DEFAULT_PASSWORD, ')');
  console.log('═══════════════════════════════════════════════════════');
  console.log('  PLATFORM ADMIN: admin@recruitai.platform');
  console.log('');
  console.log('  TECHCORP (Technology)');
  console.log('    Admin:        admin@techcorp.example.com');
  console.log('    Recruiter 1:  recruiter1@techcorp.example.com');
  console.log('    Recruiter 2:  recruiter2@techcorp.example.com');
  console.log('    Interviewer 1: interviewer1@techcorp.example.com');
  console.log('    Interviewer 2: interviewer2@techcorp.example.com');
  console.log('');
  console.log('  FINSERVE (Finance)');
  console.log('    Admin:        admin@finserve.example.com');
  console.log('    Recruiter 1:  recruiter1@finserve.example.com');
  console.log('    Recruiter 2:  recruiter2@finserve.example.com');
  console.log('    Interviewer 1: interviewer1@finserve.example.com');
  console.log('    Interviewer 2: interviewer2@finserve.example.com');
  console.log('');
  console.log('  MEDIAHUB (Media)');
  console.log('    Admin:        admin@mediahub.example.com');
  console.log('    Recruiter 1:  recruiter1@mediahub.example.com');
  console.log('    Recruiter 2:  recruiter2@mediahub.example.com');
  console.log('    Interviewer 1: interviewer1@mediahub.example.com');
  console.log('    Interviewer 2: interviewer2@mediahub.example.com');
  console.log('');
  console.log('  CANDIDATES');
  console.log('    alice@candidate.example.com  (React/Node.js)');
  console.log('    bob@candidate.example.com    (Java/Spring)');
  console.log('    carol@candidate.example.com  (Python/ML) — SELECTED');
  console.log('    david@candidate.example.com  (React/Vue)');
  console.log('    eva@candidate.example.com    (Node.js/Redis)');
  console.log('═══════════════════════════════════════════════════════\n');
}

main()
  .catch(e => { console.error('❌ Seed failed:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
