import { Router } from 'express';
import { uploadResume, deleteResume, resumeUpload, serveResumeFile } from '../controllers/resumes.controller';
import { authenticate, authorize } from '../middleware/auth';
import { uploadLimiter } from '../middleware/rateLimiter';
import { Role } from '../types';

const router = Router();

// Upload resume (candidate only)
router.post('/',    uploadLimiter, authenticate, authorize(Role.CANDIDATE), resumeUpload.single('resume'), uploadResume);

// Delete resume (candidate only)
router.delete('/',  authenticate, authorize(Role.CANDIDATE), deleteResume);

// ── AUTHENTICATED file serving ────────────────────────────────────────────────
// This replaces the old public express.static('/uploads') mount.
// Access is checked per-request: ownership or tenant application.
router.get('/file/:filename', authenticate, serveResumeFile);

export default router;
