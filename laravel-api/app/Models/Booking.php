<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends Model
{
    protected $fillable = [
        'reference_code', 'listing_id', 'customer_id', 'provider_id', 'booking_date',
        'time_slot', 'duration_minutes', 'guests', 'notes', 'subtotal_cents',
        'service_fee_cents', 'total_cents', 'currency', 'status', 'payment_status',
        'payment_provider', 'payment_intent_id', 'card_last4', 'dispute_status', 'dispute_reason',
    ];

    public function listing(): BelongsTo
    {
        return $this->belongsTo(Listing::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }

    public function invoice(): HasOne
    {
        return $this->hasOne(Invoice::class);
    }
}
