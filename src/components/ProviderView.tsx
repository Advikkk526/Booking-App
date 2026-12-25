import React, { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { Booking, Listing, ListingCategory } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  bookingStatusLabel,
  formatCurrency,
  formatDateShort,
  formatExactCurrency,
  paymentStatusLabel,
} from '../lib/format.ts';

interface ProviderViewProps {
  listings: Listing[];
  bookings: Booking[];
  onListingCreated: (listing: Listing) => void;
  onBookingUpdated: (booking: Booking, notice?: string) => void;
  onSwitchToProvider: () => Promise<void>;
}

const CATEGORIES: ListingCategory[] = ['Studio', 'Wellness', 'Culinary', 'Design', 'Fitness', 'Audio'];

export const ProviderView: React.FC<ProviderViewProps> = ({
  listings,
  bookings,
  onListingCreated,
  onBookingUpdated,
  onSwitchToProvider,
}) => {
  const { api, user, openAuthModal } = useAuth();
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<ListingCategory>('Studio');
  const [location, setLocation] = useState('San Francisco, CA');
  const [priceUsd, setPriceUsd] = useState('160');
  const [durationMinutes, setDurationMinutes] = useState('90');
  const [capacity, setCapacity] = useState('4');
  const [description, setDescription] = useState('');
  const [highlightsText, setHighlightsText] = useState('Natural Light, Wi-Fi, Refreshments');
  const [slotsText, setSlotsText] = useState('09:00, 11:30, 14:00, 16:30');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Provider workspace</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          Sign in with a provider account (or try Elena Roberts from the demo buttons) to publish listings and manage bookings.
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

  if (user.role !== 'provider') {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Switch to Provider role</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          You are currently signed in as a customer. Switch your account role to provider to unlock listing creation, payout summaries, and booking completion.
        </p>
        <button
          type="button"
          onClick={onSwitchToProvider}
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
        >
          Enable provider workspace
        </button>
      </section>
    );
  }

  const myListings = listings.filter((l) => l.providerId === user.id);
  const myBookings = bookings.filter((b) => b.providerId === user.id);
  const paidRevenueCents = myBookings
    .filter((b) => b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + b.subtotalCents, 0);
  const upcomingCount = myBookings.filter((b) => b.status === 'confirmed' || b.status === 'pending_payment').length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.listings.create({
        title,
        subtitle,
        category,
        description,
        location,
        priceCents: Math.round(Number(priceUsd) * 100),
        durationMinutes: Number(durationMinutes),
        capacity: Number(capacity),
        highlights: highlightsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        availableSlots: slotsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      onListingCreated(res.listing);
      setShowCreate(false);
      setTitle('');
      setSubtitle('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (b: Booking) => {
    try {
      const res = await api.bookings.complete(b.id);
      onBookingUpdated(res.booking, `Marked ${b.referenceCode} completed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update booking.');
    }
  };

  const handleRefund = async (b: Booking) => {
    try {
      const res = await api.payments.refund(b.id);
      onBookingUpdated(res.booking, `Refunded ${b.referenceCode} in sandbox mode.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not issue refund.');
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 sm:py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--cova-border)]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Provider hub</h1>
          <p className="mt-1 text-sm text-[var(--cova-text-secondary)]">
            Manage published services, incoming bookings, and sandbox payouts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="h-11 px-5 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium inline-flex items-center gap-2 self-start cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New listing
        </button>
      </div>

      {/* Metrics row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
          <div className="text-xs text-[var(--cova-text-muted)]">Paid gross (sandbox)</div>
          <div className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
            {formatCurrency(paidRevenueCents)}
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
          <div className="text-xs text-[var(--cova-text-muted)]">Active listings</div>
          <div className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
            {myListings.length}
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
          <div className="text-xs text-[var(--cova-text-muted)]">Open reservations</div>
          <div className="mt-1.5 font-display text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
            {upcomingCount}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
          {error}
        </div>
      )}

      {/* Incoming bookings */}
      <div>
        <h2 className="font-display text-xl font-semibold text-[var(--cova-text)] mb-4">
          Reservations for your listings
        </h2>
        {myBookings.length === 0 ? (
          <p className="text-sm text-[var(--cova-text-muted)]">No bookings received yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--cova-border)] text-xs text-[var(--cova-text-muted)]">
                  <th className="py-3.5 px-5 font-medium">Reference</th>
                  <th className="py-3.5 px-5 font-medium">Service</th>
                  <th className="py-3.5 px-5 font-medium">Customer</th>
                  <th className="py-3.5 px-5 font-medium">Schedule</th>
                  <th className="py-3.5 px-5 font-medium">Status</th>
                  <th className="py-3.5 px-5 font-medium text-right">Amount</th>
                  <th className="py-3.5 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cova-border)]">
                {myBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-4 px-5 font-mono-num text-xs text-[var(--cova-text-secondary)]">
                      {b.referenceCode}
                    </td>
                    <td className="py-4 px-5 font-medium text-[var(--cova-text)]">{b.listingTitle}</td>
                    <td className="py-4 px-5 text-[var(--cova-text-secondary)]">{b.customerName}</td>
                    <td className="py-4 px-5 text-[var(--cova-text-secondary)] whitespace-nowrap">
                      {formatDateShort(b.date)} · {b.timeSlot}
                    </td>
                    <td className="py-4 px-5 text-xs text-[var(--cova-text-secondary)] whitespace-nowrap">
                      {bookingStatusLabel(b.status)} · {paymentStatusLabel(b.paymentStatus)}
                    </td>
                    <td className="py-4 px-5 text-right font-mono-num text-[var(--cova-text)]">
                      {formatExactCurrency(b.subtotalCents)}
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      {b.status === 'confirmed' && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleComplete(b)}
                            className="h-8 px-3 rounded-lg bg-[var(--cova-accent-soft)] text-[var(--cova-accent-hover)] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Complete
                          </button>
                          {b.paymentStatus === 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleRefund(b)}
                              className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--cova-danger)] hover:bg-[var(--cova-danger-soft)] cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create listing modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-xl font-semibold text-[var(--cova-text)]">Publish new listing</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                aria-label="Close new listing dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Title</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ceramic Wheel Workshop"
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ListingCategory)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm bg-[var(--cova-surface)]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Short subtitle</label>
                <input
                  required
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Small-group stoneware throwing session"
                  className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Price (USD)</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={priceUsd}
                    onChange={(e) => setPriceUsd(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min="30"
                    step="15"
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Capacity</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Location</label>
                <input
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Description</label>
                <textarea
                  required
                  minLength={15}
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the space, equipment, and what guests should expect..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--cova-border)] text-sm resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Highlights (comma separated)</label>
                  <input
                    value={highlightsText}
                    onChange={(e) => setHighlightsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1">Time slots (HH:mm)</label>
                  <input
                    value={slotsText}
                    onChange={(e) => setSlotsText(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[var(--cova-border)] text-sm font-mono-num"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
              >
                {submitting ? 'Publishing...' : 'Publish listing'}
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
