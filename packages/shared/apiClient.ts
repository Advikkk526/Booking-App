import type {
  AdminMetrics,
  AuthResponse,
  Booking,
  ChatMessage,
  DisputeStatus,
  Invoice,
  Listing,
  ListingCategory,
  NotificationItem,
  PaymentIntentResponse,
  PaymentProvider,
  UserProfile,
  UserRole,
} from './types.ts';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export interface ApiClientConfig {
  baseUrl?: string;
  getToken: () => string | null;
}

export function createApiClient({ baseUrl = '', getToken }: ApiClientConfig) {
  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;

    if (!res.ok) {
      const msg = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
      throw new ApiError(msg, res.status, data?.details);
    }

    return data as T;
  }

  return {
    auth: {
      register: (input: {
        name: string;
        email: string;
        password: string;
        role: UserRole;
        phone?: string;
      }) => request<AuthResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(input) }),

      login: (input: { email: string; password: string }) =>
        request<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(input) }),

      logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

      me: () => request<{ user: UserProfile }>('/api/auth/me'),

      requestPasswordReset: (email: string) =>
        request<{ ok: boolean; message: string; devResetToken?: string }>(
          '/api/auth/password-reset/request',
          { method: 'POST', body: JSON.stringify({ email }) }
        ),

      confirmPasswordReset: (input: { email: string; token: string; newPassword: string }) =>
        request<{ ok: boolean; message: string }>('/api/auth/password-reset/confirm', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
    },

    profile: {
      update: (
        input: Partial<
          Pick<
            UserProfile,
            'name' | 'phone' | 'bio' | 'location' | 'avatarUrl' | 'role' | 'emailNotifications' | 'pushNotifications' | 'pushToken'
          >
        >
      ) => request<{ user: UserProfile }>('/api/profile', { method: 'PATCH', body: JSON.stringify(input) }),
    },

    listings: {
      list: (params?: { category?: ListingCategory | 'All'; search?: string }) => {
        const qs = new URLSearchParams();
        if (params?.category && params.category !== 'All') qs.set('category', params.category);
        if (params?.search) qs.set('search', params.search);
        const query = qs.toString();
        return request<{ listings: Listing[] }>(`/api/listings${query ? `?${query}` : ''}`);
      },
      get: (id: string) => request<{ listing: Listing; bookedSlotsByDate: Record<string, string[]> }>(`/api/listings/${encodeURIComponent(id)}`),
      create: (input: {
        title: string;
        subtitle: string;
        category: ListingCategory;
        description: string;
        location: string;
        priceCents: number;
        durationMinutes: number;
        capacity: number;
        highlights: string[];
        availableSlots: string[];
      }) => request<{ listing: Listing }>('/api/listings', { method: 'POST', body: JSON.stringify(input) }),
      update: (id: string, input: Partial<Listing>) =>
        request<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        }),
      remove: (id: string) =>
        request<{ ok: boolean }>(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },

    bookings: {
      list: () => request<{ bookings: Booking[] }>('/api/bookings'),
      get: (id: string) => request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(id)}`),
      create: (input: {
        listingId: string;
        date: string;
        timeSlot: string;
        guests: number;
        notes?: string;
        paymentProvider?: PaymentProvider;
      }) => request<{ booking: Booking }>('/api/bookings', { method: 'POST', body: JSON.stringify(input) }),
      reschedule: (id: string, input: { date: string; timeSlot: string }) =>
        request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(id)}/reschedule`, {
          method: 'PATCH',
          body: JSON.stringify(input),
        }),
      cancel: (id: string, reason?: string) =>
        request<{ booking: Booking; refunded: boolean }>(
          `/api/bookings/${encodeURIComponent(id)}/cancel`,
          { method: 'PATCH', body: JSON.stringify({ reason }) }
        ),
      complete: (id: string) =>
        request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(id)}/complete`, {
          method: 'PATCH',
        }),
    },

    payments: {
      createIntent: (input: { bookingId: string; provider: PaymentProvider }) =>
        request<PaymentIntentResponse>('/api/payments/create-intent', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      confirm: (input: {
        bookingId: string;
        paymentIntentId: string;
        provider: PaymentProvider;
        cardNumber: string;
        expiry: string;
        cvc: string;
        cardholderName: string;
      }) =>
        request<{ booking: Booking; invoice: Invoice }>('/api/payments/confirm', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      refund: (bookingId: string) =>
        request<{ booking: Booking; invoice: Invoice }>('/api/payments/refund', {
          method: 'POST',
          body: JSON.stringify({ bookingId }),
        }),
      getInvoice: (bookingId: string) =>
        request<{ invoice: Invoice }>(`/api/bookings/${encodeURIComponent(bookingId)}/invoice`),
    },

    messages: {
      list: (bookingId: string) =>
        request<{ messages: ChatMessage[] }>(`/api/bookings/${encodeURIComponent(bookingId)}/messages`),
      send: (bookingId: string, body: string) =>
        request<{ message: ChatMessage }>(`/api/bookings/${encodeURIComponent(bookingId)}/messages`, {
          method: 'POST',
          body: JSON.stringify({ body }),
        }),
    },

    notifications: {
      list: () => request<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
      markRead: (id: string) =>
        request<{ notification: NotificationItem }>(`/api/notifications/${encodeURIComponent(id)}/read`, {
          method: 'PATCH',
        }),
      markAllRead: () =>
        request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
    },

    disputes: {
      open: (bookingId: string, reason: string) =>
        request<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(bookingId)}/dispute`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),
    },

    admin: {
      getMetrics: () => request<{ metrics: AdminMetrics }>('/api/admin/metrics'),
      listUsers: () => request<{ users: UserProfile[] }>('/api/admin/users'),
      updateUserRole: (userId: string, role: UserRole) =>
        request<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
          method: 'PATCH',
          body: JSON.stringify({ role }),
        }),
      listListings: () => request<{ listings: Listing[] }>('/api/admin/listings'),
      toggleListing: (listingId: string, isActive: boolean) =>
        request<{ listing: Listing }>(`/api/admin/listings/${encodeURIComponent(listingId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive }),
        }),
      listBookings: () => request<{ bookings: Booking[] }>('/api/admin/bookings'),
      resolveDispute: (bookingId: string, action: 'resolve_keep' | 'resolve_refund', note?: string) =>
        request<{ booking: Booking; disputeStatus: DisputeStatus }>(
          `/api/admin/bookings/${encodeURIComponent(bookingId)}/resolve-dispute`,
          {
            method: 'PATCH',
            body: JSON.stringify({ action, note }),
          }
        ),
    },
  };
}
