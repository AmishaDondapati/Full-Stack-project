import { Router } from 'express';
import {
  getMyCandidateProfile, updateCandidateProfile,
  addEducation, deleteEducation, addExperience, deleteExperience,
  getCandidateForRecruiter,
} from '../controllers/candidates.controller';
import { authenticate, authorize } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

// ── Candidate's own profile ──────────────────────────────────────────────────
router.get('/me',                    authenticate, authorize(Role.CANDIDATE), getMyCandidateProfile);
router.patch('/me',                   authenticate, authorize(Role.CANDIDATE), updateCandidateProfile);
router.post('/me/education',          authenticate, authorize(Role.CANDIDATE), addEducation);
router.delete('/me/education/:id',    authenticate, authorize(Role.CANDIDATE), deleteEducation);
router.post('/me/experience',         authenticate, authorize(Role.CANDIDATE), addExperience);
router.delete('/me/experience/:id',   authenticate, authorize(Role.CANDIDATE), deleteExperience);

// ── Recruiter viewing a candidate ────────────────────────────────────────────
router.get('/:id', authenticate, authorize(Role.RECRUITER, Role.COMPANY_ADMIN), getCandidateForRecruiter);

export default router;
