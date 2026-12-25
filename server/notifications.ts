import crypto from 'node:crypto';
import type { NotificationItem, NotificationType } from '../packages/shared/types.ts';
import { loadStore, saveStore } from './db.ts';
import { emitToUser } from './realtime.ts';

interface DispatchInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  bookingId?: string;
}

/**
 * Persists an in-app notification, pushes it immediately over SSE,
 * and triggers Email (Resend) & Push (Expo) hooks when configured.
 */
export function dispatchNotification(input: DispatchInput): NotificationItem {
  const store = loadStore();
  const recipient = store.users.find((u) => u.id === input.userId);
  const emailQueued = Boolean(recipient?.emailNotifications);
  const pushQueued = Boolean(recipient?.pushNotifications);

  const notification: NotificationItem = {
    id: `ntf_${crypto.randomBytes(6).toString('hex')}`,
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    bookingId: input.bookingId,
    read: false,
    channels: {
      inApp: true,
      emailQueued,
      pushQueued,
    },
    createdAt: new Date().toISOString(),
  };

  store.notifications.unshift(notification);
  saveStore(store);

  // Live in-app update
  emitToUser(input.userId, 'notification', notification);

  // Pluggable outbound hooks (replace log branch with live SDK calls when env keys are set)
  if (emailQueued && recipient) {
    if (process.env.RESEND_API_KEY) {
      // Production hook placeholder: POST https://api.resend.com/emails
      console.info(`[email-hook] queued -> ${recipient.email}: ${input.title}`);
    } else {
      console.info(`[email-hook:sandbox] to=${recipient.email} subject="${input.title}"`);
    }
  }

  if (pushQueued && recipient) {
    if (process.env.EXPO_PUSH_ACCESS_TOKEN && recipient.pushToken) {
      // Production hook placeholder: POST https://exp.host/--/api/v2/push/send
      console.info(`[push-hook] queued -> expo:${recipient.pushToken.slice(0, 12)}...`);
    } else {
      console.info(`[push-hook:sandbox] user=${recipient.id} title="${input.title}"`);
    }
  }

  return notification;
}
