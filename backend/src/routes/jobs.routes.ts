import { Router } from 'express';
import { createJob, getJobs, getJobById, updateJob, deleteJob } from '../controllers/jobs.controller';
import { authenticate, authorize, requireTenant, optionalAuth } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

// GET /api/v1/jobs — public (published) or tenant-scoped
router.get('/', optionalAuth, getJobs);

// GET /api/v1/jobs/:id
router.get('/:id', optionalAuth, getJobById);

// POST /api/v1/jobs — recruiter or company admin
router.post('/', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, createJob);

// PUT /api/v1/jobs/:id
router.put('/:id', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, updateJob);

// PATCH /api/v1/jobs/:id (partial update, same handler)
router.patch('/:id', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, updateJob);

// DELETE /api/v1/jobs/:id
router.delete('/:id', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, deleteJob);

export default router;
