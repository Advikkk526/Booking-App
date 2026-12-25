<?php

namespace App\Http\Controllers\Api;

use App\Models\Booking;
use App\Models\Listing;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    public function metrics(): JsonResponse
    {
        return response()->json([
            'metrics' => [
                'totalUsers' => User::count(),
                'customers' => User::where('role', 'customer')->count(),
                'providers' => User::where('role', 'provider')->count(),
                'activeListings' => Listing::where('is_active', true)->count(),
                'totalBookings' => Booking::count(),
                'confirmedBookings' => Booking::whereIn('status', ['confirmed', 'completed'])->count(),
                'grossVolumeCents' => (int) Booking::where('payment_status', 'paid')->sum('total_cents'),
                'openDisputes' => Booking::where('dispute_status', 'open')->count(),
                'refundedCount' => Booking::where('payment_status', 'refunded')->count(),
            ],
        ]);
    }

    public function users(): JsonResponse
    {
        return response()->json(['users' => User::latest()->get()]);
    }

    public function updateUserRole(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'role' => ['required', Rule::in(['customer', 'provider', 'admin'])],
        ]);

        $user->update(['role' => $validated['role']]);

        return response()->json(['user' => $user->fresh()]);
    }

    public function listings(): JsonResponse
    {
        return response()->json(['listings' => Listing::with('provider:id,name')->latest()->get()]);
    }

    public function toggleListing(Request $request, Listing $listing): JsonResponse
    {
        $validated = $request->validate(['isActive' => ['required', 'boolean']]);
        $listing->update(['is_active' => $validated['isActive']]);

        return response()->json(['listing' => $listing->fresh()]);
    }

    public function bookings(): JsonResponse
    {
        return response()->json([
            'bookings' => Booking::with(['listing:id,title,category', 'customer:id,name', 'provider:id,name'])
                ->latest()
                ->get(),
        ]);
    }

    public function resolveDispute(Request $request, Booking $booking): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', Rule::in(['resolve_keep', 'resolve_refund'])],
            'note' => ['nullable', 'string', 'max:240'],
        ]);

        $booking->dispute_status = 'resolved';

        if ($validated['action'] === 'resolve_refund' && $booking->payment_status === 'paid') {
            $booking->payment_status = 'refunded';
            $booking->status = 'cancelled';
            $booking->invoice()?->update([
                'status' => 'refunded',
                'refunded_at' => now(),
            ]);
        }

        $booking->save();

        return response()->json([
            'booking' => $booking->fresh(),
            'disputeStatus' => $booking->dispute_status,
        ]);
    }
}
