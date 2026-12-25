<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    protected $fillable = [
        'user_id', 'type', 'title', 'body', 'booking_id', 'read', 'email_queued', 'push_queued',
    ];

    protected $casts = [
        'read' => 'boolean',
        'email_queued' => 'boolean',
        'push_queued' => 'boolean',
    ];
}
