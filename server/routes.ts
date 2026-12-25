import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import {
  consumeSseTicket,
  generateResetToken,
  hashPassword,
  hashResetToken,
  issueSseTicket,
  requireAuth,
  requireRole,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
} from './auth.ts';
import { loadStore, saveStore, toPublicUser } from './db.ts';
import { dispatchNotification } from './notifications.ts';
import {
  createSandboxPaymentIntent,
  generateInvoiceForBooking,
  validateSandboxCard,
  verifyRazorpayWebhookSignature,
  verifyStripeWebhookSignature,
} from './payments.ts';
import { emitToUsers, registerSseClient } from './realtime.ts';
import {
  adminResolveDisputeSchema,
  adminUpdateUserSchema,
  cancelBookingSchema,
  confirmPaymentSchema,
  createBookingSchema,
  createListingSchema,
  createPaymentIntentSchema,
  loginSchema,
  openDisputeSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  refundPaymentSchema,
  registerSchema,
  rescheduleBookingSchema,
  sendMessageSchema,
  updateListingSchema,
  updateProfileSchema,
} from './validation.ts';

export const apiRouter = express.Router();

function formatZodError(err: { issues: Array<{ path: PropertyKey[]; message: string }> }): string {
  const first = err.issues[0];
  if (!first) return 'Invalid request input.';
  return first.message;
}

function canAccessBooking(userId: string, booking: { customerId: string; providerId: string }): boolean {
  return booking.customerId === userId || booking.providerId === userId;
}

// Health check
apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'cova-api', timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Authentication & Password Reset
// ---------------------------------------------------------------------------

apiRouter.post('/auth/register', (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }

  const store = loadStore();
  if (store.users.some((u) => u.email === parsed.data.email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userRecord = {
    id: `usr_${crypto.randomBytes(6).toString('hex')}`,
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    name: parsed.data.name,
    role: parsed.data.role,
    phone: parsed.data.phone || '',
    bio: '',
    location: 'San Francisco, CA',
    avatarUrl: '',
    emailNotifications: true,
    pushNotifications: true,
    createdAt: new Date().toISOString(),
  };

  store.users.push(userRecord);
  saveStore(store);

  const token = signSessionToken({ id: userRecord.id, role: userRecord.role, email: userRecord.email });
  res.status(201).json({ token, user: toPublicUser(userRecord) });
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken({ id: user.id, role: user.role, email: user.email });
  res.json({ token, user: toPublicUser(user) });
});

apiRouter.post('/auth/logout', requireAuth, (req: Request, res: Response) => {
  if (req.auth?.jti) {
    revokeSessionToken(req.auth.jti);
  }
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

apiRouter.post('/auth/password-reset/request', (req: Request, res: Response) => {
  const parsed = passwordResetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  let devResetToken: string | undefined;

  if (user) {
    const rawToken = generateResetToken();
    store.passwordResets.push({
      id: `rst_${crypto.randomBytes(6).toString('hex')}`,
      userId: user.id,
      tokenHash: hashResetToken(rawToken),
      expiresAt: Date.now() + 1000 * 60 * 30, // 30 minutes
      usedAt: null,
    });
    saveStore(store);

    if (process.env.NODE_ENV !== 'production') {
      devResetToken = rawToken;
    }
    console.info(`[auth] password reset token generated for ${user.email}`);
  }

  res.json({
    ok: true,
    message: 'If an account matches that email, a reset token has been sent.',
    ...(devResetToken ? { devResetToken } : {}),
  });
});

apiRouter.post('/auth/password-reset/confirm', (req: Request, res: Response) => {
  const parsed = passwordResetConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  if (!user) {
    res.status(400).json({ error: 'Invalid or expired reset token.' });
    return;
  }

  const tokenHash = hashResetToken(parsed.data.token);
  const record = store.passwordResets.find(
    (r) => r.userId === user.id && r.tokenHash === tokenHash && !r.usedAt && Date.now() < r.expiresAt
  );
  if (!record) {
    res.status(400).json({ error: 'Invalid or expired reset token.' });
    return;
  }

  record.usedAt = Date.now();
  user.passwordHash = hashPassword(parsed.data.newPassword);
  saveStore(store);

  res.json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
});

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

apiRouter.patch('/profile', requireAuth, (req: Request, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const user = store.users.find((u) => u.id === req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  if (parsed.data.name !== undefined) user.name = parsed.data.name;
  if (parsed.data.phone !== undefined) user.phone = parsed.data.phone;
  if (parsed.data.bio !== undefined) user.bio = parsed.data.bio;
  if (parsed.data.location !== undefined) user.location = parsed.data.location;
  if (parsed.data.avatarUrl !== undefined) user.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.role !== undefined) user.role = parsed.data.role;
  if (parsed.data.pushToken !== undefined) user.pushToken = parsed.data.pushToken;
  if (parsed.data.emailNotifications !== undefined) user.emailNotifications = parsed.data.emailNotifications;
  if (parsed.data.pushNotifications !== undefined) user.pushNotifications = parsed.data.pushNotifications;

  // Keep denormalized names aligned on listings & bookings
  for (const l of store.listings) {
    if (l.providerId === user.id) {
      l.providerName = user.name;
      l.providerAvatar = user.avatarUrl;
    }
  }
  for (const b of store.bookings) {
    if (b.customerId === user.id) b.customerName = user.name;
    if (b.providerId === user.id) b.providerName = user.name;
  }

  saveStore(store);
  res.json({ user: toPublicUser(user) });
});

// ---------------------------------------------------------------------------
// SSE Real-Time Stream (Chat + Notifications)
// ---------------------------------------------------------------------------

apiRouter.post('/events/ticket', requireAuth, (req: Request, res: Response) => {
  const ticket = issueSseTicket(req.auth!.sub);
  res.json({ ticket });
});

apiRouter.get('/events', (req: Request, res: Response) => {
  const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  const userId = consumeSseTicket(ticket);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired stream ticket.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  registerSseClient(userId, res);
});

// ---------------------------------------------------------------------------
// Listings
// ---------------------------------------------------------------------------

apiRouter.get('/listings', (req: Request, res: Response) => {
  const store = loadStore();
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const filtered = store.listings.filter((item) => {
    if (!item.isActive) return false;
    if (category && category !== 'All' && item.category !== category) return false;
    if (search) {
      const hay = `${item.title} ${item.subtitle} ${item.category} ${item.location} ${item.providerName}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  res.json({ listings: filtered });
});

apiRouter.get('/listings/:id', (req: Request, res: Response) => {
  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }

  const bookedSlotsByDate: Record<string, string[]> = {};
  for (const b of store.bookings) {
    if (b.listingId === listing.id && b.status !== 'cancelled') {
      if (!bookedSlotsByDate[b.date]) bookedSlotsByDate[b.date] = [];
      bookedSlotsByDate[b.date].push(b.timeSlot);
    }
  }

  res.json({ listing, bookedSlotsByDate });
});

apiRouter.post('/listings', requireAuth, requireRole('provider'), (req: Request, res: Response) => {
  const parsed = createListingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }

  const store = loadStore();
  const provider = store.users.find((u) => u.id === req.auth!.sub);
  if (!provider) {
    res.status(404).json({ error: 'Provider account not found.' });
    return;
  }

  const listing = {
    id: `lst_${crypto.randomBytes(6).toString('hex')}`,
    providerId: provider.id,
    providerName: provider.name,
    providerAvatar: provider.avatarUrl,
    ...parsed.data,
    currency: 'USD' as const,
    rating: 5.0,
    reviewCount: 0,
    imageUrl: null,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  store.listings.unshift(listing);
  saveStore(store);
  res.status(201).json({ listing });
});

apiRouter.patch('/listings/:id', requireAuth, requireRole('provider'), (req: Request, res: Response) => {
  const parsed = updateListingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  if (listing.providerId !== req.auth!.sub) {
    res.status(403).json({ error: 'You can only edit your own listings.' });
    return;
  }

  Object.assign(listing, parsed.data);
  saveStore(store);
  res.json({ listing });
});

apiRouter.delete('/listings/:id', requireAuth, requireRole('provider'), (req: Request, res: Response) => {
  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  if (listing.providerId !== req.auth!.sub) {
    res.status(403).json({ error: 'You can only remove your own listings.' });
    return;
  }

  listing.isActive = false;
  saveStore(store);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Bookings
// ---------------------------------------------------------------------------

apiRouter.get('/bookings', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const userId = req.auth!.sub;
  const bookings = store.bookings
    .filter((b) => canAccessBooking(userId, b))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({ bookings });
});

apiRouter.get('/bookings/:id', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You do not have access to this booking.' });
    return;
  }
  res.json({ booking });
});

apiRouter.post('/bookings', requireAuth, (req: Request, res: Response) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }

  const store = loadStore();
  const customer = store.users.find((u) => u.id === req.auth!.sub);
  const listing = store.listings.find((l) => l.id === parsed.data.listingId && l.isActive);
  if (!customer || !listing) {
    res.status(404).json({ error: 'Selected service listing is unavailable.' });
    return;
  }
  if (parsed.data.guests > listing.capacity) {
    res.status(400).json({ error: `Maximum capacity for this listing is ${listing.capacity} guests.` });
    return;
  }
  if (!listing.availableSlots.includes(parsed.data.timeSlot)) {
    res.status(400).json({ error: 'Selected time slot is not offered for this listing.' });
    return;
  }

  const conflict = store.bookings.some(
    (b) =>
      b.listingId === listing.id &&
      b.date === parsed.data.date &&
      b.timeSlot === parsed.data.timeSlot &&
      b.status !== 'cancelled'
  );
  if (conflict) {
    res.status(409).json({ error: 'That date and time slot is already reserved. Please pick another slot.' });
    return;
  }

  const subtotalCents = listing.priceCents;
  const serviceFeeCents = Math.round(subtotalCents * 0.08);
  const totalCents = subtotalCents + serviceFeeCents;
  const now = new Date().toISOString();
  const referenceCode = `CV-${Math.floor(1000 + Math.random() * 9000)}`;

  const booking = {
    id: `bkg_${crypto.randomBytes(6).toString('hex')}`,
    referenceCode,
    listingId: listing.id,
    listingTitle: listing.title,
    listingCategory: listing.category,
    listingImageUrl: listing.imageUrl,
    listingLocation: listing.location,
    customerId: customer.id,
    customerName: customer.name,
    providerId: listing.providerId,
    providerName: listing.providerName,
    date: parsed.data.date,
    timeSlot: parsed.data.timeSlot,
    durationMinutes: listing.durationMinutes,
    guests: parsed.data.guests,
    notes: parsed.data.notes || '',
    subtotalCents,
    serviceFeeCents,
    totalCents,
    currency: 'USD' as const,
    status: 'pending_payment' as const,
    paymentStatus: 'pending' as const,
    paymentProvider: parsed.data.paymentProvider,
    paymentIntentId: null,
    last4: null,
    invoiceId: null,
    createdAt: now,
    updatedAt: now,
  };

  store.bookings.unshift(booking);
  saveStore(store);

  emitToUsers([customer.id, listing.providerId], 'booking_updated', booking);
  dispatchNotification({
    userId: listing.providerId,
    type: 'booking_created',
    title: `New booking hold · ${referenceCode}`,
    body: `${customer.name} requested ${listing.title} for ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id,
  });

  res.status(201).json({ booking });
});

apiRouter.patch('/bookings/:id/reschedule', requireAuth, (req: Request, res: Response) => {
  const parsed = rescheduleBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You cannot reschedule this booking.' });
    return;
  }
  if (booking.status === 'cancelled' || booking.status === 'completed') {
    res.status(400).json({ error: 'Cancelled or completed bookings cannot be rescheduled.' });
    return;
  }

  const conflict = store.bookings.some(
    (b) =>
      b.id !== booking.id &&
      b.listingId === booking.listingId &&
      b.date === parsed.data.date &&
      b.timeSlot === parsed.data.timeSlot &&
      b.status !== 'cancelled'
  );
  if (conflict) {
    res.status(409).json({ error: 'That slot is already reserved. Please pick another time.' });
    return;
  }

  booking.date = parsed.data.date;
  booking.timeSlot = parsed.data.timeSlot;
  booking.updatedAt = new Date().toISOString();

  const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : undefined;
  if (invoice) {
    invoice.scheduledDate = booking.date;
    invoice.scheduledTime = booking.timeSlot;
  }

  saveStore(store);

  const otherPartyId = req.auth!.sub === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  dispatchNotification({
    userId: otherPartyId,
    type: 'booking_rescheduled',
    title: `Booking rescheduled · ${booking.referenceCode}`,
    body: `${booking.listingTitle} moved to ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id,
  });

  res.json({ booking });
});

apiRouter.patch('/bookings/:id/cancel', requireAuth, (req: Request, res: Response) => {
  const parsed = cancelBookingSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You cannot cancel this booking.' });
    return;
  }
  if (booking.status === 'cancelled') {
    res.json({ booking, refunded: booking.paymentStatus === 'refunded' });
    return;
  }

  let refunded = false;
  if (booking.paymentStatus === 'paid') {
    booking.paymentStatus = 'refunded';
    refunded = true;
    const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : undefined;
    if (invoice) {
      invoice.status = 'refunded';
      invoice.refundedAt = new Date().toISOString();
    }
  }

  booking.status = 'cancelled';
  booking.updatedAt = new Date().toISOString();
  saveStore(store);

  const otherPartyId = req.auth!.sub === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  dispatchNotification({
    userId: otherPartyId,
    type: 'booking_cancelled',
    title: `Booking cancelled · ${booking.referenceCode}`,
    body: `${booking.listingTitle} on ${booking.date} was cancelled${refunded ? ' and refunded' : ''}.`,
    bookingId: booking.id,
  });

  res.json({ booking, refunded });
});

apiRouter.patch('/bookings/:id/complete', requireAuth, requireRole('provider'), (req: Request, res: Response) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.providerId !== req.auth!.sub) {
    res.status(403).json({ error: 'Only the listing provider can complete this booking.' });
    return;
  }
  booking.status = 'completed';
  booking.updatedAt = new Date().toISOString();
  saveStore(store);
  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  res.json({ booking });
});

// ---------------------------------------------------------------------------
// Payments (Sandbox / Test Mode) & Invoices
// ---------------------------------------------------------------------------

apiRouter.post('/payments/create-intent', requireAuth, (req: Request, res: Response) => {
  const parsed = createPaymentIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.customerId !== req.auth!.sub) {
    res.status(403).json({ error: 'Only the booking customer can initiate payment.' });
    return;
  }
  if (booking.paymentStatus === 'paid') {
    res.status(400).json({ error: 'This booking is already paid.' });
    return;
  }
  if (booking.status === 'cancelled') {
    res.status(400).json({ error: 'Cannot pay for a cancelled booking.' });
    return;
  }

  const intent = createSandboxPaymentIntent(booking, parsed.data.provider);
  booking.paymentProvider = parsed.data.provider;
  booking.paymentIntentId = intent.paymentIntentId;
  booking.updatedAt = new Date().toISOString();
  saveStore(store);

  res.json(intent);
});

apiRouter.post('/payments/confirm', requireAuth, (req: Request, res: Response) => {
  const parsed = confirmPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  const customer = store.users.find((u) => u.id === req.auth!.sub);
  if (!booking || !customer) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.customerId !== customer.id) {
    res.status(403).json({ error: 'Only the booking customer can confirm payment.' });
    return;
  }
  if (booking.paymentIntentId !== parsed.data.paymentIntentId) {
    res.status(400).json({ error: 'Payment intent mismatch. Please retry checkout.' });
    return;
  }

  const cardCheck = validateSandboxCard(parsed.data.cardNumber, parsed.data.expiry);
  if (!cardCheck.ok) {
    booking.paymentStatus = 'failed';
    booking.updatedAt = new Date().toISOString();
    saveStore(store);
    res.status(402).json({ error: cardCheck.error || 'Card declined in sandbox mode.' });
    return;
  }

  booking.paymentStatus = 'paid';
  booking.status = 'confirmed';
  booking.paymentProvider = parsed.data.provider;
  booking.last4 = cardCheck.last4;
  booking.updatedAt = new Date().toISOString();

  const invoice = generateInvoiceForBooking(booking, customer.email, parsed.data.paymentIntentId, cardCheck.last4);
  booking.invoiceId = invoice.id;
  store.invoices.unshift(invoice);
  saveStore(store);

  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  dispatchNotification({
    userId: booking.customerId,
    type: 'payment_paid',
    title: `Receipt ready · ${invoice.invoiceNumber}`,
    body: `Sandbox payment of $${(booking.totalCents / 100).toFixed(2)} confirmed for ${booking.listingTitle}.`,
    bookingId: booking.id,
  });
  dispatchNotification({
    userId: booking.providerId,
    type: 'booking_confirmed',
    title: `Payment received · ${booking.referenceCode}`,
    body: `${customer.name} confirmed ${booking.listingTitle} for ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id,
  });

  res.json({ booking, invoice });
});

apiRouter.post('/payments/refund', requireAuth, (req: Request, res: Response) => {
  const parsed = refundPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'Not authorized to refund this booking.' });
    return;
  }
  if (booking.paymentStatus !== 'paid') {
    res.status(400).json({ error: 'Only paid bookings can be refunded.' });
    return;
  }

  booking.paymentStatus = 'refunded';
  booking.status = 'cancelled';
  booking.updatedAt = new Date().toISOString();

  const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : undefined;
  if (invoice) {
    invoice.status = 'refunded';
    invoice.refundedAt = new Date().toISOString();
  }
  saveStore(store);

  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  dispatchNotification({
    userId: booking.customerId,
    type: 'payment_refunded',
    title: `Refund processed · ${booking.referenceCode}`,
    body: `$${(booking.totalCents / 100).toFixed(2)} refunded in sandbox mode.`,
    bookingId: booking.id,
  });

  res.json({ booking, invoice });
});

apiRouter.get('/bookings/:id/invoice', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You cannot view this invoice.' });
    return;
  }
  const invoice = store.invoices.find((i) => i.bookingId === booking.id);
  if (!invoice) {
    res.status(404).json({ error: 'Invoice is issued once payment completes.' });
    return;
  }
  res.json({ invoice });
});

// ---------------------------------------------------------------------------
// Payment Webhook Signature Verification Endpoints
// ---------------------------------------------------------------------------

apiRouter.post('/webhooks/stripe', (req: Request, res: Response) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!secret) {
    res.status(501).json({
      error: 'STRIPE_WEBHOOK_SECRET is not configured. Set it in your environment to enable live Stripe webhook processing.',
    });
    return;
  }

  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const signature = req.header('stripe-signature');
  if (!verifyStripeWebhookSignature(rawBody, signature, secret)) {
    res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
    return;
  }

  // Handle verified Stripe event types (payment_intent.succeeded, charge.refunded)
  res.json({ received: true });
});

apiRouter.post('/webhooks/razorpay', (req: Request, res: Response) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret) {
    res.status(501).json({
      error: 'RAZORPAY_WEBHOOK_SECRET is not configured. Set it in your environment to enable live Razorpay webhook processing.',
    });
    return;
  }

  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const signature = req.header('x-razorpay-signature');
  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
    return;
  }

  // Handle verified Razorpay event types (payment.captured, refund.processed)
  res.json({ received: true });
});

// ---------------------------------------------------------------------------
// Real-Time Booking Chat Messages
// ---------------------------------------------------------------------------

apiRouter.get('/bookings/:id/messages', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You cannot access messages for this booking.' });
    return;
  }
  const messages = store.messages
    .filter((m) => m.bookingId === booking.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  res.json({ messages });
});

apiRouter.post('/bookings/:id/messages', requireAuth, (req: Request, res: Response) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  const sender = store.users.find((u) => u.id === req.auth!.sub);
  if (!booking || !sender) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(sender.id, booking)) {
    res.status(403).json({ error: 'You cannot send messages in this booking.' });
    return;
  }

  const message = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    bookingId: booking.id,
    senderId: sender.id,
    senderName: sender.name,
    senderRole: sender.role,
    body: parsed.data.body,
    createdAt: new Date().toISOString(),
  };

  store.messages.push(message);
  saveStore(store);

  const recipientId = sender.id === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], 'message', message);

  dispatchNotification({
    userId: recipientId,
    type: 'message_received',
    title: `Message from ${sender.name}`,
    body: `${booking.referenceCode}: ${message.body.slice(0, 90)}`,
    bookingId: booking.id,
  });

  res.status(201).json({ message });
});

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

apiRouter.get('/notifications', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const list = store.notifications
    .filter((n) => n.userId === req.auth!.sub)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);

  res.json({
    notifications: list,
    unreadCount: list.filter((n) => !n.read).length,
  });
});

apiRouter.patch('/notifications/:id/read', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  const item = store.notifications.find((n) => n.id === req.params.id && n.userId === req.auth!.sub);
  if (!item) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  item.read = true;
  saveStore(store);
  res.json({ notification: item });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: Request, res: Response) => {
  const store = loadStore();
  for (const n of store.notifications) {
    if (n.userId === req.auth!.sub) n.read = true;
  }
  saveStore(store);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Disputes (Customer / Provider opens; Admin resolves)
// ---------------------------------------------------------------------------

apiRouter.post('/bookings/:id/dispute', requireAuth, (req: Request, res: Response) => {
  const parsed = openDisputeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (!canAccessBooking(req.auth!.sub, booking)) {
    res.status(403).json({ error: 'You cannot open a dispute on this booking.' });
    return;
  }

  booking.disputeStatus = 'open';
  booking.disputeReason = parsed.data.reason;
  booking.updatedAt = new Date().toISOString();
  saveStore(store);

  emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);
  res.json({ booking });
});

// ---------------------------------------------------------------------------
// Admin Panel API (strictly protected by admin role)
// ---------------------------------------------------------------------------

apiRouter.get('/admin/metrics', requireAuth, requireRole('admin'), (_req: Request, res: Response) => {
  const store = loadStore();
  const metrics = {
    totalUsers: store.users.length,
    customers: store.users.filter((u) => u.role === 'customer').length,
    providers: store.users.filter((u) => u.role === 'provider').length,
    activeListings: store.listings.filter((l) => l.isActive).length,
    totalBookings: store.bookings.length,
    confirmedBookings: store.bookings.filter((b) => b.status === 'confirmed' || b.status === 'completed').length,
    grossVolumeCents: store.bookings
      .filter((b) => b.paymentStatus === 'paid')
      .reduce((sum, b) => sum + b.totalCents, 0),
    openDisputes: store.bookings.filter((b) => b.disputeStatus === 'open').length,
    refundedCount: store.bookings.filter((b) => b.paymentStatus === 'refunded').length,
  };
  res.json({ metrics });
});

apiRouter.get('/admin/users', requireAuth, requireRole('admin'), (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({ users: store.users.map(toPublicUser) });
});

apiRouter.patch('/admin/users/:id/role', requireAuth, requireRole('admin'), (req: Request, res: Response) => {
  const parsed = adminUpdateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const target = store.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  target.role = parsed.data.role;
  saveStore(store);
  res.json({ user: toPublicUser(target) });
});

apiRouter.get('/admin/listings', requireAuth, requireRole('admin'), (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({ listings: store.listings });
});

apiRouter.patch('/admin/listings/:id', requireAuth, requireRole('admin'), (req: Request, res: Response) => {
  const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : undefined;
  if (isActive === undefined) {
    res.status(400).json({ error: 'Provide boolean isActive flag.' });
    return;
  }
  const store = loadStore();
  const listing = store.listings.find((l) => l.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  listing.isActive = isActive;
  saveStore(store);
  res.json({ listing });
});

apiRouter.get('/admin/bookings', requireAuth, requireRole('admin'), (_req: Request, res: Response) => {
  const store = loadStore();
  const bookings = [...store.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ bookings });
});

apiRouter.patch(
  '/admin/bookings/:id/resolve-dispute',
  requireAuth,
  requireRole('admin'),
  (req: Request, res: Response) => {
    const parsed = adminResolveDisputeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const store = loadStore();
    const booking = store.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    booking.disputeStatus = 'resolved';
    if (parsed.data.action === 'resolve_refund' && booking.paymentStatus === 'paid') {
      booking.paymentStatus = 'refunded';
      booking.status = 'cancelled';
      const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : undefined;
      if (invoice) {
        invoice.status = 'refunded';
        invoice.refundedAt = new Date().toISOString();
      }
      dispatchNotification({
        userId: booking.customerId,
        type: 'payment_refunded',
        title: `Dispute resolved & refunded · ${booking.referenceCode}`,
        body: parsed.data.note || `Admin issued a sandbox refund for ${booking.listingTitle}.`,
        bookingId: booking.id,
      });
    } else {
      dispatchNotification({
        userId: booking.customerId,
        type: 'booking_confirmed',
        title: `Dispute resolved · ${booking.referenceCode}`,
        body: parsed.data.note || `Admin reviewed and closed your dispute on ${booking.listingTitle}.`,
        bookingId: booking.id,
      });
    }

    booking.updatedAt = new Date().toISOString();
    saveStore(store);
    emitToUsers([booking.customerId, booking.providerId], 'booking_updated', booking);

    res.json({ booking, disputeStatus: booking.disputeStatus });
  }
);
