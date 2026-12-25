import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { Booking, ChatMessage } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { formatDateShort, formatRelativeTime } from '../lib/format.ts';

interface MessagesViewProps {
  bookings: Booking[];
  selectedBookingId: string | null;
  onSelectBooking: (id: string) => void;
  incomingMessage: ChatMessage | null;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  bookings,
  selectedBookingId,
  onSelectBooking,
  incomingMessage,
}) => {
  const { api, user, openAuthModal } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeBooking = bookings.find((b) => b.id === selectedBookingId) || bookings[0] || null;

  useEffect(() => {
    if (!user || !activeBooking) {
      setMessages([]);
      return;
    }
    setLoading(true);
    setError(null);
    api.messages
      .list(activeBooking.id)
      .then((res) => setMessages(res.messages))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load conversation.'))
      .finally(() => setLoading(false));
  }, [activeBooking?.id, user?.id]);

  // Live SSE message append
  useEffect(() => {
    if (!incomingMessage || !activeBooking) return;
    if (incomingMessage.bookingId !== activeBooking.id) return;
    setMessages((prev) => (prev.some((m) => m.id === incomingMessage.id) ? prev : [...prev, incomingMessage]));
  }, [incomingMessage, activeBooking?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Messages</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          Sign in to chat directly with hosts or customers inside each booking thread.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--cova-accent)] text-white text-sm font-medium cursor-pointer"
        >
          Sign in
        </button>
      </section>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBooking || !draft.trim()) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.messages.send(activeBooking.id, draft.trim());
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 sm:py-10">
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Messages</h1>
        <p className="mt-1 text-sm text-[var(--cova-text-secondary)]">
          Live booking-scoped conversations with instant notification updates.
        </p>
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)] p-12 text-center text-sm text-[var(--cova-text-muted)]">
          Reserve a listing to open a direct conversation with your provider.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)] overflow-hidden min-h-[540px]">
          {/* Thread list */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--cova-border)] divide-y divide-[var(--cova-border)] max-h-[240px] lg:max-h-[600px] overflow-y-auto">
            {bookings.map((b) => {
              const active = activeBooking?.id === b.id;
              const counterpart = user.id === b.customerId ? b.providerName : b.customerName;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onSelectBooking(b.id)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    active ? 'bg-[var(--cova-accent-soft)]/70' : 'hover:bg-[var(--cova-surface-muted)]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--cova-text)] truncate">{counterpart}</span>
                    <span className="text-xs font-mono-num text-[var(--cova-text-muted)] shrink-0">
                      {b.referenceCode}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--cova-text-secondary)] truncate">
                    {b.listingTitle}
                  </div>
                  <div className="mt-1 text-xs text-[var(--cova-text-muted)]">
                    {formatDateShort(b.date)} · {b.timeSlot}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Conversation */}
          <div className="lg:col-span-8 flex flex-col h-[460px] lg:h-[600px]">
            {activeBooking && (
              <div className="px-6 py-4 border-b border-[var(--cova-border)] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--cova-text)] truncate">
                    {activeBooking.listingTitle}
                  </div>
                  <div className="text-xs text-[var(--cova-text-muted)]">
                    {activeBooking.referenceCode} · {formatDateShort(activeBooking.date)} at {activeBooking.timeSlot}
                  </div>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {loading ? (
                <div className="text-center text-sm text-[var(--cova-text-muted)] py-10">
                  Loading conversation...
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center text-sm text-[var(--cova-text-muted)] py-10">
                  No messages yet. Send a quick note about arrival or setup.
                </div>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                      <div className="text-[11px] text-[var(--cova-text-muted)] mb-1">
                        {mine ? 'You' : m.senderName} · {formatRelativeTime(m.createdAt)}
                      </div>
                      <div
                        className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-[var(--cova-accent)] text-white'
                            : 'bg-[var(--cova-surface-muted)] text-[var(--cova-text)]'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {error && (
              <div className="px-6 py-2 text-xs text-[var(--cova-danger)] bg-[var(--cova-danger-soft)]">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-[var(--cova-border)] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 h-11 px-4 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-bg)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:bg-[var(--cova-surface)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="h-11 px-4 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 shrink-0 cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
