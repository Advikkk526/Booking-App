import { z } from 'zod';

const safeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      if (val === '') return true;
      if (val.startsWith('/src/assets/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'URL must be http(s) or a valid local asset path.' }
  );

export const userRoleSchema = z.enum(['customer', 'provider', 'admin']);
export const registerRoleSchema = z.enum(['customer', 'provider']);
export const listingCategorySchema = z.enum([
  'Studio',
  'Wellness',
  'Culinary',
  'Design',
  'Fitness',
  'Audio',
]);
export const paymentProviderSchema = z.enum(['stripe_sandbox', 'razorpay_sandbox']);

export const adminUpdateUserSchema = z.object({
  role: userRoleSchema,
});

export const adminResolveDisputeSchema = z.object({
  action: z.enum(['resolve_keep', 'resolve_refund']),
  note: z.string().trim().max(240).optional(),
});

export const openDisputeSchema = z.object({
  reason: z.string().trim().min(5, 'Please briefly describe the issue.').max(240),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  role: registerRoleSchema.default('customer'),
  phone: z.string().trim().max(30).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(120).transform((v) => v.toLowerCase()),
});

export const passwordResetConfirmSchema = z.object({
  email: z.string().trim().email().max(120).transform((v) => v.toLowerCase()),
  token: z.string().trim().min(12, 'Reset token is invalid.').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(320).optional(),
  location: z.string().trim().max(100).optional(),
  avatarUrl: safeUrlSchema.optional(),
  role: registerRoleSchema.optional(),
  pushToken: z.string().trim().max(200).optional(),
  emailNotifications: z.boolean().optional(),
  pushNotifications: z.boolean().optional(),
});

export const createListingSchema = z.object({
  title: z.string().trim().min(3).max(90),
  subtitle: z.string().trim().min(3).max(140),
  category: listingCategorySchema,
  description: z.string().trim().min(15).max(1200),
  location: z.string().trim().min(2).max(100),
  priceCents: z.number().int().min(1000).max(5000000),
  durationMinutes: z.number().int().min(30).max(480),
  capacity: z.number().int().min(1).max(30),
  highlights: z.array(z.string().trim().min(2).max(60)).min(1).max(8),
  availableSlots: z
    .array(z.string().regex(/^\d{2}:\d{2}$/, 'Slots must use HH:mm format.'))
    .min(1)
    .max(12),
});

export const updateListingSchema = createListingSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createBookingSchema = z.object({
  listingId: z.string().trim().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.'),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, 'Time slot must use HH:mm format.'),
  guests: z.number().int().min(1).max(30),
  notes: z.string().trim().max(500).optional().default(''),
  paymentProvider: paymentProviderSchema.optional().default('stripe_sandbox'),
});

export const rescheduleBookingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.'),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, 'Time slot must use HH:mm format.'),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(240).optional(),
});

export const createPaymentIntentSchema = z.object({
  bookingId: z.string().trim().min(1),
  provider: paymentProviderSchema,
});

export const confirmPaymentSchema = z.object({
  bookingId: z.string().trim().min(1),
  paymentIntentId: z.string().trim().min(4),
  provider: paymentProviderSchema,
  cardNumber: z.string().trim().min(12).max(24),
  expiry: z.string().regex(/^\d{2}\/\d{2}$/, 'Use MM/YY format.'),
  cvc: z.string().regex(/^\d{3,4}$/, 'CVC must be 3 or 4 digits.'),
  cardholderName: z.string().trim().min(2).max(80),
});

export const refundPaymentSchema = z.object({
  bookingId: z.string().trim().min(1),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(1000),
});
