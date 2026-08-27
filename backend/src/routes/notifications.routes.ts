import { Router } from 'express';
import { getNotifications, markNotificationRead, markAllRead } from '../controllers/notifications.controller';
import { authenticate } from '../middleware/auth';

const router = Router();

router.get('/', authenticate, getNotifications);
router.patch('/:id/read', authenticate, markNotificationRead);
router.post('/read-all', authenticate, markAllRead);

export default router;
