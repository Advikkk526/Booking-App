import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Calendar,
  Compass,
  MessageSquare,
  Search,
  Star,
  User as UserIcon,
} from 'lucide-react';
import type {
  Booking,
  ChatMessage,
  Invoice,
  Listing,
  ListingCategory,
  NotificationItem,
} from '../packages/shared/types.ts';
import { AdminView } from './components/AdminView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BookingModal } from './components/BookingModal.tsx';
import { BookingsView } from './components/BookingsView.tsx';
import { CheckoutModal } from './components/CheckoutModal.tsx';
import { InvoiceModal } from './components/InvoiceModal.tsx';
import { ListingVisual } from './components/ListingVisual.tsx';
import { MessagesView } from './components/MessagesView.tsx';
import { NotificationsDrawer } from './components/NotificationsDrawer.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ProviderView } from './components/ProviderView.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { formatCurrency, formatDuration, getInitials } from './lib/format.ts';

type AppView = 'explore' | 'bookings' | 'messages' | 'provider' | 'admin' | 'profile';

const CATEGORIES: Array<ListingCategory | 'All'> = [
  'All',
  'Studio',
  'Wellness',
  'Culinary',
  'Design',
  'Fitness',
  'Audio',
];

const HERO_IMAGE = '/src/assets/images/hero_architectural_studio_1798179938165.jpg';

const CovaShell: React.FC = () => {
  const { user, token, api, openAuthModal, setUser } = useAuth();
  const [view, setView] = useState<AppView>('explore');
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [category, setCategory] = useState<ListingCategory | 'All'>('All');
  const [search, setSearch] = useState('');

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [checkoutBooking, setCheckoutBooking] = useState<Booking | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [activeChatBookingId, setActiveChatBookingId] = useState<string | null>(null);
  const [incomingMessage, setIncomingMessage] = useState<ChatMessage | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Fetch public listings
  const fetchListings = useCallback(
    async (cat: ListingCategory | 'All', q: string) => {
      setListingsLoading(true);
      try {
        const res = await api.listings.list({ category: cat, search: q });
        setListings(res.listings);
      } catch {
        setListings([]);
      } finally {
        setListingsLoading(false);
      }
    },
    [api]
  );

  useEffect(() => {
    const id = setTimeout(() => {
      fetchListings(category, search);
    }, 120);
    return () => clearTimeout(id);
  }, [category, search, fetchListings]);

  // Fetch user bookings & notifications
  const fetchUserData = useCallback(async () => {
    if (!user) {
      setBookings([]);
      setNotifications([]);
      return;
    }
    setBookingsLoading(true);
    try {
      const [bRes, nRes] = await Promise.all([api.bookings.list(), api.notifications.list()]);
      setBookings(bRes.bookings);
      setNotifications(nRes.notifications);
    } catch {
      // ignore transient error
    } finally {
      setBookingsLoading(false);
    }
  }, [api, user]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    if (!user || !token) return;
    let source: EventSource | null = null;
    let cancelled = false;

    fetch('/api/events/ticket', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.ticket) return;
        source = new EventSource(`/api/events?ticket=${encodeURIComponent(data.ticket)}`);
        source.addEventListener('message', (e) => {
          try {
            const msg = JSON.parse((e as MessageEvent).data) as ChatMessage;
            setIncomingMessage(msg);
          } catch {
            // ignore
          }
        });
        source.addEventListener('notification', (e) => {
          try {
            const ntf = JSON.parse((e as MessageEvent).data) as NotificationItem;
            setNotifications((prev) => (prev.some((n) => n.id === ntf.id) ? prev : [ntf, ...prev]));
          } catch {
            // ignore
          }
        });
        source.addEventListener('booking_updated', (e) => {
          try {
            const updated = JSON.parse((e as MessageEvent).data) as Booking;
            setBookings((prev) => {
              const exists = prev.some((b) => b.id === updated.id);
              return exists ? prev.map((b) => (b.id === updated.id ? updated : b)) : [updated, ...prev];
            });
          } catch {
            // ignore
          }
        });
      })
      .catch(() => {
        // Fallback: manual fetch refreshes keep UI usable
      });

    return () => {
      cancelled = true;
      source?.close();
    };
  }, [user?.id, token]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleBookingCreated = (booking: Booking) => {
    setBookings((prev) => [booking, ...prev.filter((b) => b.id !== booking.id)]);
    setSelectedListing(null);
    setCheckoutBooking(booking);
    showToast(`Slot held · ${booking.referenceCode}. Complete sandbox checkout to confirm.`);
  };

  const handlePaid = (booking: Booking, invoice: Invoice) => {
    setBookings((prev) => prev.map((b) => (b.id === booking.id ? booking : b)));
    setCheckoutBooking(null);
    setActiveInvoice(invoice);
    showToast(`Payment confirmed · Receipt ${invoice.invoiceNumber} ready.`);
  };

  const handleBookingUpdated = (updated: Booking, notice?: string) => {
    setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    if (notice) showToast(notice);
  };

  const handleViewReceipt = async (booking: Booking) => {
    try {
      const res = await api.payments.getInvoice(booking.id);
      setActiveInvoice(res.invoice);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Receipt is unavailable.');
    }
  };

  const handleOpenChat = (bookingId: string) => {
    setActiveChatBookingId(bookingId);
    setView('messages');
  };

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    try {
      await api.notifications.markRead(id);
    } catch {
      // optimistic UI
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await api.notifications.markAllRead();
    } catch {
      // optimistic UI
    }
  };

  const handleSwitchToProvider = async () => {
    try {
      const res = await api.profile.update({ role: 'provider' });
      setUser(res.user);
      showToast('Provider workspace enabled.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not switch role.');
    }
  };

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'explore', label: 'Explore' },
    { id: 'bookings', label: 'Bookings' },
    { id: 'messages', label: 'Messages' },
    { id: 'provider', label: 'Provider' },
    { id: 'admin', label: 'Admin' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--cova-bg)] pb-20 md:pb-0">
      {/* Top Navigation Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 h-16 bg-[var(--cova-surface)]/92 backdrop-blur-md border-b border-[var(--cova-border)] no-print">
        <div className="max-w-[1200px] h-full mx-auto px-5 sm:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setView('explore')}
            className="font-display text-xl font-bold tracking-tight text-[var(--cova-text)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cova
          </button>

          {/* Zone 2: Clean single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  view === item.id
                    ? 'text-[var(--cova-text)] underline underline-offset-8 decoration-2 decoration-[var(--cova-accent)]'
                    : 'text-[var(--cova-text-secondary)] hover:text-[var(--cova-text)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setNotifOpen(true)}
                  className="relative min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[var(--cova-text-secondary)] hover:bg-[var(--cova-surface-muted)] hover:text-[var(--cova-text)] cursor-pointer"
                  aria-label="Open notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--cova-accent)] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setView('profile')}
                  className="h-10 px-3.5 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-lg bg-[var(--cova-accent)] text-white text-[10px] font-semibold flex items-center justify-center">
                    {getInitials(user.name)}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="h-10 px-5 rounded-xl bg-[var(--cova-text)] hover:bg-[#232730] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view === 'explore' && (
          <>
            {/* Hero Split Section */}
            <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center">
                  <h1 className="font-display text-[clamp(2.15rem,4vw,3.45rem)] font-semibold tracking-tight leading-[1.08] text-[var(--cova-text)] text-balance max-w-xl">
                    Book studios and specialists with clarity.
                  </h1>
                  <p className="mt-4 text-base text-[var(--cova-text-secondary)] leading-relaxed max-w-md">
                    Curated spaces, wellness rooms, private chefs, and consultants. Reserve live time slots, settle in sandbox mode, and message hosts directly.
                  </p>

                  {/* Search bar */}
                  <div className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-lg">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[var(--cova-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search studios, chefs, locations..."
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        document.getElementById('listings-grid')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="h-12 px-6 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] text-white text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      Explore spaces
                    </button>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--cova-text-muted)]">
                    <span>Shared web &amp; mobile API</span>
                    <span aria-hidden="true">·</span>
                    <span>Instant slot locking</span>
                    <span aria-hidden="true">·</span>
                    <span>Sandbox receipts</span>
                    <PWAInstallButton />
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[360px] rounded-2xl overflow-hidden bg-[var(--cova-surface-muted)]">
                    <img
                      src={HERO_IMAGE}
                      alt="Sunlit architectural studio space available to book on Cova"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Featured Listings Section */}
            <section id="listings-grid" className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-4 pb-16">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--cova-border)]">
                <h2 className="font-display text-2xl font-semibold text-[var(--cova-text)]">
                  Curated listings
                </h2>

                {/* Interactive Category Filter Buttons */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                  {CATEGORIES.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--cova-text)] text-white'
                            : 'text-[var(--cova-text-secondary)] hover:bg-[var(--cova-surface-muted)] hover:text-[var(--cova-text)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {listingsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 mt-8">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="space-y-3 animate-pulse">
                      <div className="aspect-[4/3] rounded-2xl bg-[var(--cova-surface-muted)]" />
                      <div className="h-4 w-1/3 rounded bg-[var(--cova-surface-muted)]" />
                      <div className="h-5 w-2/3 rounded bg-[var(--cova-surface-muted)]" />
                    </div>
                  ))}
                </div>
              ) : listings.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm text-[var(--cova-text-secondary)]">
                    No listings match &ldquo;{search || category}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('All');
                      setSearch('');
                    }}
                    className="mt-4 h-10 px-4 rounded-xl border border-[var(--cova-border)] text-xs font-medium text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 mt-8">
                  {listings.map((item) => (
                    <article
                      key={item.id}
                      onClick={() => setSelectedListing(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedListing(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className="group text-left flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 rounded-2xl transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[var(--cova-surface-muted)] mb-3.5">
                        <ListingVisual
                          src={item.imageUrl}
                          alt={item.title}
                          category={item.category}
                          className="transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--cova-text-muted)]">
                        <span>
                          {item.category} · {item.location}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--cova-text-secondary)] tabular-nums shrink-0">
                          <Star className="w-3 h-3 fill-current text-[var(--cova-accent)]" />
                          {item.rating.toFixed(1)}
                        </span>
                      </div>

                      <h3 className="mt-1 font-display text-lg font-semibold text-[var(--cova-text)] leading-snug">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-sm text-[var(--cova-text-secondary)] line-clamp-1">
                        {item.subtitle}
                      </p>

                      <div className="mt-2.5 flex items-baseline justify-between text-sm">
                        <span className="font-mono-num font-medium text-[var(--cova-text)]">
                          {formatCurrency(item.priceCents)}
                          <span className="font-sans text-xs font-normal text-[var(--cova-text-muted)]">
                            {' '}/ {formatDuration(item.durationMinutes)}
                          </span>
                        </span>
                        <span className="text-xs font-medium text-[var(--cova-accent)] group-hover:underline">
                          Reserve
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {view === 'bookings' && (
          <BookingsView
            bookings={bookings}
            listings={listings}
            loading={bookingsLoading}
            onPayNow={(b) => setCheckoutBooking(b)}
            onViewReceipt={handleViewReceipt}
            onOpenChat={handleOpenChat}
            onBookingUpdated={handleBookingUpdated}
            onBrowse={() => setView('explore')}
          />
        )}

        {view === 'messages' && (
          <MessagesView
            bookings={bookings}
            selectedBookingId={activeChatBookingId}
            onSelectBooking={setActiveChatBookingId}
            incomingMessage={incomingMessage}
          />
        )}

        {view === 'provider' && (
          <ProviderView
            listings={listings}
            bookings={bookings}
            onListingCreated={(l) => {
              setListings((prev) => [l, ...prev]);
              showToast(`Published "${l.title}".`);
            }}
            onBookingUpdated={handleBookingUpdated}
            onSwitchToProvider={handleSwitchToProvider}
          />
        )}

        {view === 'admin' && <AdminView onToast={showToast} />}

        {view === 'profile' && <ProfileView onToast={showToast} />}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[var(--cova-border)] bg-[var(--cova-surface)] no-print">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--cova-text-muted)]">
          <span>© 2026 Cova Booking Platform</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setView('explore')} className="hover:text-[var(--cova-text)] cursor-pointer">
              Explore
            </button>
            <button type="button" onClick={() => setView('bookings')} className="hover:text-[var(--cova-text)] cursor-pointer">
              Bookings
            </button>
            <button type="button" onClick={() => setView('provider')} className="hover:text-[var(--cova-text)] cursor-pointer">
              Host with Cova
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Navigation (thumb zone, compact height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[var(--cova-surface)]/95 backdrop-blur-md border-t border-[var(--cova-border)] grid grid-cols-5 items-center no-print"
        aria-label="Mobile navigation"
      >
        {(
          [
            { id: 'explore', label: 'Explore', Icon: Compass },
            { id: 'bookings', label: 'Bookings', Icon: Calendar },
            { id: 'messages', label: 'Chat', Icon: MessageSquare },
            { id: 'provider', label: 'Host', Icon: Briefcase },
            { id: 'profile', label: 'Account', Icon: UserIcon },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[var(--cova-accent)]' : 'text-[var(--cova-text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Drawers */}
      <AuthModal />
      <BookingModal
        listing={selectedListing}
        onClose={() => setSelectedListing(null)}
        onBookingCreated={handleBookingCreated}
      />
      <CheckoutModal
        booking={checkoutBooking}
        onClose={() => setCheckoutBooking(null)}
        onPaid={handlePaid}
      />
      <InvoiceModal invoice={activeInvoice} onClose={() => setActiveInvoice(null)} />
      <NotificationsDrawer
        open={notifOpen}
        notifications={notifications}
        onClose={() => setNotifOpen(false)}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onSelectBooking={handleOpenChat}
      />
      <OfflineIndicator />

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-5 z-50 rounded-xl bg-[var(--cova-text)] text-white px-4 py-3 text-xs font-medium shadow-xl max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <CovaShell />
    </AuthProvider>
  );
}
