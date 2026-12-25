import React from 'react';
import { CheckCheck, X } from 'lucide-react';
import type { NotificationItem } from '../../packages/shared/types.ts';
import { formatRelativeTime } from '../lib/format.ts';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectBooking: (bookingId: string) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onSelectBooking,
}) => {
  if (!open) return null;

  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Notifications">
      <div className="w-full max-w-sm bg-[var(--cova-surface)] h-full border-l border-[var(--cova-border)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--cova-border)]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--cova-text)]">Notifications</h2>
            <p className="text-xs text-[var(--cova-text-muted)] tabular-nums">
              {unread === 0 ? 'All caught up' : `${unread} unread`}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unread > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="h-9 px-2.5 rounded-lg text-xs font-medium text-[var(--cova-accent)] hover:bg-[var(--cova-accent-soft)] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Read all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--cova-border)]">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--cova-text-muted)]">
              Updates for bookings, receipts, and messages appear here.
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!item.read) onMarkRead(item.id);
                  if (item.bookingId) {
                    onSelectBooking(item.bookingId);
                    onClose();
                  }
                }}
                className={`w-full text-left px-5 py-4 transition-colors hover:bg-[var(--cova-surface-muted)] cursor-pointer ${
                  item.read ? 'bg-[var(--cova-surface)]' : 'bg-[var(--cova-accent-soft)]/50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-[var(--cova-text)]">{item.title}</span>
                  <span className="text-xs text-[var(--cova-text-muted)] shrink-0 tabular-nums">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--cova-text-secondary)]">
                  {item.body}
                </p>
                <div className="mt-2 text-[11px] text-[var(--cova-text-muted)]">
                  In-app
                  {item.channels.emailQueued ? ' · Email hook' : ''}
                  {item.channels.pushQueued ? ' · Push hook' : ''}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
