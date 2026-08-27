import { Router } from 'express';
import authRoutes         from './auth.routes';
import jobRoutes          from './jobs.routes';
import applicationRoutes  from './applications.routes';
import notificationRoutes from './notifications.routes';
import userRoutes         from './users.routes';
import candidateRoutes    from './candidates.routes';
import interviewRoutes    from './interviews.routes';
import tenantRoutes       from './tenants.routes';
import aiRoutes           from './ai.routes';
import resumeRoutes       from './resumes.routes';

const apiRouter = Router();

apiRouter.use('/auth',          authRoutes);
apiRouter.use('/jobs',          jobRoutes);
apiRouter.use('/applications',  applicationRoutes);
apiRouter.use('/notifications', notificationRoutes);
apiRouter.use('/users',         userRoutes);
apiRouter.use('/candidates',    candidateRoutes);
apiRouter.use('/interviews',    interviewRoutes);
apiRouter.use('/tenants',       tenantRoutes);
apiRouter.use('/ai',            aiRoutes);
apiRouter.use('/resumes',       resumeRoutes);

export default apiRouter;
