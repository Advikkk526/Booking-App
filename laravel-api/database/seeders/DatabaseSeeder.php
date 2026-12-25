<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Invoice;
use App\Models\Listing;
use App\Models\Message;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::updateOrCreate(
            ['email' => 'admin@cova.example'],
            [
                'name' => 'Nadia Alvarez',
                'password' => Hash::make('CovaAdmin!2026'),
                'role' => 'admin',
                'phone' => '+1 (415) 555-0101',
                'location' => 'San Francisco, CA',
            ]
        );

        $customer = User::updateOrCreate(
            ['email' => 'maya.patel@cova.example'],
            [
                'name' => 'Maya Patel',
                'password' => Hash::make('CovaDemo!2026'),
                'role' => 'customer',
                'phone' => '+1 (415) 555-0148',
                'location' => 'San Francisco, CA',
            ]
        );

        $providerA = User::updateOrCreate(
            ['email' => 'elena.roberts@cova.example'],
            [
                'name' => 'Elena Roberts',
                'password' => Hash::make('CovaHost!2026'),
                'role' => 'provider',
                'phone' => '+1 (415) 555-0182',
                'location' => 'Dogpatch, SF',
            ]
        );

        $providerB = User::updateOrCreate(
            ['email' => 'marcus.chen@cova.example'],
            [
                'name' => 'Marcus Chen',
                'password' => Hash::make('CovaHost!2026'),
                'role' => 'provider',
                'phone' => '+1 (415) 555-0194',
                'location' => 'Hayes Valley, SF',
            ]
        );

        $studio = Listing::updateOrCreate(
            ['title' => 'Northlight Cyclorama Loft'],
            [
                'provider_id' => $providerA->id,
                'subtitle' => 'Arched-window photo & film loft with 16ft ceilings',
                'category' => 'Studio',
                'description' => 'Daylight loft built for editorial shoots, product lookbooks, and creative workshops.',
                'location' => 'Dogpatch, SF',
                'price_cents' => 18500,
                'duration_minutes' => 120,
                'capacity' => 12,
                'highlights' => ['22ft Cyclorama', 'Octabox & Stands', 'Freight Elevator'],
                'available_slots' => ['09:00', '11:30', '14:00', '16:30'],
                'is_active' => true,
            ]
        );

        $chef = Listing::updateOrCreate(
            ['title' => 'Private Seasonal Tasting'],
            [
                'provider_id' => $providerB->id,
                'subtitle' => 'Four-course chef-hosted dinner at your table',
                'category' => 'Culinary',
                'description' => 'Intimate multi-course meal sourced from local farms and crafted in your kitchen.',
                'location' => 'In-Home · Bay Area',
                'price_cents' => 32000,
                'duration_minutes' => 180,
                'capacity' => 8,
                'highlights' => ['4 Courses', 'Market Sourcing', 'Full Cleanup'],
                'available_slots' => ['17:00', '18:30', '20:00'],
                'is_active' => true,
            ]
        );

        $booking = Booking::updateOrCreate(
            ['reference_code' => 'CV-4821'],
            [
                'listing_id' => $studio->id,
                'customer_id' => $customer->id,
                'provider_id' => $providerA->id,
                'booking_date' => now()->addDays(2)->toDateString(),
                'time_slot' => '11:30',
                'duration_minutes' => 120,
                'guests' => 4,
                'notes' => 'Shooting ceramic tableware collection.',
                'subtotal_cents' => 18500,
                'service_fee_cents' => 1480,
                'total_cents' => 19980,
                'status' => 'confirmed',
                'payment_status' => 'paid',
                'payment_provider' => 'stripe_sandbox',
                'payment_intent_id' => 'pi_sandbox_cv4821',
                'card_last4' => '4242',
            ]
        );

        Invoice::updateOrCreate(
            ['booking_id' => $booking->id],
            [
                'invoice_number' => 'INV-2026-0481',
                'customer_id' => $customer->id,
                'status' => 'paid',
                'payment_provider' => 'stripe_sandbox',
                'payment_ref' => 'pi_sandbox_cv4821',
                'card_last4' => '4242',
                'items' => [
                    ['label' => 'Northlight Cyclorama Loft (2 hrs)', 'quantity' => 1, 'unit_cents' => 18500, 'total_cents' => 18500],
                    ['label' => 'Platform fee (8%)', 'quantity' => 1, 'unit_cents' => 1480, 'total_cents' => 1480],
                ],
                'subtotal_cents' => 18500,
                'service_fee_cents' => 1480,
                'total_cents' => 19980,
                'paid_at' => now(),
            ]
        );

        Booking::updateOrCreate(
            ['reference_code' => 'CV-4710'],
            [
                'listing_id' => $chef->id,
                'customer_id' => $customer->id,
                'provider_id' => $providerB->id,
                'booking_date' => now()->subDays(5)->toDateString(),
                'time_slot' => '18:30',
                'duration_minutes' => 180,
                'guests' => 6,
                'subtotal_cents' => 32000,
                'service_fee_cents' => 2560,
                'total_cents' => 34560,
                'status' => 'completed',
                'payment_status' => 'paid',
                'payment_provider' => 'razorpay_sandbox',
                'payment_intent_id' => 'order_rzp_sandbox_4710',
                'card_last4' => '4242',
                'dispute_status' => 'open',
                'dispute_reason' => 'Dinner service started 20 minutes late; requesting partial review.',
            ]
        );

        Message::firstOrCreate(
            ['booking_id' => $booking->id, 'sender_id' => $customer->id, 'body' => 'Hi Elena — is the freight elevator open for lighting cases?']
        );

        $this->command?->info("Seeded Cova Laravel DB (admin: {$admin->email}, customer: {$customer->email}, providers: {$providerA->email}, {$providerB->email}).");
    }
}
