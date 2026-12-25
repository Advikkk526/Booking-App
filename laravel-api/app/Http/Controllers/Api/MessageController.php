<?php

namespace App\Http\Controllers\Api;

use App\Models\Booking;
use App\Models\Message;
use App\Models\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

class MessageController extends Controller
{
    private function authorizeBooking(Request $request, Booking $booking): void
    {
        $user = $request->user();
        abort_unless(
            $user->role === 'admin' || $booking->customer_id === $user->id || $booking->provider_id === $user->id,
            403,
            'You cannot access this booking thread.'
        );
    }

    public function index(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBooking($request, $booking);

        $messages = Message::with('sender:id,name,role')
            ->where('booking_id', $booking->id)
            ->orderBy('created_at')
            ->get();

        return response()->json(['messages' => $messages]);
    }

    public function store(Request $request, Booking $booking): JsonResponse
    {
        $this->authorizeBooking($request, $booking);
        $validated = $request->validate(['body' => ['required', 'string', 'min:1', 'max:1000']]);

        $sender = $request->user();
        $message = Message::create([
            'booking_id' => $booking->id,
            'sender_id' => $sender->id,
            'body' => trim($validated['body']),
        ]);

        $recipientId = $sender->id === $booking->customer_id ? $booking->provider_id : $booking->customer_id;

        Notification::create([
            'user_id' => $recipientId,
            'type' => 'message_received',
            'title' => "Message from {$sender->name}",
            'body' => "{$booking->reference_code}: " . mb_substr($message->body, 0, 90),
            'booking_id' => $booking->id,
            'email_queued' => true,
            'push_queued' => true,
        ]);

        // Broadcast via Laravel Reverb / Pusher event or dispatch queued Push/Email jobs here.
        return response()->json(['message' => $message->load('sender:id,name,role')], 201);
    }

    public function notifications(Request $request): JsonResponse
    {
        $list = Notification::where('user_id', $request->user()->id)
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'notifications' => $list,
            'unreadCount' => $list->where('read', false)->count(),
        ]);
    }

    public function markRead(Request $request, Notification $notification): JsonResponse
    {
        abort_if($notification->user_id !== $request->user()->id, 403);
        $notification->update(['read' => true]);

        return response()->json(['notification' => $notification]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        Notification::where('user_id', $request->user()->id)->update(['read' => true]);

        return response()->json(['ok' => true]);
    }
}
