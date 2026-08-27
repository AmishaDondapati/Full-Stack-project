import { Router } from 'express';
import { applyForJob, getApplications, getApplicationById, updateApplicationStatus } from '../controllers/applications.controller';
import { authenticate, authorize, requireTenant } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

// POST /api/v1/applications/jobs/:jobId — candidate applies
router.post('/jobs/:jobId', authenticate, authorize(Role.CANDIDATE), applyForJob);

// GET /api/v1/applications — recruiter/admin sees tenant apps, candidate sees own
router.get('/', authenticate, getApplications);

// GET /api/v1/applications/:id
router.get('/:id', authenticate, getApplicationById);

// PATCH /api/v1/applications/:id/status — recruiter/admin only
router.patch('/:id/status', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, updateApplicationStatus);

export default router;
