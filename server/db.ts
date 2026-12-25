import fs from 'node:fs';
import path from 'node:path';
import type {
  Booking,
  ChatMessage,
  Invoice,
  Listing,
  NotificationItem,
  UserProfile,
} from '../packages/shared/types.ts';
import { hashPassword } from './auth.ts';

export interface UserRecord extends UserProfile {
  passwordHash: string;
}

export interface PasswordResetRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: number;
  usedAt: number | null;
}

export interface StoreState {
  users: UserRecord[];
  passwordResets: PasswordResetRecord[];
  listings: Listing[];
  bookings: Booking[];
  invoices: Invoice[];
  messages: ChatMessage[];
  notifications: NotificationItem[];
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

let memoryStore: StoreState | null = null;

function formatDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function buildSeedData(): StoreState {
  const now = new Date().toISOString();
  const customerId = 'usr_customer_maya';
  const providerIdA = 'usr_provider_elena';
  const providerIdB = 'usr_provider_marcus';
  const adminId = 'usr_admin_cova';

  const users: UserRecord[] = [
    {
      id: adminId,
      email: 'admin@cova.example',
      passwordHash: hashPassword('CovaAdmin!2026'),
      name: 'Nadia Alvarez',
      role: 'admin',
      phone: '+1 (415) 555-0101',
      bio: 'Platform operations lead overseeing trust, payouts, and dispute resolution.',
      location: 'San Francisco, CA',
      avatarUrl: '',
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now,
    },
    {
      id: customerId,
      email: 'maya.patel@cova.example',
      passwordHash: hashPassword('CovaDemo!2026'),
      name: 'Maya Patel',
      role: 'customer',
      phone: '+1 (415) 555-0148',
      bio: 'Creative director booking daylight studios, wellness sessions, and client dining.',
      location: 'San Francisco, CA',
      avatarUrl: '',
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now,
    },
    {
      id: providerIdA,
      email: 'elena.roberts@cova.example',
      passwordHash: hashPassword('CovaHost!2026'),
      name: 'Elena Roberts',
      role: 'provider',
      phone: '+1 (415) 555-0182',
      bio: 'Architectural space host and studio manager for creative production & wellness suites.',
      location: 'Dogpatch, San Francisco',
      avatarUrl: '',
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now,
    },
    {
      id: providerIdB,
      email: 'marcus.chen@cova.example',
      passwordHash: hashPassword('CovaHost!2026'),
      name: 'Marcus Chen',
      role: 'provider',
      phone: '+1 (415) 555-0194',
      bio: 'Independent chef, movement coach, and interior consultant curating private sessions.',
      location: 'Hayes Valley, San Francisco',
      avatarUrl: '',
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now,
    },
  ];

  const listings: Listing[] = [
    {
      id: 'lst_daylight_cyclorama',
      providerId: providerIdA,
      providerName: 'Elena Roberts',
      providerAvatar: '',
      title: 'Northlight Cyclorama Loft',
      subtitle: 'Arched-window photo & film loft with 16ft ceilings',
      category: 'Studio',
      description:
        'A calm, south-and-west facing daylight loft built for editorial shoots, product lookbooks, and intimate creative workshops. Features a smooth 22ft cyclorama wall, oak styling stools, freight elevator access, and an espresso bar.',
      location: 'Dogpatch, SF',
      priceCents: 18500,
      currency: 'USD',
      durationMinutes: 120,
      capacity: 12,
      rating: 4.9,
      reviewCount: 48,
      imageUrl: '/src/assets/images/listing_photo_studio_1798179938347.jpg',
      highlights: ['22ft Cyclorama', 'Octabox & Stands', 'Freight Elevator', 'High-Speed Fiber'],
      availableSlots: ['09:00', '11:30', '14:00', '16:30'],
      isActive: true,
      createdAt: now,
    },
    {
      id: 'lst_restorative_bodywork',
      providerId: providerIdA,
      providerName: 'Elena Roberts',
      providerAvatar: '',
      title: 'Stillness Bodywork Suite',
      subtitle: 'Private therapeutic massage & breathwork session',
      category: 'Wellness',
      description:
        'Tailored deep-tissue and myofascial release in a quiet sunlit suite finished in pale birch and raw linen. Each 75-minute appointment opens with a brief mobility consultation and finishes with herbal infusion.',
      location: 'Mission Dolores, SF',
      priceCents: 14500,
      currency: 'USD',
      durationMinutes: 75,
      capacity: 1,
      rating: 5.0,
      reviewCount: 62,
      imageUrl: '/src/assets/images/listing_massage_wellness_1798179938814.jpg',
      highlights: ['Organic Linens', 'Heated Table', 'Custom Oils', 'Quiet Garden View'],
      availableSlots: ['09:30', '11:00', '13:30', '15:30', '17:30'],
      isActive: true,
      createdAt: now,
    },
    {
      id: 'lst_seasonal_table',
      providerId: providerIdB,
      providerName: 'Marcus Chen',
      providerAvatar: '',
      title: 'Private Seasonal Tasting',
      subtitle: 'Four-course chef-hosted dinner at your table',
      category: 'Culinary',
      description:
        'An intimate multi-course meal sourced from Northern California farms and crafted in your kitchen. Menu adapts cleanly to dietary needs, with tableware styling, plating, and full kitchen cleanup included.',
      location: 'In-Home · Bay Area',
      priceCents: 32000,
      currency: 'USD',
      durationMinutes: 180,
      capacity: 8,
      rating: 4.9,
      reviewCount: 31,
      imageUrl: '/src/assets/images/listing_private_chef_1798179937571.jpg',
      highlights: ['4 Courses', 'Market Sourcing', 'Table Styling', 'Full Cleanup'],
      availableSlots: ['17:00', '18:30', '20:00'],
      isActive: true,
      createdAt: now,
    },
    {
      id: 'lst_architectural_consult',
      providerId: providerIdB,
      providerName: 'Marcus Chen',
      providerAvatar: '',
      title: 'Interior Material Consultation',
      subtitle: 'Floor plan review, lighting & finish palette workshop',
      category: 'Design',
      description:
        'Work one-on-one with a residential interior architect over physical stone, oak, linen, and brass hardware samples. Leave with a clear layout critique, finish schedule, and vendor sourcing list.',
      location: 'Hayes Valley, SF',
      priceCents: 21000,
      currency: 'USD',
      durationMinutes: 90,
      capacity: 4,
      rating: 4.8,
      reviewCount: 27,
      imageUrl: '/src/assets/images/listing_home_architect_1798179939694.jpg',
      highlights: ['Material Library', 'Plan Markup', 'Lighting Spec', 'Follow-up PDF'],
      availableSlots: ['10:00', '12:00', '14:30', '16:30'],
      isActive: true,
      createdAt: now,
    },
    {
      id: 'lst_strength_mobility',
      providerId: providerIdB,
      providerName: 'Marcus Chen',
      providerAvatar: '',
      title: 'Strength & Mobility Coaching',
      subtitle: 'Private kettlebell & joint resilience training',
      category: 'Fitness',
      description:
        'A focused one-on-one strength session inside a private minimalist movement studio. Emphasizes clean barbell and kettlebell mechanics, posture work, and sustainable conditioning.',
      location: 'Noe Valley, SF',
      priceCents: 11500,
      currency: 'USD',
      durationMinutes: 60,
      capacity: 2,
      rating: 4.9,
      reviewCount: 54,
      imageUrl: '/src/assets/images/listing_fitness_pt_1798179939544.jpg',
      highlights: ['Movement Screen', 'Private Studio', 'Custom Log', 'Recovery Towels'],
      availableSlots: ['07:30', '09:00', '12:30', '16:00', '18:00'],
      isActive: true,
      createdAt: now,
    },
    {
      id: 'lst_acoustic_podcast',
      providerId: providerIdA,
      providerName: 'Elena Roberts',
      providerAvatar: '',
      title: 'Chamber Audio & Podcast Room',
      subtitle: 'Acoustically treated 4-mic recording suite',
      category: 'Audio',
      description:
        'Broadcast-ready studio tuned for founder interviews, voiceovers, and remote live sessions. Includes four Shure dynamic mics, multi-track WAV stems, live monitoring, and optional video framing.',
      location: 'SoMa, SF',
      priceCents: 13000,
      currency: 'USD',
      durationMinutes: 90,
      capacity: 4,
      rating: 4.8,
      reviewCount: 19,
      imageUrl: null,
      highlights: ['4 Broadcast Mics', 'Multi-Track WAV', 'Echo Treated', 'Engineer Available'],
      availableSlots: ['09:00', '11:00', '13:30', '15:30', '17:30'],
      isActive: true,
      createdAt: now,
    },
  ];

  const upcomingDate1 = formatDateOffset(2);
  const upcomingDate2 = formatDateOffset(5);
  const pastDate1 = formatDateOffset(-6);

  const bookings: Booking[] = [
    {
      id: 'bkg_01',
      referenceCode: 'CV-4821',
      listingId: 'lst_daylight_cyclorama',
      listingTitle: 'Northlight Cyclorama Loft',
      listingCategory: 'Studio',
      listingImageUrl: '/src/assets/images/listing_photo_studio_1798179938347.jpg',
      listingLocation: 'Dogpatch, SF',
      customerId,
      customerName: 'Maya Patel',
      providerId: providerIdA,
      providerName: 'Elena Roberts',
      date: upcomingDate1,
      timeSlot: '11:30',
      durationMinutes: 120,
      guests: 4,
      notes: 'Shooting fall ceramic tableware collection — would love the seamless white sweep ready.',
      subtotalCents: 18500,
      serviceFeeCents: 1480,
      totalCents: 19980,
      currency: 'USD',
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentProvider: 'stripe_sandbox',
      paymentIntentId: 'pi_sandbox_cv4821',
      last4: '4242',
      invoiceId: 'inv_01',
      disputeStatus: 'none',
      disputeReason: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bkg_02',
      referenceCode: 'CV-4894',
      listingId: 'lst_seasonal_table',
      listingTitle: 'Private Seasonal Tasting',
      listingCategory: 'Culinary',
      listingImageUrl: '/src/assets/images/listing_private_chef_1798179937571.jpg',
      listingLocation: 'In-Home · Bay Area',
      customerId,
      customerName: 'Maya Patel',
      providerId: providerIdB,
      providerName: 'Marcus Chen',
      date: upcomingDate2,
      timeSlot: '18:30',
      durationMinutes: 180,
      guests: 6,
      notes: 'One pescatarian guest; celebrating a studio launch dinner.',
      subtotalCents: 32000,
      serviceFeeCents: 2560,
      totalCents: 34560,
      currency: 'USD',
      status: 'pending_payment',
      paymentStatus: 'pending',
      paymentProvider: 'razorpay_sandbox',
      paymentIntentId: null,
      last4: null,
      invoiceId: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'bkg_03',
      referenceCode: 'CV-4710',
      listingId: 'lst_restorative_bodywork',
      listingTitle: 'Stillness Bodywork Suite',
      listingCategory: 'Wellness',
      listingImageUrl: '/src/assets/images/listing_massage_wellness_1798179938814.jpg',
      listingLocation: 'Mission Dolores, SF',
      customerId,
      customerName: 'Maya Patel',
      providerId: providerIdA,
      providerName: 'Elena Roberts',
      date: pastDate1,
      timeSlot: '15:30',
      durationMinutes: 75,
      guests: 1,
      notes: 'Focus on shoulders and upper back.',
      subtotalCents: 14500,
      serviceFeeCents: 1160,
      totalCents: 15660,
      currency: 'USD',
      status: 'completed',
      paymentStatus: 'paid',
      paymentProvider: 'stripe_sandbox',
      paymentIntentId: 'pi_sandbox_cv4710',
      last4: '4242',
      invoiceId: 'inv_03',
      disputeStatus: 'open',
      disputeReason: 'Session started 20 minutes late; requesting partial review or refund.',
      createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
      updatedAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    },
  ];

  const invoices: Invoice[] = [
    {
      id: 'inv_01',
      invoiceNumber: 'INV-2026-0481',
      bookingId: 'bkg_01',
      bookingReference: 'CV-4821',
      customerId,
      customerName: 'Maya Patel',
      customerEmail: 'maya.patel@cova.example',
      providerName: 'Elena Roberts',
      listingTitle: 'Northlight Cyclorama Loft',
      scheduledDate: upcomingDate1,
      scheduledTime: '11:30',
      status: 'paid',
      paymentProvider: 'stripe_sandbox',
      paymentRef: 'pi_sandbox_cv4821',
      last4: '4242',
      items: [
        { label: 'Northlight Cyclorama Loft (2 hrs)', quantity: 1, unitCents: 18500, totalCents: 18500 },
        { label: 'Platform booking & protection fee (8%)', quantity: 1, unitCents: 1480, totalCents: 1480 },
      ],
      subtotalCents: 18500,
      serviceFeeCents: 1480,
      totalCents: 19980,
      currency: 'USD',
      issuedAt: now,
      paidAt: now,
      refundedAt: null,
    },
    {
      id: 'inv_03',
      invoiceNumber: 'INV-2026-0470',
      bookingId: 'bkg_03',
      bookingReference: 'CV-4710',
      customerId,
      customerName: 'Maya Patel',
      customerEmail: 'maya.patel@cova.example',
      providerName: 'Elena Roberts',
      listingTitle: 'Stillness Bodywork Suite',
      scheduledDate: pastDate1,
      scheduledTime: '15:30',
      status: 'paid',
      paymentProvider: 'stripe_sandbox',
      paymentRef: 'pi_sandbox_cv4710',
      last4: '4242',
      items: [
        { label: 'Stillness Bodywork Suite (75 min)', quantity: 1, unitCents: 14500, totalCents: 14500 },
        { label: 'Platform booking & protection fee (8%)', quantity: 1, unitCents: 1160, totalCents: 1160 },
      ],
      subtotalCents: 14500,
      serviceFeeCents: 1160,
      totalCents: 15660,
      currency: 'USD',
      issuedAt: new Date(Date.now() - 86400000 * 10).toISOString(),
      paidAt: new Date(Date.now() - 86400000 * 10).toISOString(),
      refundedAt: null,
    },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'msg_01',
      bookingId: 'bkg_01',
      senderId: customerId,
      senderName: 'Maya Patel',
      senderRole: 'customer',
      body: 'Hi Elena — we arrive around 11:15 with two light cases. Is the freight elevator open?',
      createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    },
    {
      id: 'msg_02',
      bookingId: 'bkg_01',
      senderId: providerIdA,
      senderName: 'Elena Roberts',
      senderRole: 'provider',
      body: 'Yes! I will leave the rear loading door code here the morning of your shoot, and the cyclorama sweep is already freshly painted.',
      createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      id: 'msg_03',
      bookingId: 'bkg_02',
      senderId: providerIdB,
      senderName: 'Marcus Chen',
      senderRole: 'provider',
      body: 'Happy to host your launch dinner. I drafted a spring tasting menu with roasted halibut for the pescatarian guest — complete checkout whenever ready to lock the date.',
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'ntf_01',
      userId: customerId,
      type: 'booking_confirmed',
      title: 'Booking confirmed · CV-4821',
      body: `Northlight Cyclorama Loft is reserved for ${upcomingDate1} at 11:30.`,
      bookingId: 'bkg_01',
      read: false,
      channels: { inApp: true, emailQueued: true, pushQueued: true },
      createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
    {
      id: 'ntf_02',
      userId: customerId,
      type: 'message_received',
      title: 'Message from Marcus Chen',
      body: 'New note regarding Private Seasonal Tasting (CV-4894).',
      bookingId: 'bkg_02',
      read: false,
      channels: { inApp: true, emailQueued: false, pushQueued: true },
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
    {
      id: 'ntf_03',
      userId: providerIdA,
      type: 'payment_paid',
      title: 'Sandbox payout logged · $199.80',
      body: 'Maya Patel paid invoice INV-2026-0481 for Northlight Cyclorama Loft.',
      bookingId: 'bkg_01',
      read: false,
      channels: { inApp: true, emailQueued: true, pushQueued: true },
      createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
  ];

  return {
    users,
    passwordResets: [],
    listings,
    bookings,
    invoices,
    messages,
    notifications,
  };
}

export function loadStore(): StoreState {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      memoryStore = JSON.parse(raw) as StoreState;
      return memoryStore;
    }
  } catch (err) {
    console.warn('Could not read store.json, reseeding clean data.', err);
  }
  const seeded = buildSeedData();
  saveStore(seeded);
  return seeded;
}

export function saveStore(state: StoreState): void {
  memoryStore = state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

export function resetAndSeedStore(): StoreState {
  const seeded = buildSeedData();
  saveStore(seeded);
  return seeded;
}

export function toPublicUser(user: UserRecord): UserProfile {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}
