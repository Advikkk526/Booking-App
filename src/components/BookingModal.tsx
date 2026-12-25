import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Minus, Plus, Star, Users, X } from 'lucide-react';
import type { Booking, Listing, PaymentProvider } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { formatCurrency, formatDuration, getUpcomingDates } from '../lib/format.ts';
import { ListingVisual } from './ListingVisual.tsx';

interface BookingModalProps {
  listing: Listing | null;
  onClose: () => void;
  onBookingCreated: (booking: Booking) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({ listing, onClose, onBookingCreated }) => {
  const { api, user, openAuthModal } = useAuth();
  const dates = getUpcomingDates(12);
  const [selectedDate, setSelectedDate] = useState(dates[0].iso);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [guests, setGuests] = useState(1);
  const [notes, setNotes] = useState('');
  const [provider, setProvider] = useState<PaymentProvider>('stripe_sandbox');
  const [bookedSlotsByDate, setBookedSlotsByDate] = useState<Record<string, string[]>>({});
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!listing) return;
    setSelectedDate(dates[0].iso);
    setSelectedSlot(listing.availableSlots[0] || '');
    setGuests(1);
    setNotes('');
    setError(null);
    setLoadingSlots(true);

    api.listings
      .get(listing.id)
      .then((res) => {
        setBookedSlotsByDate(res.bookedSlotsByDate);
      })
      .catch(() => {
        setBookedSlotsByDate({});
      })
      .finally(() => setLoadingSlots(false));
  }, [listing?.id]);

  if (!listing) return null;

  const reservedForDate = bookedSlotsByDate[selectedDate] || [];
  const subtotalCents = listing.priceCents;
  const serviceFeeCents = Math.round(subtotalCents * 0.08);
  const totalCents = subtotalCents + serviceFeeCents;

  const handleBook = async () => {
    setError(null);
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!selectedSlot) {
      setError('Choose an available time slot to continue.');
      return;
    }
    if (reservedForDate.includes(selectedSlot)) {
      setError('That time slot is already booked. Pick another time.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.bookings.create({
        listingId: listing.id,
        date: selectedDate,
        timeSlot: selectedSlot,
        guests,
        notes,
        paymentProvider: provider,
      });
      onBookingCreated(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-4xl rounded-t-3xl sm:rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left column: Visual & details */}
          <div className="lg:col-span-6 p-5 sm:p-7 border-b lg:border-b-0 lg:border-r border-[var(--cova-border)] flex flex-col">
            <div className="flex items-start justify-between gap-4 mb-4 lg:hidden">
              <div className="text-xs text-[var(--cova-text-muted)]">
                {listing.category} · {listing.location}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] -mt-2 -mr-2 rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                aria-label="Close listing details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[var(--cova-surface-muted)] mb-5">
              <ListingVisual
                src={listing.imageUrl}
                alt={listing.title}
                category={listing.category}
              />
            </div>

            <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--cova-text-muted)] mb-2">
              <span>{listing.category}</span>
              <span aria-hidden="true">·</span>
              <span>{listing.location}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums text-[var(--cova-text-secondary)]">
                <Star className="w-3.5 h-3.5 fill-current text-[var(--cova-accent)]" />
                {listing.rating.toFixed(1)} ({listing.reviewCount})
              </span>
            </div>

            <h2 id="booking-modal-title" className="font-display text-2xl font-semibold text-[var(--cova-text)]">
              {listing.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--cova-text-secondary)]">{listing.subtitle}</p>
            <p className="mt-4 text-sm leading-relaxed text-[var(--cova-text-secondary)]">
              {listing.description}
            </p>

            <div className="mt-5 pt-5 border-t border-[var(--cova-border)]">
              <div className="text-xs font-medium text-[var(--cova-text-muted)] mb-2.5">
                Included with booking
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-[var(--cova-text)]">
                {listing.highlights.map((h) => (
                  <span key={h} className="inline-flex items-center gap-1.5">
                    <span className="w-1 h-1 rounded-full bg-[var(--cova-accent)]" aria-hidden="true" />
                    {h}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-auto pt-5 text-xs text-[var(--cova-text-muted)]">
              Hosted by <span className="text-[var(--cova-text)] font-medium">{listing.providerName}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              Up to {listing.capacity} {listing.capacity === 1 ? 'guest' : 'guests'}
              <span className="mx-2" aria-hidden="true">·</span>
              {formatDuration(listing.durationMinutes)}
            </div>
          </div>

          {/* Right column: Contiguous booking module */}
          <div className="lg:col-span-6 p-5 sm:p-7 flex flex-col">
            <div className="hidden lg:flex items-center justify-between mb-5">
              <div className="text-sm font-medium text-[var(--cova-text)]">Reserve a slot</div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] hover:text-[var(--cova-text)] transition-colors cursor-pointer"
                aria-label="Close booking dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
                {error}
              </div>
            )}

            {/* Date scroller */}
            <div className="mb-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--cova-text-secondary)] mb-2.5">
                <Calendar className="w-3.5 h-3.5" />
                Select date
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {dates.map((d) => {
                  const active = d.iso === selectedDate;
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => {
                        setSelectedDate(d.iso);
                        const taken = bookedSlotsByDate[d.iso] || [];
                        if (taken.includes(selectedSlot)) {
                          const nextOpen = listing.availableSlots.find((s) => !taken.includes(s)) || '';
                          setSelectedSlot(nextOpen);
                        }
                      }}
                      className={`shrink-0 min-w-[60px] py-2.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--cova-accent)] border-[var(--cova-accent)] text-white'
                          : 'bg-[var(--cova-surface)] border-[var(--cova-border)] text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)]'
                      }`}
                    >
                      <div className={`text-[11px] ${active ? 'text-white/80' : 'text-[var(--cova-text-muted)]'}`}>
                        {d.weekday}
                      </div>
                      <div className="text-sm font-semibold tabular-nums mt-0.5">{d.day}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time slot grid */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--cova-text-secondary)]">
                  <Clock className="w-3.5 h-3.5" />
                  Select time slot
                </span>
                {loadingSlots && <span className="text-xs text-[var(--cova-text-muted)]">Checking...</span>}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {listing.availableSlots.map((slot) => {
                  const taken = reservedForDate.includes(slot);
                  const active = selectedSlot === slot && !taken;
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={taken}
                      onClick={() => setSelectedSlot(slot)}
                      className={`h-10 rounded-xl border text-xs font-medium font-mono-num transition-colors ${
                        taken
                          ? 'border-[var(--cova-border)] bg-[var(--cova-surface-muted)] text-[var(--cova-text-muted)] line-through cursor-not-allowed'
                          : active
                          ? 'border-[var(--cova-accent)] bg-[var(--cova-accent-soft)] text-[var(--cova-accent-hover)] cursor-pointer'
                          : 'border-[var(--cova-border)] text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)] cursor-pointer'
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Guests & Checkout Provider */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--cova-text-secondary)] mb-2">
                  <Users className="w-3.5 h-3.5" />
                  Guests
                </span>
                <div className="flex items-center justify-between h-11 px-2 rounded-xl border border-[var(--cova-border)]">
                  <button
                    type="button"
                    onClick={() => setGuests((g) => Math.max(1, g - 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                    aria-label="Decrease guests"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-medium tabular-nums">{guests}</span>
                  <button
                    type="button"
                    onClick={() => setGuests((g) => Math.min(listing.capacity, g + 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                    aria-label="Increase guests"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-2">
                  Test gateway
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)] h-11">
                  <button
                    type="button"
                    onClick={() => setProvider('stripe_sandbox')}
                    className={`rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      provider === 'stripe_sandbox'
                        ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                        : 'text-[var(--cova-text-secondary)]'
                    }`}
                  >
                    Stripe
                  </button>
                  <button
                    type="button"
                    onClick={() => setProvider('razorpay_sandbox')}
                    className={`rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      provider === 'razorpay_sandbox'
                        ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                        : 'text-[var(--cova-text-secondary)]'
                    }`}
                  >
                    Razorpay
                  </button>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="mb-5">
              <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-2">
                Notes for provider (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Share setup needs, dietary preferences, or access questions..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--cova-border)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none resize-none"
              />
            </div>

            {/* Summary */}
            <div className="mt-auto pt-4 border-t border-[var(--cova-border)] space-y-2 text-sm">
              <div className="flex justify-between text-[var(--cova-text-secondary)]">
                <span>
                  {formatDuration(listing.durationMinutes)} session
                </span>
                <span className="tabular-nums">{formatCurrency(subtotalCents)}</span>
              </div>
              <div className="flex justify-between text-[var(--cova-text-secondary)]">
                <span>Booking &amp; protection fee (8%)</span>
                <span className="tabular-nums">{formatCurrency(serviceFeeCents)}</span>
              </div>
              <div className="flex justify-between font-semibold text-[var(--cova-text)] pt-2 border-t border-[var(--cova-border)]">
                <span>Total (sandbox test)</span>
                <span className="font-mono-num">{formatCurrency(totalCents)}</span>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleBook}
                className="mt-4 w-full h-12 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
              >
                {!user
                  ? 'Sign in to reserve'
                  : submitting
                  ? 'Reserving slot...'
                  : 'Continue to sandbox checkout'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
