import React, { useEffect, useState } from 'react';
import { CreditCard, ShieldCheck, X } from 'lucide-react';
import type { Booking, Invoice, PaymentIntentResponse, PaymentProvider } from '../../packages/shared/types.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { formatDateShort, formatExactCurrency } from '../lib/format.ts';

interface CheckoutModalProps {
  booking: Booking | null;
  onClose: () => void;
  onPaid: (booking: Booking, invoice: Invoice) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({ booking, onClose, onPaid }) => {
  const { api, user } = useAuth();
  const [provider, setProvider] = useState<PaymentProvider>('stripe_sandbox');
  const [intent, setIntent] = useState<PaymentIntentResponse | null>(null);
  const [cardholderName, setCardholderName] = useState('');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('08/29');
  const [cvc, setCvc] = useState('424');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    setProvider(booking.paymentProvider);
    setCardholderName(user?.name || booking.customerName);
    setError(null);
    setIntent(null);

    api.payments
      .createIntent({ bookingId: booking.id, provider: booking.paymentProvider })
      .then((res) => setIntent(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to initialize checkout.'));
  }, [booking?.id]);

  if (!booking) return null;

  const switchProvider = async (next: PaymentProvider) => {
    setProvider(next);
    setError(null);
    try {
      const res = await api.payments.createIntent({ bookingId: booking.id, provider: next });
      setIntent(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not switch payment gateway.');
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intent) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.payments.confirm({
        bookingId: booking.id,
        paymentIntentId: intent.paymentIntentId,
        provider,
        cardNumber,
        expiry,
        cvc,
        cardholderName,
      });
      onPaid(res.booking, res.invoice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[var(--cova-border)]">
          <div>
            <h2 id="checkout-modal-title" className="font-display text-xl font-semibold text-[var(--cova-text)]">
              Sandbox checkout
            </h2>
            <p className="mt-1 text-xs text-[var(--cova-text-muted)]">
              {booking.referenceCode} · {booking.listingTitle} · {formatDateShort(booking.date)} at {booking.timeSlot}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handlePay} className="p-6 space-y-5">
          {/* Gateway Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--cova-surface-muted)]">
            <button
              type="button"
              onClick={() => switchProvider('stripe_sandbox')}
              className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                provider === 'stripe_sandbox'
                  ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                  : 'text-[var(--cova-text-secondary)]'
              }`}
            >
              Stripe test mode
            </button>
            <button
              type="button"
              onClick={() => switchProvider('razorpay_sandbox')}
              className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                provider === 'razorpay_sandbox'
                  ? 'bg-[var(--cova-surface)] text-[var(--cova-text)] shadow-xs'
                  : 'text-[var(--cova-text-secondary)]'
              }`}
            >
              Razorpay test mode
            </button>
          </div>

          {/* Summary */}
          <div className="rounded-xl bg-[var(--cova-bg)] p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-[var(--cova-text-muted)]">Amount due (test funds)</div>
              <div className="text-2xl font-display font-semibold tabular-nums text-[var(--cova-text)] mt-0.5">
                {formatExactCurrency(booking.totalCents)}
              </div>
            </div>
            <div className="text-right text-xs text-[var(--cova-text-muted)] font-mono-num">
              {intent ? intent.paymentIntentId.slice(0, 18) : 'Creating intent...'}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[var(--cova-danger-soft)] px-4 py-3 text-sm text-[var(--cova-danger)]">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                Name on card
              </label>
              <input
                type="text"
                required
                value={cardholderName}
                onChange={(e) => setCardholderName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] text-sm text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                Test card number
              </label>
              <div className="relative">
                <CreditCard className="w-4 h-4 text-[var(--cova-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[var(--cova-border)] text-sm font-mono-num text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                />
              </div>
              <p className="mt-1.5 text-xs text-[var(--cova-text-muted)]">
                Use 4242 4242 4242 4242 to succeed, or end in 0002 to simulate a decline.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  Expiry (MM/YY)
                </label>
                <input
                  type="text"
                  required
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                  placeholder="08/29"
                  className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] text-sm font-mono-num text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cova-text-secondary)] mb-1.5">
                  CVC
                </label>
                <input
                  type="text"
                  required
                  value={cvc}
                  onChange={(e) => setCvc(e.target.value)}
                  placeholder="424"
                  className="w-full h-11 px-3.5 rounded-xl border border-[var(--cova-border)] text-sm font-mono-num text-[var(--cova-text)] focus:border-[var(--cova-accent)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !intent}
            className="w-full h-12 rounded-xl bg-[var(--cova-accent)] hover:bg-[var(--cova-accent-hover)] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            {loading ? 'Processing test payment...' : `Pay ${formatExactCurrency(booking.totalCents)}`}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--cova-text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--cova-accent)]" />
            Simulated sandbox charge — no real funds are debited.
          </div>
        </form>
      </div>
    </div>
  );
};
