import React, { useCallback, useEffect, useState } from 'react';
import type { AdminMetrics, Booking, Listing, UserProfile, UserRole } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  bookingStatusLabel,
  formatCurrency,
  formatDateShort,
  formatExactCurrency,
  paymentStatusLabel,
} from '../lib/format.ts';

interface AdminViewProps {
  onToast: (msg: string) => void;
}

type AdminTab = 'overview' | 'users' | 'listings' | 'bookings' | 'disputes';

export const AdminView: React.FC<AdminViewProps> = ({ onToast }) => {
  const { api, user, openAuthModal } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const [mRes, uRes, lRes, bRes] = await Promise.all([
        api.admin.getMetrics(),
        api.admin.listUsers(),
        api.admin.listListings(),
        api.admin.listBookings(),
      ]);
      setMetrics(mRes.metrics);
      setUsers(uRes.users);
      setListings(lRes.listings);
      setBookings(bRes.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [api, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!user || user.role !== 'admin') {
    return (
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Admin console</h1>
        <p className="mt-2 text-sm text-[var(--cova-text-secondary)] max-w-md mx-auto">
          Sign in with an administrator account to manage users, listings, bookings, payment statuses, and open disputes.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-6 h-11 px-6 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium cursor-pointer"
        >
          Sign in as admin
        </button>
      </section>
    );
  }

  const handleRoleChange = async (targetUser: UserProfile, nextRole: UserRole) => {
    try {
      const res = await api.admin.updateUserRole(targetUser.id, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.user : u)));
      onToast(`Updated ${targetUser.name} to ${nextRole}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role.');
    }
  };

  const handleToggleListing = async (item: Listing) => {
    try {
      const res = await api.admin.toggleListing(item.id, !item.isActive);
      setListings((prev) => prev.map((l) => (l.id === item.id ? res.listing : l)));
      onToast(`${item.title} ${res.listing.isActive ? 'activated' : 'paused'}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update listing.');
    }
  };

  const handleResolve = async (b: Booking, action: 'resolve_keep' | 'resolve_refund') => {
    try {
      const note = resolutionNotes[b.id]?.trim();
      await api.admin.resolveDispute(b.id, action, note);
      onToast(
        action === 'resolve_refund'
          ? `Refunded and closed dispute for ${b.referenceCode}.`
          : `Closed dispute for ${b.referenceCode}.`
      );
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve dispute.');
    }
  };

  const openDisputes = bookings.filter((b) => b.disputeStatus === 'open');

  return (
    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--cova-border)]">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[var(--cova-text)]">Admin console</h1>
          <p className="mt-1 text-sm text-[var(--cova-text-secondary)]">
            Oversee accounts, listings, bookings, payment statuses, and dispute resolutions.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)] overflow-x-auto self-start max-w-full">
          {(['overview', 'users', 'listings', 'bookings', 'disputes'] as AdminTab[]).map((t) => (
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
              {t === 'disputes' ? `Disputes (${openDisputes.length})` : t}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
          {error}
        </div>
      )}

      {loading && !metrics ? (
        <div className="py-12 text-center text-sm text-[var(--cova-text-muted)]">Loading platform metrics...</div>
      ) : null}

      {/* Metrics grid */}
      {metrics && (tab === 'overview' || tab === 'disputes') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
            <div className="text-xs text-[var(--cova-text-muted)]">Gross volume (paid)</div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
              {formatCurrency(metrics.grossVolumeCents)}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
            <div className="text-xs text-[var(--cova-text-muted)]">Total users</div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
              {metrics.totalUsers}
            </div>
            <div className="mt-1 text-xs text-[var(--cova-text-muted)]">
              {metrics.customers} customers · {metrics.providers} providers
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
            <div className="text-xs text-[var(--cova-text-muted)]">Active listings</div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
              {metrics.activeListings}
            </div>
          </div>
          <div className="rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] p-5">
            <div className="text-xs text-[var(--cova-text-muted)]">Open disputes</div>
            <div className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--cova-text)]">
              {metrics.openDisputes}
            </div>
            <div className="mt-1 text-xs text-[var(--cova-text-muted)]">
              {metrics.refundedCount} refunded total
            </div>
          </div>
        </div>
      )}

      {/* Overview quick disputes queue */}
      {(tab === 'overview' || tab === 'disputes') && (
        <div className="space-y-4">
          <h2 className="font-display text-xl font-semibold text-[var(--cova-text)]">
            Disputes &amp; refund review
          </h2>
          {openDisputes.length === 0 ? (
            <div className="rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)] p-8 text-sm text-[var(--cova-text-muted)]">
              No open disputes right now.
            </div>
          ) : (
            <div className="space-y-3">
              {openDisputes.map((b) => (
                <article
                  key={b.id}
                  className="rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)] p-5 flex flex-col lg:flex-row lg:items-center gap-5"
                >
                  <div className="flex-1 space-y-1">
                    <div className="text-xs text-[var(--cova-text-muted)]">
                      <span className="font-mono-num text-[var(--cova-text-secondary)]">{b.referenceCode}</span>
                      {' · '}
                      <span>{b.customerName} vs {b.providerName}</span>
                      {' · '}
                      <span>{paymentStatusLabel(b.paymentStatus)}</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[var(--cova-text)]">
                      {b.listingTitle}
                    </h3>
                    <p className="text-sm text-[var(--cova-text-secondary)]">
                      {b.disputeReason || 'No reason provided.'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:w-[440px]">
                    <input
                      type="text"
                      value={resolutionNotes[b.id] || ''}
                      onChange={(e) =>
                        setResolutionNotes((prev) => ({ ...prev, [b.id]: e.target.value }))
                      }
                      placeholder="Optional resolution note..."
                      className="flex-1 h-10 px-3 rounded-xl border border-[var(--cova-border)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolve(b, 'resolve_keep')}
                      className="h-10 px-3.5 rounded-xl border border-[var(--cova-border)] text-xs font-medium text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)] whitespace-nowrap cursor-pointer"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolve(b, 'resolve_refund')}
                      className="h-10 px-3.5 rounded-xl bg-[var(--cova-danger)] hover:opacity-90 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      Refund {formatExactCurrency(b.totalCents)}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users table */}
      {tab === 'users' && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--cova-border)] text-xs text-[var(--cova-text-muted)]">
                <th className="py-3.5 px-5 font-medium">Name</th>
                <th className="py-3.5 px-5 font-medium">Email</th>
                <th className="py-3.5 px-5 font-medium">Location</th>
                <th className="py-3.5 px-5 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cova-border)]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-4 px-5 font-medium text-[var(--cova-text)]">{u.name}</td>
                  <td className="py-4 px-5 text-[var(--cova-text-secondary)]">{u.email}</td>
                  <td className="py-4 px-5 text-[var(--cova-text-secondary)]">{u.location || '—'}</td>
                  <td className="py-4 px-5">
                    <select
                      aria-label={`Role for ${u.name}`}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                      className="h-9 px-2.5 rounded-lg border border-[var(--cova-border)] bg-[var(--cova-surface)] text-xs font-medium text-[var(--cova-text)]"
                    >
                      <option value="customer">Customer</option>
                      <option value="provider">Provider</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Listings table */}
      {tab === 'listings' && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--cova-border)] text-xs text-[var(--cova-text-muted)]">
                <th className="py-3.5 px-5 font-medium">Listing</th>
                <th className="py-3.5 px-5 font-medium">Category</th>
                <th className="py-3.5 px-5 font-medium">Provider</th>
                <th className="py-3.5 px-5 font-medium text-right">Rate</th>
                <th className="py-3.5 px-5 font-medium text-right">Visibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cova-border)]">
              {listings.map((item) => (
                <tr key={item.id}>
                  <td className="py-4 px-5 font-medium text-[var(--cova-text)]">{item.title}</td>
                  <td className="py-4 px-5 text-[var(--cova-text-secondary)]">{item.category}</td>
                  <td className="py-4 px-5 text-[var(--cova-text-secondary)]">{item.providerName}</td>
                  <td className="py-4 px-5 text-right font-mono-num text-[var(--cova-text)]">
                    {formatCurrency(item.priceCents)}
                  </td>
                  <td className="py-4 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleListing(item)}
                      className="h-8 px-3 rounded-lg border border-[var(--cova-border)] text-xs font-medium text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                    >
                      {item.isActive ? 'Pause' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bookings table */}
      {tab === 'bookings' && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--cova-border)] bg-[var(--cova-surface)]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--cova-border)] text-xs text-[var(--cova-text-muted)]">
                <th className="py-3.5 px-5 font-medium">Ref</th>
                <th className="py-3.5 px-5 font-medium">Listing</th>
                <th className="py-3.5 px-5 font-medium">Customer</th>
                <th className="py-3.5 px-5 font-medium">Date</th>
                <th className="py-3.5 px-5 font-medium">Status</th>
                <th className="py-3.5 px-5 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cova-border)]">
              {bookings.map((b) => (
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
                    {formatExactCurrency(b.totalCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
