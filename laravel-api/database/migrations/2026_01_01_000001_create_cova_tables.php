<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password');
            $table->enum('role', ['customer', 'provider', 'admin'])->default('customer');
            $table->string('phone')->default('');
            $table->text('bio')->nullable();
            $table->string('location')->default('');
            $table->string('avatar_url')->nullable();
            $table->string('push_token')->nullable();
            $table->boolean('email_notifications')->default(true);
            $table->boolean('push_notifications')->default(true);
            $table->timestamps();
        });

        Schema::create('listings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('provider_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->string('subtitle');
            $table->string('category');
            $table->text('description');
            $table->string('location');
            $table->unsignedInteger('price_cents');
            $table->char('currency', 3)->default('USD');
            $table->unsignedInteger('duration_minutes');
            $table->unsignedInteger('capacity')->default(1);
            $table->decimal('rating', 2, 1)->default(5.0);
            $table->unsignedInteger('review_count')->default(0);
            $table->string('image_url')->nullable();
            $table->json('highlights');
            $table->json('available_slots');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->string('reference_code')->unique();
            $table->foreignId('listing_id')->constrained()->restrictOnDelete();
            $table->foreignId('customer_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('provider_id')->constrained('users')->restrictOnDelete();
            $table->date('booking_date');
            $table->string('time_slot', 5);
            $table->unsignedInteger('duration_minutes');
            $table->unsignedInteger('guests')->default(1);
            $table->text('notes')->nullable();
            $table->unsignedInteger('subtotal_cents');
            $table->unsignedInteger('service_fee_cents');
            $table->unsignedInteger('total_cents');
            $table->char('currency', 3)->default('USD');
            $table->enum('status', ['pending_payment', 'confirmed', 'completed', 'cancelled'])->default('pending_payment');
            $table->enum('payment_status', ['pending', 'paid', 'refunded', 'failed'])->default('pending');
            $table->enum('payment_provider', ['stripe_sandbox', 'razorpay_sandbox'])->default('stripe_sandbox');
            $table->string('payment_intent_id')->nullable();
            $table->char('card_last4', 4)->nullable();
            $table->enum('dispute_status', ['none', 'open', 'resolved'])->default('none');
            $table->string('dispute_reason')->nullable();
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->string('invoice_number')->unique();
            $table->foreignId('booking_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('users');
            $table->enum('status', ['pending', 'paid', 'refunded', 'failed']);
            $table->string('payment_provider');
            $table->string('payment_ref');
            $table->char('card_last4', 4);
            $table->json('items');
            $table->unsignedInteger('subtotal_cents');
            $table->unsignedInteger('service_fee_cents');
            $table->unsignedInteger('total_cents');
            $table->char('currency', 3)->default('USD');
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('refunded_at')->nullable();
            $table->timestamps();
        });

        Schema::create('messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->text('body');
            $table->timestamps();
            $table->index(['booking_id', 'created_at']);
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type');
            $table->string('title');
            $table->text('body');
            $table->foreignId('booking_id')->nullable()->constrained()->nullOnDelete();
            $table->boolean('read')->default(false);
            $table->boolean('email_queued')->default(false);
            $table->boolean('push_queued')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('messages');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('bookings');
        Schema::dropIfExists('listings');
        Schema::dropIfExists('users');
    }
};
