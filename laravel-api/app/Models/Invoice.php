<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Invoice extends Model
{
    protected $fillable = [
        'invoice_number', 'booking_id', 'customer_id', 'status', 'payment_provider',
        'payment_ref', 'card_last4', 'items', 'subtotal_cents', 'service_fee_cents',
        'total_cents', 'currency', 'paid_at', 'refunded_at',
    ];

    protected $casts = [
        'items' => 'array',
        'paid_at' => 'datetime',
        'refunded_at' => 'datetime',
    ];
}
