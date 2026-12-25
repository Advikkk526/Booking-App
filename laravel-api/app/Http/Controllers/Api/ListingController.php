<?php

namespace App\Http\Controllers\Api;

use App\Models\Booking;
use App\Models\Listing;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

class ListingController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Listing::where('is_active', true)->with('provider:id,name,avatar_url');

        if ($request->filled('category') && $request->string('category')->toString() !== 'All') {
            $query->where('category', $request->string('category')->toString());
        }

        if ($request->filled('search')) {
            $term = '%' . trim($request->string('search')->toString()) . '%';
            $query->where(function ($q) use ($term) {
                $q->where('title', 'like', $term)
                  ->orWhere('subtitle', 'like', $term)
                  ->orWhere('location', 'like', $term)
                  ->orWhere('category', 'like', $term);
            });
        }

        return response()->json(['listings' => $query->latest()->get()]);
    }

    public function show(Listing $listing): JsonResponse
    {
        $bookedSlots = Booking::where('listing_id', $listing->id)
            ->where('status', '!=', 'cancelled')
            ->get(['booking_date', 'time_slot'])
            ->groupBy(fn ($b) => (string) $b->booking_date)
            ->map(fn ($group) => $group->pluck('time_slot')->values());

        return response()->json([
            'listing' => $listing->load('provider:id,name,avatar_url'),
            'bookedSlotsByDate' => $bookedSlots,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'min:3', 'max:90'],
            'subtitle' => ['required', 'string', 'min:3', 'max:140'],
            'category' => ['required', 'string', 'max:40'],
            'description' => ['required', 'string', 'min:15', 'max:1200'],
            'location' => ['required', 'string', 'max:100'],
            'price_cents' => ['required', 'integer', 'min:1000'],
            'duration_minutes' => ['required', 'integer', 'min:30', 'max:480'],
            'capacity' => ['required', 'integer', 'min:1', 'max:30'],
            'highlights' => ['required', 'array', 'min:1'],
            'available_slots' => ['required', 'array', 'min:1'],
        ]);

        $listing = Listing::create([
            ...$validated,
            'provider_id' => $request->user()->id,
            'is_active' => true,
        ]);

        return response()->json(['listing' => $listing], 201);
    }

    public function update(Request $request, Listing $listing): JsonResponse
    {
        abort_unless(
            $request->user()->role === 'admin' || $listing->provider_id === $request->user()->id,
            403,
            'You can only edit your own listings.'
        );

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'min:3', 'max:90'],
            'subtitle' => ['sometimes', 'string', 'min:3', 'max:140'],
            'price_cents' => ['sometimes', 'integer', 'min:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $listing->update($validated);

        return response()->json(['listing' => $listing->fresh()]);
    }

    public function destroy(Request $request, Listing $listing): JsonResponse
    {
        abort_unless(
            $request->user()->role === 'admin' || $listing->provider_id === $request->user()->id,
            403,
            'You can only remove your own listings.'
        );

        $listing->update(['is_active' => false]);

        return response()->json(['ok' => true]);
    }
}
