import { Router } from 'express';
import { healthRouter } from './health.js';
import { authRouter, meRouter } from './auth.js';
import { profileRouter } from './profile.js';
import { creditsRouter } from './credits.js';
import { activityRouter } from './activity.js';
import { resumesRouter } from './resumes.js';
import { careerRouter } from './career.js';
import { jdRouter } from './jd.js';
import { resumeBuilderRouter } from './resumeBuilder.js';
import { dashboardRouter } from './dashboard.js';
import { notificationsRouter } from './notifications.js';
import { onboardingRouter } from './onboarding.js';
import { chatRouter } from './chat.js';
import { interviewRouter } from './interview.js';
import { jobsRouter } from './jobs.js';
import { adminRouter } from './admin.js';
import { clientErrorsRouter } from './clientErrors.js';
import { cronRouter } from './cron.js';

/**
 * Root API router mounted at /api/v1.
 * Each module adds its own router here as it is built.
 */
export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use('/cron', cronRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/me', meRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/credits', creditsRouter);
apiRouter.use('/activity', activityRouter);
apiRouter.use('/resumes', resumesRouter);
apiRouter.use('/career', careerRouter);
apiRouter.use('/jd-matches', jdRouter);
apiRouter.use('/resume-builder', resumeBuilderRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/onboarding', onboardingRouter);
apiRouter.use('/chat', chatRouter);
apiRouter.use('/interview', interviewRouter);
apiRouter.use('/jobs', jobsRouter);
apiRouter.use('/client-errors', clientErrorsRouter);
apiRouter.use('/admin', adminRouter);
