import React from 'react';
import { Printer, X } from 'lucide-react';
import type { Invoice } from '../../packages/shared/types.ts';
import { formatDateShort, formatExactCurrency, paymentStatusLabel } from '../lib/format.ts';

interface InvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ invoice, onClose }) => {
  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[var(--cova-surface)] border border-[var(--cova-border)] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[var(--cova-border)] no-print">
          <h2 id="invoice-modal-title" className="font-display text-lg font-semibold text-[var(--cova-text)]">
            Receipt &amp; Invoice
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-lg border border-[var(--cova-border)] text-xs font-medium text-[var(--cova-text)] hover:bg-[var(--cova-surface-muted)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[var(--cova-text-muted)] hover:bg-[var(--cova-surface-muted)] cursor-pointer"
              aria-label="Close receipt"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display text-2xl font-bold tracking-tight text-[var(--cova-text)]">Cova</div>
              <div className="mt-1 text-xs text-[var(--cova-text-muted)] font-mono-num">
                {invoice.invoiceNumber}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs font-medium text-[var(--cova-text)]">
                {paymentStatusLabel(invoice.status)}
              </div>
              <div className="mt-1 text-xs text-[var(--cova-text-muted)]">
                {invoice.paymentProvider === 'stripe_sandbox' ? 'Stripe Test' : 'Razorpay Test'} · •••• {invoice.last4}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-[var(--cova-border)] text-xs">
            <div>
              <div className="text-[var(--cova-text-muted)] mb-1">Billed to</div>
              <div className="font-medium text-[var(--cova-text)]">{invoice.customerName}</div>
              <div className="text-[var(--cova-text-secondary)]">{invoice.customerEmail}</div>
            </div>
            <div className="text-right">
              <div className="text-[var(--cova-text-muted)] mb-1">Reservation</div>
              <div className="font-medium text-[var(--cova-text)] font-mono-num">{invoice.bookingReference}</div>
              <div className="text-[var(--cova-text-secondary)]">
                {formatDateShort(invoice.scheduledDate)} · {invoice.scheduledTime}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {invoice.items.map((item) => (
              <div key={item.label} className="flex justify-between gap-4 text-sm">
                <span className="text-[var(--cova-text-secondary)]">{item.label}</span>
                <span className="font-mono-num text-[var(--cova-text)] shrink-0">
                  {formatExactCurrency(item.totalCents)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[var(--cova-border)] flex justify-between items-baseline">
            <span className="text-sm font-semibold text-[var(--cova-text)]">
              {invoice.status === 'refunded' ? 'Total refunded' : 'Total paid'}
            </span>
            <span className="font-mono-num text-xl font-semibold text-[var(--cova-text)]">
              {formatExactCurrency(invoice.totalCents)}
            </span>
          </div>

          <div className="text-xs text-[var(--cova-text-muted)] space-y-1 pt-2">
            <div>Provider: {invoice.providerName}</div>
            <div className="font-mono-num break-all">Payment ref: {invoice.paymentRef}</div>
            {invoice.refundedAt && <div>Refund issued: {new Date(invoice.refundedAt).toLocaleString()}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
