<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    /**
     * Restrict access to authenticated users matching one of the allowed roles.
     * Register alias `'role' => EnsureRole::class` in `bootstrap/app.php`.
     */
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (!$user) {
            return response()->json(['error' => 'Authentication required.'], 401);
        }

        if (!in_array($user->role, $roles, true)) {
            return response()->json([
                'error' => 'Access denied. Insufficient role permissions.',
            ], 403);
        }

        return $next($request);
    }
}
