import { Response } from 'express';
import { prisma } from '../config/prisma';
import { AuthRequest } from '../types';
import { sendSuccess } from '../utils/apiResponse';

export async function getNotifications(req: AuthRequest, res: Response): Promise<void> {
  const { page = 1, limit = 20, unreadOnly } = req.query;
  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(50, Math.max(1, Number(limit)));
  const skip = (pageNum - 1) * limitNum;

  const where: Record<string, unknown> = { userId: req.user!.id };
  if (unreadOnly === 'true') where.isRead = false;

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({ where, skip, take: limitNum, orderBy: { createdAt: 'desc' } }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user!.id, isRead: false } }),
  ]);

  sendSuccess(res, { notifications, unreadCount }, 'Notifications retrieved', 200, {
    total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum),
  });
}

export async function markNotificationRead(req: AuthRequest, res: Response): Promise<void> {
  const id = req.params.id as string;
  const notification = await prisma.notification.updateMany({
    where: { id, userId: req.user!.id },
    data: { isRead: true },
  });
  sendSuccess(res, notification, 'Notification marked as read');
}

export async function markAllRead(req: AuthRequest, res: Response): Promise<void> {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, isRead: false },
    data: { isRead: true },
  });
  sendSuccess(res, null, 'All notifications marked as read');
}

