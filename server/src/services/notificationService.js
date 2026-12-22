import * as NotificationModel from '../models/Notification.js';

export async function createNotification({
  userId,
  title,
  message,
  type = 'info',
  category = 'system',
  metadata = {},
}) {
  try {
    return await NotificationModel.createNotification({
      userId,
      title,
      message,
      type,
      category,
      metadata,
    });
  } catch (err) {
    console.error('[NotificationService] Failed to save notification:', err.message);
    return null;
  }
}
