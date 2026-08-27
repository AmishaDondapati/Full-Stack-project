import { Router } from 'express';
import { aiChat, getResumeAnalysis } from '../controllers/ai.controller';
import { authenticate, authorize } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimiter';
import { Role } from '../types';

const router = Router();

// AI chat assistant — recruiter / company admin only
router.post('/chat', aiLimiter, authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN, Role.PLATFORM_ADMIN), aiChat);

// Get analysis for a specific application
router.get('/analysis/:applicationId', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), getResumeAnalysis);

export default router;
