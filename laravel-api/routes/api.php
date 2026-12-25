<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\ListingController;
use App\Http\Controllers\Api\MessageController;
use App\Http\Controllers\Api\PaymentWebhookController;
use Illuminate\Support\Facades\Route;

// Public health & catalog routes
Route::get('/health', fn () => response()->json(['ok' => true, 'service' => 'cova-laravel-api']));
Route::get('/listings', [ListingController::class, 'index']);
Route::get('/listings/{listing}', [ListingController::class, 'show']);

// Authentication (Sanctum personal access tokens)
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/password-reset/request', [AuthController::class, 'requestPasswordReset']);
    Route::post('/password-reset/confirm', [AuthController::class, 'confirmPasswordReset']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });
});

// Payment webhooks (public, HMAC signature verified inside controller)
Route::post('/webhooks/stripe', [PaymentWebhookController::class, 'handleStripe']);
Route::post('/webhooks/razorpay', [PaymentWebhookController::class, 'handleRazorpay']);

// Protected customer & provider routes
Route::middleware('auth:sanctum')->group(function () {
    Route::patch('/profile', [AuthController::class, 'updateProfile']);

    // Provider listing management
    Route::middleware('role:provider,admin')->group(function () {
        Route::post('/listings', [ListingController::class, 'store']);
        Route::patch('/listings/{listing}', [ListingController::class, 'update']);
        Route::delete('/listings/{listing}', [ListingController::class, 'destroy']);
        Route::patch('/bookings/{booking}/complete', [BookingController::class, 'complete']);
    });

    // Bookings & disputes
    Route::get('/bookings', [BookingController::class, 'index']);
    Route::post('/bookings', [BookingController::class, 'store']);
    Route::get('/bookings/{booking}', [BookingController::class, 'show']);
    Route::patch('/bookings/{booking}/reschedule', [BookingController::class, 'reschedule']);
    Route::patch('/bookings/{booking}/cancel', [BookingController::class, 'cancel']);
    Route::post('/bookings/{booking}/dispute', [BookingController::class, 'openDispute']);
    Route::get('/bookings/{booking}/invoice', [BookingController::class, 'invoice']);

    // Sandbox payments
    Route::post('/payments/create-intent', [PaymentWebhookController::class, 'createIntent']);
    Route::post('/payments/confirm', [PaymentWebhookController::class, 'confirmPayment']);
    Route::post('/payments/refund', [PaymentWebhookController::class, 'refund']);

    // Booking chat & notifications
    Route::get('/bookings/{booking}/messages', [MessageController::class, 'index']);
    Route::post('/bookings/{booking}/messages', [MessageController::class, 'store']);
    Route::get('/notifications', [MessageController::class, 'notifications']);
    Route::patch('/notifications/{notification}/read', [MessageController::class, 'markRead']);
    Route::post('/notifications/read-all', [MessageController::class, 'markAllRead']);

    // Admin console API (strictly restricted to admin role)
    Route::prefix('admin')->middleware('role:admin')->group(function () {
        Route::get('/metrics', [AdminController::class, 'metrics']);
        Route::get('/users', [AdminController::class, 'users']);
        Route::patch('/users/{user}/role', [AdminController::class, 'updateUserRole']);
        Route::get('/listings', [AdminController::class, 'listings']);
        Route::patch('/listings/{listing}', [AdminController::class, 'toggleListing']);
        Route::get('/bookings', [AdminController::class, 'bookings']);
        Route::patch('/bookings/{booking}/resolve-dispute', [AdminController::class, 'resolveDispute']);
    });
});
