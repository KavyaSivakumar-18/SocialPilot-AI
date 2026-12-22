import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as NotificationModel from '../models/Notification.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const notifications = await NotificationModel.listByUser(
      req.user.id,
      Number(req.query.limit) || 50
    );
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

router.get('/unread-count', async (req, res, next) => {
  try {
    const unreadCount = await NotificationModel.countUnread(req.user.id);
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    await NotificationModel.markAllRead(req.user.id);
    res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    await NotificationModel.markRead(Number(req.params.id), req.user.id);
    res.json({ message: 'Marked as read.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await NotificationModel.deleteNotification(Number(req.params.id), req.user.id);
    res.json({ message: 'Notification deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
