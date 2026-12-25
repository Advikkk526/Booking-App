<?php

return [
    'stripe' => [
        'secret' => env('STRIPE_SECRET_KEY'),
        'webhook_secret' => env('STRIPE_WEBHOOK_SECRET'),
    ],
    'razorpay' => [
        'key_id' => env('RAZORPAY_KEY_ID'),
        'key_secret' => env('RAZORPAY_KEY_SECRET'),
        'webhook_secret' => env('RAZORPAY_WEBHOOK_SECRET'),
    ],
    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],
    'expo' => [
        'access_token' => env('EXPO_PUSH_ACCESS_TOKEN'),
    ],
];
