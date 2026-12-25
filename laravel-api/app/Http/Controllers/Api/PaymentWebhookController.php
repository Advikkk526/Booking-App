<?php

namespace App\Http\Controllers\Api;

use App\Models\Booking;
use App\Models\Invoice;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PaymentWebhookController extends Controller
{
    public function createIntent(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'bookingId' => ['required', 'exists:bookings,id'],
            'provider' => ['required', Rule::in(['stripe_sandbox', 'razorpay_sandbox'])],
        ]);

        $booking = Booking::findOrFail($validated['bookingId']);
        abort_if($booking->customer_id !== $request->user()->id, 403, 'Not authorized.');
        abort_if($booking->payment_status === 'paid', 400, 'Booking is already paid.');

        $prefix = $validated['provider'] === 'stripe_sandbox' ? 'pi_sandbox_' : 'order_rzp_sandbox_';
        $intentId = $prefix . Str::lower(Str::random(12));

        $booking->update([
            'payment_provider' => $validated['provider'],
            'payment_intent_id' => $intentId,
        ]);

        return response()->json([
            'paymentIntentId' => $intentId,
            'provider' => $validated['provider'],
            'amountCents' => $booking->total_cents,
            'currency' => $booking->currency,
            'clientSecret' => $intentId . '_secret_' . Str::random(16),
        ]);
    }

    public function confirmPayment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'bookingId' => ['required', 'exists:bookings,id'],
            'paymentIntentId' => ['required', 'string'],
            'cardNumber' => ['required', 'string', 'min:12', 'max:24'],
        ]);

        $booking = Booking::with('listing', 'customer')->findOrFail($validated['bookingId']);
        abort_if($booking->customer_id !== $request->user()->id, 403, 'Not authorized.');
        abort_if($booking->payment_intent_id !== $validated['paymentIntentId'], 400, 'Intent mismatch.');

        $digits = preg_replace('/\D/', '', $validated['cardNumber']);
        if (str_ends_with($digits, '0002')) {
            $booking->update(['payment_status' => 'failed']);
            return response()->json(['error' => 'Sandbox card declined.'], 402);
        }

        $last4 = substr($digits, -4);
        $booking->update([
            'payment_status' => 'paid',
            'status' => 'confirmed',
            'card_last4' => $last4,
        ]);

        $invoice = Invoice::create([
            'invoice_number' => 'INV-' . date('Y') . '-' . random_int(1000, 9999),
            'booking_id' => $booking->id,
            'customer_id' => $booking->customer_id,
            'status' => 'paid',
            'payment_provider' => $booking->payment_provider,
            'payment_ref' => $booking->payment_intent_id,
            'card_last4' => $last4,
            'items' => [
                ['label' => $booking->listing->title, 'quantity' => 1, 'unit_cents' => $booking->subtotal_cents, 'total_cents' => $booking->subtotal_cents],
                ['label' => 'Platform fee (8%)', 'quantity' => 1, 'unit_cents' => $booking->service_fee_cents, 'total_cents' => $booking->service_fee_cents],
            ],
            'subtotal_cents' => $booking->subtotal_cents,
            'service_fee_cents' => $booking->service_fee_cents,
            'total_cents' => $booking->total_cents,
            'currency' => $booking->currency,
            'paid_at' => now(),
        ]);

        return response()->json(['booking' => $booking->fresh(), 'invoice' => $invoice]);
    }

    /**
     * Verifies Stripe HMAC-SHA256 webhook signature (`t=...,v1=...`) against raw payload.
     */
    public function handleStripe(Request $request): JsonResponse
    {
        $secret = (string) config('services.stripe.webhook_secret');
        if ($secret === '') {
            return response()->json(['error' => 'STRIPE_WEBHOOK_SECRET not configured.'], 501);
        }

        $sigHeader = (string) $request->header('Stripe-Signature');
        $parts = collect(explode(',', $sigHeader))
            ->mapWithKeys(function ($item) {
                [$k, $v] = array_pad(explode('=', $item, 2), 2, '');
                return [trim($k) => trim($v)];
            });

        $timestamp = $parts->get('t');
        $received = $parts->get('v1');
        if (!$timestamp || !$received) {
            return response()->json(['error' => 'Malformed signature header.'], 400);
        }

        $expected = hash_hmac('sha256', $timestamp . '.' . $request->getContent(), $secret);
        if (!hash_equals($expected, $received)) {
            return response()->json(['error' => 'Invalid Stripe webhook signature.'], 400);
        }

        // Dispatch payment_intent.succeeded / charge.refunded handlers here
        return response()->json(['received' => true]);
    }

    /**
     * Verifies Razorpay HMAC-SHA256 webhook signature against raw payload.
     */
    public function handleRazorpay(Request $request): JsonResponse
    {
        $secret = (string) config('services.razorpay.webhook_secret');
        if ($secret === '') {
            return response()->json(['error' => 'RAZORPAY_WEBHOOK_SECRET not configured.'], 501);
        }

        $received = (string) $request->header('X-Razorpay-Signature');
        $expected = hash_hmac('sha256', $request->getContent(), $secret);
        if (!hash_equals($expected, $received)) {
            return response()->json(['error' => 'Invalid Razorpay webhook signature.'], 400);
        }

        // Dispatch payment.captured / refund.processed handlers here
        return response()->json(['received' => true]);
    }

    public function refund(Request $request): JsonResponse
    {
        $validated = $request->validate(['bookingId' => ['required', 'exists:bookings,id']]);
        $booking = Booking::findOrFail($validated['bookingId']);
        $user = $request->user();

        $allowed = $user->role === 'admin' || $booking->customer_id === $user->id || $booking->provider_id === $user->id;
        abort_unless($allowed, 403, 'Not authorized.');
        abort_if($booking->payment_status !== 'paid', 400, 'Only paid bookings can be refunded.');

        $booking->update(['payment_status' => 'refunded', 'status' => 'cancelled']);
        $booking->invoice()?->update(['status' => 'refunded', 'refunded_at' => now()]);

        return response()->json(['booking' => $booking->fresh()]);
    }
}
