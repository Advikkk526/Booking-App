<?php

namespace App\Http\Controllers\Api;

use App\Models\Booking;
use App\Models\Listing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;

class BookingController extends Controller
{
    private function authorizeBookingAccess(Request $request, Booking $booking): void
    {
        $user = $request->user();
        abort_unless(
            $user->role === 'admin' || $booking->customer_id === $user->id || $booking->provider_id === $user->id,
            403,
            'You do not have access to this booking.'
        );
    }

    public function index(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $bookings = Booking::with(['listing:id,title,category,image_url,location', 'customer:id,name', 'provider:id,name'])
            ->where(fn ($q) => $q->where('customer_id', $userId)->orWhere('provider_id', $userId))
            ->latest()
            ->get();

        return response()->json(['bookings' => $bookings]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'listingId' => ['required', 'exists:listings,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'timeSlot' => ['required', 'regex:/^\d{2}:\d{2}$/'],
            'guests' => ['required', 'integer', 'min:1', 'max:30'],
            'notes' => ['nullable', 'string', 'max:500'],
            'paymentProvider' => ['sometimes', Rule::in(['stripe_sandbox', 'razorpay_sandbox'])],
        ]);

        $listing = Listing::where('id', $validated['listingId'])->where('is_active', true)->firstOrFail();
        abort_if($validated['guests'] > $listing->capacity, 400, "Maximum capacity is {$listing->capacity} guests.");

        $conflict = Booking::where('listing_id', $listing->id)
            ->where('booking_date', $validated['date'])
            ->where('time_slot', $validated['timeSlot'])
            ->where('status', '!=', 'cancelled')
            ->exists();

        abort_if($conflict, 409, 'Selected date and time slot is already reserved.');

        $subtotal = $listing->price_cents;
        $fee = (int) round($subtotal * 0.08);

        $booking = Booking::create([
            'reference_code' => 'CV-' . random_int(1000, 9999),
            'listing_id' => $listing->id,
            'customer_id' => $request->user()->id,
            'provider_id' => $listing->provider_id,
            'booking_date' => $validated['date'],
            'time_slot' => $validated['timeSlot'],
            'duration_minutes' => $listing->duration_minutes,
            'guests' => $validated['guests'],
            'notes' => $validated['notes'] ?? '',
            'subtotal_cents' => $subtotal,
            'service_fee_cents' => $fee,
            'total_cents' => $subtotal + $fee,
            'currency' => 'USD',
            'status' => 'pending_payment',
            'payment_status' => 'pending',
            'payment_provider' => $validated['paymentProvider'] ?? 'stripe_sandbox',
        ]);

        return response()->json(['booking' => $booking], 201);
    }

    public function show(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBookingAccess($request, $booking);

        return response()->json(['booking' => $booking->load('listing', 'invoice')]);
    }

    public function reschedule(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBookingAccess($request, $booking);
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'timeSlot' => ['required', 'regex:/^\d{2}:\d{2}$/'],
        ]);

        $conflict = Booking::where('id', '!=', $booking->id)
            ->where('listing_id', $booking->listing_id)
            ->where('booking_date', $validated['date'])
            ->where('time_slot', $validated['timeSlot'])
            ->where('status', '!=', 'cancelled')
            ->exists();

        abort_if($conflict, 409, 'That slot is already reserved.');

        $booking->update([
            'booking_date' => $validated['date'],
            'time_slot' => $validated['timeSlot'],
        ]);

        return response()->json(['booking' => $booking->fresh()]);
    }

    public function cancel(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBookingAccess($request, $booking);
        $refunded = false;

        if ($booking->payment_status === 'paid') {
            $booking->payment_status = 'refunded';
            $refunded = true;
            $booking->invoice()?->update(['status' => 'refunded', 'refunded_at' => now()]);
        }

        $booking->status = 'cancelled';
        $booking->save();

        return response()->json(['booking' => $booking->fresh(), 'refunded' => $refunded]);
    }

    public function complete(Request $request, Booking $booking): JsonResponse
    {
        abort_unless(
            $request->user()->role === 'admin' || $booking->provider_id === $request->user()->id,
            403,
            'Only the provider or admin can complete this booking.'
        );
        $booking->update(['status' => 'completed']);

        return response()->json(['booking' => $booking->fresh()]);
    }

    public function openDispute(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBookingAccess($request, $booking);
        $validated = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:240']]);
        $booking->update([
            'dispute_status' => 'open',
            'dispute_reason' => $validated['reason'],
        ]);

        return response()->json(['booking' => $booking->fresh()]);
    }

    public function invoice(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBookingAccess($request, $booking);
        $invoice = $booking->invoice;
        abort_if(!$invoice, 404, 'Invoice is issued once payment completes.');

        return response()->json(['invoice' => $invoice]);
    }
}
