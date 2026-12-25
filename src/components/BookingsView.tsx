import React, { useState } from 'react';
import { Calendar, MessageSquare, Receipt, RefreshCw, X } from 'lucide-react';
import type { Booking, Listing } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  bookingStatusLabel,
  formatDateShort,
  formatExactCurrency,
  getUpcomingDates,
  paymentStatusLabel,
} from '../lib/format.ts';
import { ListingVisual } from './ListingVisual.tsx';

interface BookingsViewProps {
  bookings: Booking[];
  listings: Listing[];
  loading: boolean;
  onPayNow: (booking: Booking) => void;
  onViewReceipt: (booking: Booking) => void;
  onOpenChat: (bookingId: string) => void;
  onBookingUpdated: (booking: Booking, notice?: string) => void;
  onBrowse: () => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  bookings,
  listings,
  loading,
  onPayNow,
  onViewReceipt,
  onOpenChat,
  onBookingUpdated,
  onBrowse,
}) => {
  const { api, user, openAuthModal } = useAuth();
  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Your bookings</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          Sign in to view upcoming reservations, reschedule slots, pay invoices, or message providers.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
        >
          Sign in
        </button>
      </section>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const filtered = bookings.filter((b) => {
    if (tab === 'cancelled') return b.status === 'cancelled';
    if (tab === 'past') return b.status === 'completed' || (b.status !== 'cancelled' && b.date < today);
    return b.status !== 'cancelled' && b.status !== 'completed' && b.date >= today;
  });

  const openReschedule = (b: Booking) => {
    setError(null);
    setRescheduling(b);
    setNewDate(b.date);
    setNewSlot(b.timeSlot);
  };

  const confirmReschedule = async () => {
    if (!rescheduling) return;
    setError(null);
    setBusyId(rescheduling.id);
    try {
      const res = await api.bookings.reschedule(rescheduling.id, { date: newDate, timeSlot: newSlot });
      onBookingUpdated(res.booking, `Rescheduled ${res.booking.referenceCode} to ${newDate} at ${newSlot}.`);
      setRescheduling(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reschedule booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (b: Booking) => {
    setError(null);
    setBusyId(b.id);
    try {
      const res = await api.bookings.cancel(b.id);
      onBookingUpdated(
        res.booking,
        res.refunded
          ? `Cancelled ${b.referenceCode} and issued sandbox refund.`
          : `Cancelled ${b.referenceCode}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenDispute = async (b: Booking) => {
    setError(null);
    setBusyId(b.id);
    try {
      const res = await api.disputes.open(
        b.id,
        'Flagged by customer for admin review regarding session timing or service quality.'
      );
      onBookingUpdated(res.booking, `Dispute opened for ${b.referenceCode}. Review it inside Admin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open dispute.');
    } finally {
      setBusyId(null);
    }
  };

  const upcomingDates = getUpcomingDates(14);
  const rescheduleListing = rescheduling ? listings.find((l) => l.id === rescheduling.listingId) : null;

  return (
    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--cova-border)]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Bookings</h1>
          <p className="mt-1 text-sm text-[var(--cova-text-secondary)]">
            Manage reservations, payment status, receipts, and slot changes.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)] self-start">
          {(['upcoming', 'past', 'cancelled'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-colors cursor-pointer ${
                tab === t
                  ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                  : 'text-[var(--cova-text-secondary)] hover:text-[var(--cova-text)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-5 rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-sm text-[var(--cova-text-muted)]">Loading bookings...</div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-sm text-[var(--cova-text-secondary)]">No {tab} bookings yet.</p>
          {tab === 'upcoming' && (
            <button
              type="button"
              onClick={onBrowse}
              className="mt-4 h-10 px-5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] cursor-pointer"
            >
              Browse listings
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-[var(--cova-border)] mt-2">
          {filtered.map((b) => {
            const isBusy = busyId === b.id;
            const counterpart = user.id === b.customerId ? b.providerName : b.customerName;
            return (
              <article key={b.id} className="py-6 flex flex-col md:flex-row gap-5 md:items-center">
                <div className="w-full md:w-44 aspect-[4/3] rounded-xl overflow-hidden bg-[var(--cova-surface-muted)] shrink-0">
                  <ListingVisual
                    src={b.listingImageUrl}
                    alt={b.listingTitle}
                    category={b.listingCategory}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--cova-text-muted)]">
                    <span className="font-mono-num text-[var(--cova-text-secondary)]">{b.referenceCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{bookingStatusLabel(b.status)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        b.paymentStatus === 'paid'
                          ? 'text-[var(--cova-success)] font-medium'
                          : b.paymentStatus === 'pending'
                          ? 'text-[var(--cova-warning)] font-medium'
                          : b.paymentStatus === 'refunded'
                          ? 'text-[var(--cova-text-secondary)]'
                          : 'text-[var(--cova-danger)] font-medium'
                      }
                    >
                      {paymentStatusLabel(b.paymentStatus)}
                    </span>
                    {b.disputeStatus === 'open' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--cova-warning)] font-medium">Dispute open</span>
                      </>
                    )}
                  </div>

                  <h3 className="mt-1 font-display text-lg font-semibold text-[var(--cova-text)]">
                    {b.listingTitle}
                  </h3>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--cova-text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[var(--cova-text-muted)]" />
                      {formatDateShort(b.date)} at {b.timeSlot}
                    </span>
                    <span aria-hidden="true" className="text-[var(--cova-text-muted)]">·</span>
                    <span>{b.guests} {b.guests === 1 ? 'guest' : 'guests'}</span>
                    <span aria-hidden="true" className="text-[var(--cova-text-muted)]">·</span>
                    <span>with {counterpart}</span>
                  </div>

                  <div className="mt-2 font-mono-num text-sm font-medium text-[var(--cova-text)]">
                    {formatExactCurrency(b.totalCents)}
                    {b.last4 && (
                      <span className="ml-2 text-xs font-normal text-[var(--cova-text-muted)]">
                        {b.paymentProvider === 'stripe_sandbox' ? 'Stripe' : 'Razorpay'} •••• {b.last4}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap md:flex-col items-stretch gap-2 shrink-0 md:min-w-[156px]">
                  {b.status === 'pending_payment' && user.id === b.customerId && (
                    <button
                      type="button"
                      onClick={() => onPayNow(b)}
                      className="h-10 px-4 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      Pay now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenChat(b.id)}
                    className="h-10 px-4 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Message
                  </button>
                  {b.invoiceId && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(b)}
                      className="h-10 px-4 rounded-xl border border-[var(--cova-border)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Receipt
                    </button>
                  )}
                  {b.paymentStatus === 'paid' && b.disputeStatus !== 'open' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenDispute(b)}
                      className="h-9 px-3 rounded-lg text-xs font-medium text-[var(--cova-warning)] hover:bg-[var(--cova-warning-soft)] whitespace-nowrap cursor-pointer"
                    >
                      Open dispute
                    </button>
                  )}
                  {b.status !== 'cancelled' && b.status !== 'completed' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openReschedule(b)}
                        className="flex-1 h-9 px-3 rounded-lg text-xs font-medium text-[var(--cova-text-secondary)] hover:bg-[var(--cova-surface-muted)] inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Reschedule
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(b)}
                        className="h-9 px-3 rounded-lg text-xs font-medium text-[var(--cova-danger)] hover:bg-[var(--cova-danger-soft)] whitespace-nowrap cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Reschedule modal */}
      {rescheduling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-semibold text-[var(--cova-text)]">
                Reschedule {rescheduling.referenceCode}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduling(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                aria-label="Close reschedule dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  New date
                </label>
                <select
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)]"
                >
                  {upcomingDates.map((d) => (
                    <option key={d.iso} value={d.iso}>
                      {d.weekday}, {d.month} {d.day} ({d.iso})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  New time slot
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(rescheduleListing?.availableSlots || ['09:00', '11:30', '14:00', '16:30']).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setNewSlot(s)}
                      className={`h-10 rounded-xl border text-xs font-mono-num cursor-pointer ${
                        newSlot === s
                          ? 'border-[var(--cova-accent)] bg-[var(--cova-accent-soft)] text-[var(--cova-accent-hover)]'
                          : 'border-[var(--cova-border)] text-[var(--cova-text)]'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                disabled={busyId === rescheduling.id}
                onClick={confirmReschedule}
                className="w-full h-11 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
              >
                Save new slot
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
