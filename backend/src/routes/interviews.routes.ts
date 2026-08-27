import { Router } from 'express';
import {
  scheduleInterview, getInterviews, getInterviewById,
  updateInterviewStatus, submitFeedback,
} from '../controllers/interviews.controller';
import { authenticate, authorize, requireTenant } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

router.post('/',         authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, scheduleInterview);
router.get('/',          authenticate, getInterviews);
router.get('/:id',       authenticate, getInterviewById);
router.patch('/:id',     authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), requireTenant, updateInterviewStatus);
router.post('/:id/feedback', authenticate, authorize(Role.INTERVIEWER, Role.COMPANY_ADMIN), submitFeedback);

export default router;
