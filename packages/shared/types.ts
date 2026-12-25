export type UserRole = 'customer' | 'provider' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone: string;
  bio: string;
  location: string;
  avatarUrl: string;
  pushToken?: string;
  emailNotifications: boolean;
  pushNotifications: boolean;
  createdAt: string;
}

export type ListingCategory =
  | 'Studio'
  | 'Wellness'
  | 'Culinary'
  | 'Design'
  | 'Fitness'
  | 'Audio';

export interface Listing {
  id: string;
  providerId: string;
  providerName: string;
  providerAvatar: string;
  title: string;
  subtitle: string;
  category: ListingCategory;
  description: string;
  location: string;
  priceCents: number;
  currency: 'USD';
  durationMinutes: number;
  capacity: number;
  rating: number;
  reviewCount: number;
  imageUrl: string | null;
  highlights: string[];
  availableSlots: string[];
  isActive: boolean;
  createdAt: string;
}

export type BookingStatus = 'pending_payment' | 'confirmed' | 'completed' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'failed';
export type PaymentProvider = 'stripe_sandbox' | 'razorpay_sandbox';
export type DisputeStatus = 'none' | 'open' | 'resolved';

export interface Booking {
  id: string;
  referenceCode: string;
  listingId: string;
  listingTitle: string;
  listingCategory: ListingCategory;
  listingImageUrl: string | null;
  listingLocation: string;
  customerId: string;
  customerName: string;
  providerId: string;
  providerName: string;
  date: string; // YYYY-MM-DD
  timeSlot: string; // HH:mm
  durationMinutes: number;
  guests: number;
  notes: string;
  subtotalCents: number;
  serviceFeeCents: number;
  totalCents: number;
  currency: 'USD';
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProvider;
  paymentIntentId: string | null;
  last4: string | null;
  invoiceId: string | null;
  disputeStatus?: DisputeStatus;
  disputeReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminMetrics {
  totalUsers: number;
  customers: number;
  providers: number;
  activeListings: number;
  totalBookings: number;
  confirmedBookings: number;
  grossVolumeCents: number;
  openDisputes: number;
  refundedCount: number;
}

export interface InvoiceLineItem {
  label: string;
  quantity: number;
  unitCents: number;
  totalCents: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  bookingId: string;
  bookingReference: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  providerName: string;
  listingTitle: string;
  scheduledDate: string;
  scheduledTime: string;
  status: PaymentStatus;
  paymentProvider: PaymentProvider;
  paymentRef: string;
  last4: string;
  items: InvoiceLineItem[];
  subtotalCents: number;
  serviceFeeCents: number;
  totalCents: number;
  currency: 'USD';
  issuedAt: string;
  paidAt: string | null;
  refundedAt: string | null;
}

export interface ChatMessage {
  id: string;
  bookingId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export type NotificationType =
  | 'booking_created'
  | 'booking_confirmed'
  | 'booking_rescheduled'
  | 'booking_cancelled'
  | 'payment_paid'
  | 'payment_refunded'
  | 'message_received';

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  bookingId?: string;
  read: boolean;
  channels: {
    inApp: boolean;
    emailQueued: boolean;
    pushQueued: boolean;
  };
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface PaymentIntentResponse {
  paymentIntentId: string;
  provider: PaymentProvider;
  amountCents: number;
  currency: 'USD';
  clientSecret: string;
  sandboxHint: string;
}
