<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Listing extends Model
{
    protected $fillable = [
        'provider_id', 'title', 'subtitle', 'category', 'description', 'location',
        'price_cents', 'currency', 'duration_minutes', 'capacity', 'rating',
        'review_count', 'image_url', 'highlights', 'available_slots', 'is_active',
    ];

    protected $casts = [
        'highlights' => 'array',
        'available_slots' => 'array',
        'is_active' => 'boolean',
        'rating' => 'float',
    ];

    public function provider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'provider_id');
    }
}
