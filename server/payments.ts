import crypto from 'node:crypto';
import type { Booking, Invoice, PaymentProvider } from '../packages/shared/types.ts';

export function createSandboxPaymentIntent(booking: Booking, provider: PaymentProvider) {
  const prefix = provider === 'stripe_sandbox' ? 'pi_sandbox_' : 'order_rzp_sandbox_';
  const paymentIntentId = `${prefix}${crypto.randomBytes(6).toString('hex')}`;
  return {
    paymentIntentId,
    provider,
    amountCents: booking.totalCents,
    currency: booking.currency,
    clientSecret: `${paymentIntentId}_secret_${crypto.randomBytes(8).toString('hex')}`,
    sandboxHint: 'Use test card 4242 4242 4242 4242 (any future MM/YY, 3-digit CVC).',
  };
}

export function normalizeCardDigits(cardNumber: string): string {
  return cardNumber.replace(/\D/g, '');
}

export function validateSandboxCard(cardNumber: string, expiry: string): { ok: boolean; last4: string; error?: string } {
  const digits = normalizeCardDigits(cardNumber);
  if (digits.length < 12 || digits.length > 19) {
    return { ok: false, last4: '', error: 'Card number must be between 12 and 19 digits.' };
  }
  if (digits.endsWith('0002')) {
    return { ok: false, last4: digits.slice(-4), error: 'Sandbox card declined (simulated insufficient funds).' };
  }
  const [mmStr, yyStr] = expiry.split('/');
  const mm = Number(mmStr);
  const yy = Number(yyStr);
  if (!Number.isInteger(mm) || mm < 1 || mm > 12 || !Number.isInteger(yy)) {
    return { ok: false, last4: '', error: 'Enter a valid expiry date (MM/YY).' };
  }
  return { ok: true, last4: digits.slice(-4) };
}

export function generateInvoiceForBooking(
  booking: Booking,
  customerEmail: string,
  paymentRef: string,
  last4: string
): Invoice {
  const now = new Date().toISOString();
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return {
    id: `inv_${crypto.randomBytes(6).toString('hex')}`,
    invoiceNumber: `INV-${new Date().getFullYear()}-${suffix}`,
    bookingId: booking.id,
    bookingReference: booking.referenceCode,
    customerId: booking.customerId,
    customerName: booking.customerName,
    customerEmail,
    providerName: booking.providerName,
    listingTitle: booking.listingTitle,
    scheduledDate: booking.date,
    scheduledTime: booking.timeSlot,
    status: 'paid',
    paymentProvider: booking.paymentProvider,
    paymentRef,
    last4,
    items: [
      {
        label: `${booking.listingTitle} (${booking.durationMinutes} min)`,
        quantity: 1,
        unitCents: booking.subtotalCents,
        totalCents: booking.subtotalCents,
      },
      {
        label: 'Platform booking & protection fee (8%)',
        quantity: 1,
        unitCents: booking.serviceFeeCents,
        totalCents: booking.serviceFeeCents,
      },
    ],
    subtotalCents: booking.subtotalCents,
    serviceFeeCents: booking.serviceFeeCents,
    totalCents: booking.totalCents,
    currency: booking.currency,
    issuedAt: now,
    paidAt: now,
    refundedAt: null,
  };
}

/**
 * Verifies Stripe-style HMAC-SHA256 webhook signature (`t=...,v1=...`) against raw body.
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts.t;
  const receivedSig = parts.v1;
  if (!timestamp || !receivedSig) return false;

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const receivedBuf = Buffer.from(receivedSig, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Verifies Razorpay HMAC-SHA256 webhook signature against raw body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const receivedBuf = Buffer.from(signatureHeader, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
