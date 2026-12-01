import { Response, NextFunction } from 'express';
import { Notification } from '../models/Notification';
import { AuthenticatedRequest } from '../middleware/auth';
import { sendOk } from '../utils/apiResponse';

export async function listNotifications(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    const query: Record<string, any> = {};
    if (type && type !== 'all') query.type = type;

    const [items, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(100).lean(),
      Notification.countDocuments({ isRead: false }),
    ]);

    sendOk(res, { items, unreadCount });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const updated = await Notification.findByIdAndUpdate(
      req.params.id,
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    sendOk(res, updated, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    await Notification.updateMany({ isRead: false }, { isRead: true, readAt: new Date() });
    sendOk(res, null, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
}
