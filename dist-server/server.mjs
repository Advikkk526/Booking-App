// server.ts
import "dotenv/config";
import express2 from "express";
import path2 from "node:path";

// server/db.ts
import fs from "node:fs";
import path from "node:path";

// server/auth.ts
import crypto from "node:crypto";
var SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16 ? process.env.SESSION_SECRET.trim() : crypto.randomBytes(32).toString("hex");
var TOKEN_TTL_MS = 1e3 * 60 * 60 * 24 * 7;
var revokedTokenIds = /* @__PURE__ */ new Set();
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
function hashResetToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function generateResetToken() {
  return crypto.randomBytes(24).toString("hex");
}
function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64url");
}
function base64UrlDecode(input) {
  return Buffer.from(input, "base64url").toString("utf8");
}
function sign(unsigned) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(unsigned).digest("base64url");
}
function signSessionToken(user) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(`${header}.${body}`);
  return `${header}.${body}.${signature}`;
}
function verifySessionToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = sign(`${header}.${body}`);
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    const actualBuf = Buffer.from(sig, "utf8");
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return null;
    }
    const payload = JSON.parse(base64UrlDecode(body));
    if (!payload.sub || !payload.exp || !payload.jti) return null;
    if (Date.now() > payload.exp) return null;
    if (revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}
function revokeSessionToken(jti) {
  revokedTokenIds.add(jti);
}
var sseTickets = /* @__PURE__ */ new Map();
function issueSseTicket(userId) {
  const ticket = crypto.randomBytes(24).toString("hex");
  sseTickets.set(ticket, { userId, exp: Date.now() + 6e4 });
  return ticket;
}
function consumeSseTicket(ticket) {
  const record = sseTickets.get(ticket);
  if (!record) return null;
  sseTickets.delete(ticket);
  if (Date.now() > record.exp) return null;
  return record.userId;
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
    return;
  }
  req.auth = payload;
  next();
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({
        error: `Access denied. Requires ${roles.join(" or ")} account role.`
      });
      return;
    }
    next();
  };
}

// server/db.ts
var DATA_DIR = path.resolve(process.cwd(), "server", "data");
var STORE_PATH = path.join(DATA_DIR, "store.json");
var memoryStore = null;
function formatDateOffset(days) {
  const d = /* @__PURE__ */ new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function buildSeedData() {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const customerId = "usr_customer_maya";
  const providerIdA = "usr_provider_elena";
  const providerIdB = "usr_provider_marcus";
  const adminId = "usr_admin_cova";
  const users = [
    {
      id: adminId,
      email: "admin@cova.example",
      passwordHash: hashPassword("CovaAdmin!2026"),
      name: "Nadia Alvarez",
      role: "admin",
      phone: "+1 (415) 555-0101",
      bio: "Platform operations lead overseeing trust, payouts, and dispute resolution.",
      location: "San Francisco, CA",
      avatarUrl: "",
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now
    },
    {
      id: customerId,
      email: "maya.patel@cova.example",
      passwordHash: hashPassword("CovaDemo!2026"),
      name: "Maya Patel",
      role: "customer",
      phone: "+1 (415) 555-0148",
      bio: "Creative director booking daylight studios, wellness sessions, and client dining.",
      location: "San Francisco, CA",
      avatarUrl: "",
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now
    },
    {
      id: providerIdA,
      email: "elena.roberts@cova.example",
      passwordHash: hashPassword("CovaHost!2026"),
      name: "Elena Roberts",
      role: "provider",
      phone: "+1 (415) 555-0182",
      bio: "Architectural space host and studio manager for creative production & wellness suites.",
      location: "Dogpatch, San Francisco",
      avatarUrl: "",
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now
    },
    {
      id: providerIdB,
      email: "marcus.chen@cova.example",
      passwordHash: hashPassword("CovaHost!2026"),
      name: "Marcus Chen",
      role: "provider",
      phone: "+1 (415) 555-0194",
      bio: "Independent chef, movement coach, and interior consultant curating private sessions.",
      location: "Hayes Valley, San Francisco",
      avatarUrl: "",
      emailNotifications: true,
      pushNotifications: true,
      createdAt: now
    }
  ];
  const listings = [
    {
      id: "lst_daylight_cyclorama",
      providerId: providerIdA,
      providerName: "Elena Roberts",
      providerAvatar: "",
      title: "Northlight Cyclorama Loft",
      subtitle: "Arched-window photo & film loft with 16ft ceilings",
      category: "Studio",
      description: "A calm, south-and-west facing daylight loft built for editorial shoots, product lookbooks, and intimate creative workshops. Features a smooth 22ft cyclorama wall, oak styling stools, freight elevator access, and an espresso bar.",
      location: "Dogpatch, SF",
      priceCents: 18500,
      currency: "USD",
      durationMinutes: 120,
      capacity: 12,
      rating: 4.9,
      reviewCount: 48,
      imageUrl: "/src/assets/images/listing_photo_studio_1798179938347.jpg",
      highlights: ["22ft Cyclorama", "Octabox & Stands", "Freight Elevator", "High-Speed Fiber"],
      availableSlots: ["09:00", "11:30", "14:00", "16:30"],
      isActive: true,
      createdAt: now
    },
    {
      id: "lst_restorative_bodywork",
      providerId: providerIdA,
      providerName: "Elena Roberts",
      providerAvatar: "",
      title: "Stillness Bodywork Suite",
      subtitle: "Private therapeutic massage & breathwork session",
      category: "Wellness",
      description: "Tailored deep-tissue and myofascial release in a quiet sunlit suite finished in pale birch and raw linen. Each 75-minute appointment opens with a brief mobility consultation and finishes with herbal infusion.",
      location: "Mission Dolores, SF",
      priceCents: 14500,
      currency: "USD",
      durationMinutes: 75,
      capacity: 1,
      rating: 5,
      reviewCount: 62,
      imageUrl: "/src/assets/images/listing_massage_wellness_1798179938814.jpg",
      highlights: ["Organic Linens", "Heated Table", "Custom Oils", "Quiet Garden View"],
      availableSlots: ["09:30", "11:00", "13:30", "15:30", "17:30"],
      isActive: true,
      createdAt: now
    },
    {
      id: "lst_seasonal_table",
      providerId: providerIdB,
      providerName: "Marcus Chen",
      providerAvatar: "",
      title: "Private Seasonal Tasting",
      subtitle: "Four-course chef-hosted dinner at your table",
      category: "Culinary",
      description: "An intimate multi-course meal sourced from Northern California farms and crafted in your kitchen. Menu adapts cleanly to dietary needs, with tableware styling, plating, and full kitchen cleanup included.",
      location: "In-Home \xB7 Bay Area",
      priceCents: 32e3,
      currency: "USD",
      durationMinutes: 180,
      capacity: 8,
      rating: 4.9,
      reviewCount: 31,
      imageUrl: "/src/assets/images/listing_private_chef_1798179937571.jpg",
      highlights: ["4 Courses", "Market Sourcing", "Table Styling", "Full Cleanup"],
      availableSlots: ["17:00", "18:30", "20:00"],
      isActive: true,
      createdAt: now
    },
    {
      id: "lst_architectural_consult",
      providerId: providerIdB,
      providerName: "Marcus Chen",
      providerAvatar: "",
      title: "Interior Material Consultation",
      subtitle: "Floor plan review, lighting & finish palette workshop",
      category: "Design",
      description: "Work one-on-one with a residential interior architect over physical stone, oak, linen, and brass hardware samples. Leave with a clear layout critique, finish schedule, and vendor sourcing list.",
      location: "Hayes Valley, SF",
      priceCents: 21e3,
      currency: "USD",
      durationMinutes: 90,
      capacity: 4,
      rating: 4.8,
      reviewCount: 27,
      imageUrl: "/src/assets/images/listing_home_architect_1798179939694.jpg",
      highlights: ["Material Library", "Plan Markup", "Lighting Spec", "Follow-up PDF"],
      availableSlots: ["10:00", "12:00", "14:30", "16:30"],
      isActive: true,
      createdAt: now
    },
    {
      id: "lst_strength_mobility",
      providerId: providerIdB,
      providerName: "Marcus Chen",
      providerAvatar: "",
      title: "Strength & Mobility Coaching",
      subtitle: "Private kettlebell & joint resilience training",
      category: "Fitness",
      description: "A focused one-on-one strength session inside a private minimalist movement studio. Emphasizes clean barbell and kettlebell mechanics, posture work, and sustainable conditioning.",
      location: "Noe Valley, SF",
      priceCents: 11500,
      currency: "USD",
      durationMinutes: 60,
      capacity: 2,
      rating: 4.9,
      reviewCount: 54,
      imageUrl: "/src/assets/images/listing_fitness_pt_1798179939544.jpg",
      highlights: ["Movement Screen", "Private Studio", "Custom Log", "Recovery Towels"],
      availableSlots: ["07:30", "09:00", "12:30", "16:00", "18:00"],
      isActive: true,
      createdAt: now
    },
    {
      id: "lst_acoustic_podcast",
      providerId: providerIdA,
      providerName: "Elena Roberts",
      providerAvatar: "",
      title: "Chamber Audio & Podcast Room",
      subtitle: "Acoustically treated 4-mic recording suite",
      category: "Audio",
      description: "Broadcast-ready studio tuned for founder interviews, voiceovers, and remote live sessions. Includes four Shure dynamic mics, multi-track WAV stems, live monitoring, and optional video framing.",
      location: "SoMa, SF",
      priceCents: 13e3,
      currency: "USD",
      durationMinutes: 90,
      capacity: 4,
      rating: 4.8,
      reviewCount: 19,
      imageUrl: null,
      highlights: ["4 Broadcast Mics", "Multi-Track WAV", "Echo Treated", "Engineer Available"],
      availableSlots: ["09:00", "11:00", "13:30", "15:30", "17:30"],
      isActive: true,
      createdAt: now
    }
  ];
  const upcomingDate1 = formatDateOffset(2);
  const upcomingDate2 = formatDateOffset(5);
  const pastDate1 = formatDateOffset(-6);
  const bookings = [
    {
      id: "bkg_01",
      referenceCode: "CV-4821",
      listingId: "lst_daylight_cyclorama",
      listingTitle: "Northlight Cyclorama Loft",
      listingCategory: "Studio",
      listingImageUrl: "/src/assets/images/listing_photo_studio_1798179938347.jpg",
      listingLocation: "Dogpatch, SF",
      customerId,
      customerName: "Maya Patel",
      providerId: providerIdA,
      providerName: "Elena Roberts",
      date: upcomingDate1,
      timeSlot: "11:30",
      durationMinutes: 120,
      guests: 4,
      notes: "Shooting fall ceramic tableware collection \u2014 would love the seamless white sweep ready.",
      subtotalCents: 18500,
      serviceFeeCents: 1480,
      totalCents: 19980,
      currency: "USD",
      status: "confirmed",
      paymentStatus: "paid",
      paymentProvider: "stripe_sandbox",
      paymentIntentId: "pi_sandbox_cv4821",
      last4: "4242",
      invoiceId: "inv_01",
      disputeStatus: "none",
      disputeReason: null,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "bkg_02",
      referenceCode: "CV-4894",
      listingId: "lst_seasonal_table",
      listingTitle: "Private Seasonal Tasting",
      listingCategory: "Culinary",
      listingImageUrl: "/src/assets/images/listing_private_chef_1798179937571.jpg",
      listingLocation: "In-Home \xB7 Bay Area",
      customerId,
      customerName: "Maya Patel",
      providerId: providerIdB,
      providerName: "Marcus Chen",
      date: upcomingDate2,
      timeSlot: "18:30",
      durationMinutes: 180,
      guests: 6,
      notes: "One pescatarian guest; celebrating a studio launch dinner.",
      subtotalCents: 32e3,
      serviceFeeCents: 2560,
      totalCents: 34560,
      currency: "USD",
      status: "pending_payment",
      paymentStatus: "pending",
      paymentProvider: "razorpay_sandbox",
      paymentIntentId: null,
      last4: null,
      invoiceId: null,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "bkg_03",
      referenceCode: "CV-4710",
      listingId: "lst_restorative_bodywork",
      listingTitle: "Stillness Bodywork Suite",
      listingCategory: "Wellness",
      listingImageUrl: "/src/assets/images/listing_massage_wellness_1798179938814.jpg",
      listingLocation: "Mission Dolores, SF",
      customerId,
      customerName: "Maya Patel",
      providerId: providerIdA,
      providerName: "Elena Roberts",
      date: pastDate1,
      timeSlot: "15:30",
      durationMinutes: 75,
      guests: 1,
      notes: "Focus on shoulders and upper back.",
      subtotalCents: 14500,
      serviceFeeCents: 1160,
      totalCents: 15660,
      currency: "USD",
      status: "completed",
      paymentStatus: "paid",
      paymentProvider: "stripe_sandbox",
      paymentIntentId: "pi_sandbox_cv4710",
      last4: "4242",
      invoiceId: "inv_03",
      disputeStatus: "open",
      disputeReason: "Session started 20 minutes late; requesting partial review or refund.",
      createdAt: new Date(Date.now() - 864e5 * 10).toISOString(),
      updatedAt: new Date(Date.now() - 864e5 * 6).toISOString()
    }
  ];
  const invoices = [
    {
      id: "inv_01",
      invoiceNumber: "INV-2026-0481",
      bookingId: "bkg_01",
      bookingReference: "CV-4821",
      customerId,
      customerName: "Maya Patel",
      customerEmail: "maya.patel@cova.example",
      providerName: "Elena Roberts",
      listingTitle: "Northlight Cyclorama Loft",
      scheduledDate: upcomingDate1,
      scheduledTime: "11:30",
      status: "paid",
      paymentProvider: "stripe_sandbox",
      paymentRef: "pi_sandbox_cv4821",
      last4: "4242",
      items: [
        { label: "Northlight Cyclorama Loft (2 hrs)", quantity: 1, unitCents: 18500, totalCents: 18500 },
        { label: "Platform booking & protection fee (8%)", quantity: 1, unitCents: 1480, totalCents: 1480 }
      ],
      subtotalCents: 18500,
      serviceFeeCents: 1480,
      totalCents: 19980,
      currency: "USD",
      issuedAt: now,
      paidAt: now,
      refundedAt: null
    },
    {
      id: "inv_03",
      invoiceNumber: "INV-2026-0470",
      bookingId: "bkg_03",
      bookingReference: "CV-4710",
      customerId,
      customerName: "Maya Patel",
      customerEmail: "maya.patel@cova.example",
      providerName: "Elena Roberts",
      listingTitle: "Stillness Bodywork Suite",
      scheduledDate: pastDate1,
      scheduledTime: "15:30",
      status: "paid",
      paymentProvider: "stripe_sandbox",
      paymentRef: "pi_sandbox_cv4710",
      last4: "4242",
      items: [
        { label: "Stillness Bodywork Suite (75 min)", quantity: 1, unitCents: 14500, totalCents: 14500 },
        { label: "Platform booking & protection fee (8%)", quantity: 1, unitCents: 1160, totalCents: 1160 }
      ],
      subtotalCents: 14500,
      serviceFeeCents: 1160,
      totalCents: 15660,
      currency: "USD",
      issuedAt: new Date(Date.now() - 864e5 * 10).toISOString(),
      paidAt: new Date(Date.now() - 864e5 * 10).toISOString(),
      refundedAt: null
    }
  ];
  const messages = [
    {
      id: "msg_01",
      bookingId: "bkg_01",
      senderId: customerId,
      senderName: "Maya Patel",
      senderRole: "customer",
      body: "Hi Elena \u2014 we arrive around 11:15 with two light cases. Is the freight elevator open?",
      createdAt: new Date(Date.now() - 36e5 * 6).toISOString()
    },
    {
      id: "msg_02",
      bookingId: "bkg_01",
      senderId: providerIdA,
      senderName: "Elena Roberts",
      senderRole: "provider",
      body: "Yes! I will leave the rear loading door code here the morning of your shoot, and the cyclorama sweep is already freshly painted.",
      createdAt: new Date(Date.now() - 36e5 * 4).toISOString()
    },
    {
      id: "msg_03",
      bookingId: "bkg_02",
      senderId: providerIdB,
      senderName: "Marcus Chen",
      senderRole: "provider",
      body: "Happy to host your launch dinner. I drafted a spring tasting menu with roasted halibut for the pescatarian guest \u2014 complete checkout whenever ready to lock the date.",
      createdAt: new Date(Date.now() - 36e5 * 2).toISOString()
    }
  ];
  const notifications = [
    {
      id: "ntf_01",
      userId: customerId,
      type: "booking_confirmed",
      title: "Booking confirmed \xB7 CV-4821",
      body: `Northlight Cyclorama Loft is reserved for ${upcomingDate1} at 11:30.`,
      bookingId: "bkg_01",
      read: false,
      channels: { inApp: true, emailQueued: true, pushQueued: true },
      createdAt: new Date(Date.now() - 36e5 * 5).toISOString()
    },
    {
      id: "ntf_02",
      userId: customerId,
      type: "message_received",
      title: "Message from Marcus Chen",
      body: "New note regarding Private Seasonal Tasting (CV-4894).",
      bookingId: "bkg_02",
      read: false,
      channels: { inApp: true, emailQueued: false, pushQueued: true },
      createdAt: new Date(Date.now() - 36e5 * 2).toISOString()
    },
    {
      id: "ntf_03",
      userId: providerIdA,
      type: "payment_paid",
      title: "Sandbox payout logged \xB7 $199.80",
      body: "Maya Patel paid invoice INV-2026-0481 for Northlight Cyclorama Loft.",
      bookingId: "bkg_01",
      read: false,
      channels: { inApp: true, emailQueued: true, pushQueued: true },
      createdAt: new Date(Date.now() - 36e5 * 5).toISOString()
    }
  ];
  return {
    users,
    passwordResets: [],
    listings,
    bookings,
    invoices,
    messages,
    notifications
  };
}
function loadStore() {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      memoryStore = JSON.parse(raw);
      return memoryStore;
    }
  } catch (err) {
    console.warn("Could not read store.json, reseeding clean data.", err);
  }
  const seeded = buildSeedData();
  saveStore(seeded);
  return seeded;
}
function saveStore(state) {
  memoryStore = state;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tempPath, STORE_PATH);
}
function toPublicUser(user) {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}

// server/routes.ts
import crypto4 from "node:crypto";
import express from "express";

// server/notifications.ts
import crypto2 from "node:crypto";

// server/realtime.ts
var clientsByUser = /* @__PURE__ */ new Map();
function registerSseClient(userId, res) {
  let group = clientsByUser.get(userId);
  if (!group) {
    group = /* @__PURE__ */ new Set();
    clientsByUser.set(userId, group);
  }
  group.add(res);
  res.write(`event: connected
data: ${JSON.stringify({ ok: true, userId })}

`);
  const keepAlive = setInterval(() => {
    try {
      res.write(": keepalive\n\n");
    } catch {
      clearInterval(keepAlive);
    }
  }, 25e3);
  res.on("close", () => {
    clearInterval(keepAlive);
    const current = clientsByUser.get(userId);
    if (current) {
      current.delete(res);
      if (current.size === 0) clientsByUser.delete(userId);
    }
  });
}
function emitToUser(userId, event, payload) {
  const group = clientsByUser.get(userId);
  if (!group || group.size === 0) return;
  const serialized = `event: ${event}
data: ${JSON.stringify(payload)}

`;
  for (const res of group) {
    try {
      res.write(serialized);
    } catch {
      group.delete(res);
    }
  }
}
function emitToUsers(userIds, event, payload) {
  const unique = new Set(userIds);
  for (const id of unique) {
    emitToUser(id, event, payload);
  }
}

// server/notifications.ts
function dispatchNotification(input) {
  const store = loadStore();
  const recipient = store.users.find((u) => u.id === input.userId);
  const emailQueued = Boolean(recipient?.emailNotifications);
  const pushQueued = Boolean(recipient?.pushNotifications);
  const notification = {
    id: `ntf_${crypto2.randomBytes(6).toString("hex")}`,
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    bookingId: input.bookingId,
    read: false,
    channels: {
      inApp: true,
      emailQueued,
      pushQueued
    },
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.notifications.unshift(notification);
  saveStore(store);
  emitToUser(input.userId, "notification", notification);
  if (emailQueued && recipient) {
    if (process.env.RESEND_API_KEY) {
      console.info(`[email-hook] queued -> ${recipient.email}: ${input.title}`);
    } else {
      console.info(`[email-hook:sandbox] to=${recipient.email} subject="${input.title}"`);
    }
  }
  if (pushQueued && recipient) {
    if (process.env.EXPO_PUSH_ACCESS_TOKEN && recipient.pushToken) {
      console.info(`[push-hook] queued -> expo:${recipient.pushToken.slice(0, 12)}...`);
    } else {
      console.info(`[push-hook:sandbox] user=${recipient.id} title="${input.title}"`);
    }
  }
  return notification;
}

// server/payments.ts
import crypto3 from "node:crypto";
function createSandboxPaymentIntent(booking, provider) {
  const prefix = provider === "stripe_sandbox" ? "pi_sandbox_" : "order_rzp_sandbox_";
  const paymentIntentId = `${prefix}${crypto3.randomBytes(6).toString("hex")}`;
  return {
    paymentIntentId,
    provider,
    amountCents: booking.totalCents,
    currency: booking.currency,
    clientSecret: `${paymentIntentId}_secret_${crypto3.randomBytes(8).toString("hex")}`,
    sandboxHint: "Use test card 4242 4242 4242 4242 (any future MM/YY, 3-digit CVC)."
  };
}
function normalizeCardDigits(cardNumber) {
  return cardNumber.replace(/\D/g, "");
}
function validateSandboxCard(cardNumber, expiry) {
  const digits = normalizeCardDigits(cardNumber);
  if (digits.length < 12 || digits.length > 19) {
    return { ok: false, last4: "", error: "Card number must be between 12 and 19 digits." };
  }
  if (digits.endsWith("0002")) {
    return { ok: false, last4: digits.slice(-4), error: "Sandbox card declined (simulated insufficient funds)." };
  }
  const [mmStr, yyStr] = expiry.split("/");
  const mm = Number(mmStr);
  const yy = Number(yyStr);
  if (!Number.isInteger(mm) || mm < 1 || mm > 12 || !Number.isInteger(yy)) {
    return { ok: false, last4: "", error: "Enter a valid expiry date (MM/YY)." };
  }
  return { ok: true, last4: digits.slice(-4) };
}
function generateInvoiceForBooking(booking, customerEmail, paymentRef, last4) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const suffix = String(Math.floor(1e3 + Math.random() * 9e3));
  return {
    id: `inv_${crypto3.randomBytes(6).toString("hex")}`,
    invoiceNumber: `INV-${(/* @__PURE__ */ new Date()).getFullYear()}-${suffix}`,
    bookingId: booking.id,
    bookingReference: booking.referenceCode,
    customerId: booking.customerId,
    customerName: booking.customerName,
    customerEmail,
    providerName: booking.providerName,
    listingTitle: booking.listingTitle,
    scheduledDate: booking.date,
    scheduledTime: booking.timeSlot,
    status: "paid",
    paymentProvider: booking.paymentProvider,
    paymentRef,
    last4,
    items: [
      {
        label: `${booking.listingTitle} (${booking.durationMinutes} min)`,
        quantity: 1,
        unitCents: booking.subtotalCents,
        totalCents: booking.subtotalCents
      },
      {
        label: "Platform booking & protection fee (8%)",
        quantity: 1,
        unitCents: booking.serviceFeeCents,
        totalCents: booking.serviceFeeCents
      }
    ],
    subtotalCents: booking.subtotalCents,
    serviceFeeCents: booking.serviceFeeCents,
    totalCents: booking.totalCents,
    currency: booking.currency,
    issuedAt: now,
    paidAt: now,
    refundedAt: null
  };
}
function verifyStripeWebhookSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((pair) => {
      const [k, v] = pair.split("=");
      return [k?.trim(), v?.trim()];
    })
  );
  const timestamp = parts.t;
  const receivedSig = parts.v1;
  if (!timestamp || !receivedSig) return false;
  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`;
  const expectedSig = crypto3.createHmac("sha256", secret).update(signedPayload).digest("hex");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(receivedSig, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto3.timingSafeEqual(expectedBuf, receivedBuf);
}
function verifyRazorpayWebhookSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader || !secret) return false;
  const expectedSig = crypto3.createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(signatureHeader, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto3.timingSafeEqual(expectedBuf, receivedBuf);
}

// server/validation.ts
import { z } from "zod";
var safeUrlSchema = z.string().trim().max(500).refine(
  (val) => {
    if (val === "") return true;
    if (val.startsWith("/src/assets/")) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  },
  { message: "URL must be http(s) or a valid local asset path." }
);
var userRoleSchema = z.enum(["customer", "provider", "admin"]);
var registerRoleSchema = z.enum(["customer", "provider"]);
var listingCategorySchema = z.enum([
  "Studio",
  "Wellness",
  "Culinary",
  "Design",
  "Fitness",
  "Audio"
]);
var paymentProviderSchema = z.enum(["stripe_sandbox", "razorpay_sandbox"]);
var adminUpdateUserSchema = z.object({
  role: userRoleSchema
});
var adminResolveDisputeSchema = z.object({
  action: z.enum(["resolve_keep", "resolve_refund"]),
  note: z.string().trim().max(240).optional()
});
var openDisputeSchema = z.object({
  reason: z.string().trim().min(5, "Please briefly describe the issue.").max(240)
});
var registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  email: z.string().trim().email("Enter a valid email address.").max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  role: registerRoleSchema.default("customer"),
  phone: z.string().trim().max(30).optional().default("")
});
var loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(120).transform((v) => v.toLowerCase()),
  password: z.string().min(1, "Password is required.").max(128)
});
var passwordResetRequestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(120).transform((v) => v.toLowerCase())
});
var passwordResetConfirmSchema = z.object({
  email: z.string().trim().email().max(120).transform((v) => v.toLowerCase()),
  token: z.string().trim().min(12, "Reset token is invalid.").max(128),
  newPassword: z.string().min(8, "New password must be at least 8 characters.").max(128)
});
var updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(320).optional(),
  location: z.string().trim().max(100).optional(),
  avatarUrl: safeUrlSchema.optional(),
  role: registerRoleSchema.optional(),
  pushToken: z.string().trim().max(200).optional(),
  emailNotifications: z.boolean().optional(),
  pushNotifications: z.boolean().optional()
});
var createListingSchema = z.object({
  title: z.string().trim().min(3).max(90),
  subtitle: z.string().trim().min(3).max(140),
  category: listingCategorySchema,
  description: z.string().trim().min(15).max(1200),
  location: z.string().trim().min(2).max(100),
  priceCents: z.number().int().min(1e3).max(5e6),
  durationMinutes: z.number().int().min(30).max(480),
  capacity: z.number().int().min(1).max(30),
  highlights: z.array(z.string().trim().min(2).max(60)).min(1).max(8),
  availableSlots: z.array(z.string().regex(/^\d{2}:\d{2}$/, "Slots must use HH:mm format.")).min(1).max(12)
});
var updateListingSchema = createListingSchema.partial().extend({
  isActive: z.boolean().optional()
});
var createBookingSchema = z.object({
  listingId: z.string().trim().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format."),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, "Time slot must use HH:mm format."),
  guests: z.number().int().min(1).max(30),
  notes: z.string().trim().max(500).optional().default(""),
  paymentProvider: paymentProviderSchema.optional().default("stripe_sandbox")
});
var rescheduleBookingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format."),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, "Time slot must use HH:mm format.")
});
var cancelBookingSchema = z.object({
  reason: z.string().trim().max(240).optional()
});
var createPaymentIntentSchema = z.object({
  bookingId: z.string().trim().min(1),
  provider: paymentProviderSchema
});
var confirmPaymentSchema = z.object({
  bookingId: z.string().trim().min(1),
  paymentIntentId: z.string().trim().min(4),
  provider: paymentProviderSchema,
  cardNumber: z.string().trim().min(12).max(24),
  expiry: z.string().regex(/^\d{2}\/\d{2}$/, "Use MM/YY format."),
  cvc: z.string().regex(/^\d{3,4}$/, "CVC must be 3 or 4 digits."),
  cardholderName: z.string().trim().min(2).max(80)
});
var refundPaymentSchema = z.object({
  bookingId: z.string().trim().min(1)
});
var sendMessageSchema = z.object({
  body: z.string().trim().min(1, "Message cannot be empty.").max(1e3)
});

// server/routes.ts
var apiRouter = express.Router();
function formatZodError(err) {
  const first = err.issues[0];
  if (!first) return "Invalid request input.";
  return first.message;
}
function canAccessBooking(userId, booking) {
  return booking.customerId === userId || booking.providerId === userId;
}
apiRouter.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cova-api", timestamp: (/* @__PURE__ */ new Date()).toISOString() });
});
apiRouter.post("/auth/register", (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }
  const store = loadStore();
  if (store.users.some((u) => u.email === parsed.data.email)) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const userRecord = {
    id: `usr_${crypto4.randomBytes(6).toString("hex")}`,
    email: parsed.data.email,
    passwordHash: hashPassword(parsed.data.password),
    name: parsed.data.name,
    role: parsed.data.role,
    phone: parsed.data.phone || "",
    bio: "",
    location: "San Francisco, CA",
    avatarUrl: "",
    emailNotifications: true,
    pushNotifications: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.users.push(userRecord);
  saveStore(store);
  const token = signSessionToken({ id: userRecord.id, role: userRecord.role, email: userRecord.email });
  res.status(201).json({ token, user: toPublicUser(userRecord) });
});
apiRouter.post("/auth/login", (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }
  const token = signSessionToken({ id: user.id, role: user.role, email: user.email });
  res.json({ token, user: toPublicUser(user) });
});
apiRouter.post("/auth/logout", requireAuth, (req, res) => {
  if (req.auth?.jti) {
    revokeSessionToken(req.auth.jti);
  }
  res.json({ ok: true });
});
apiRouter.get("/auth/me", requireAuth, (req, res) => {
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.auth.sub);
  if (!user) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  res.json({ user: toPublicUser(user) });
});
apiRouter.post("/auth/password-reset/request", (req, res) => {
  const parsed = passwordResetRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  let devResetToken;
  if (user) {
    const rawToken = generateResetToken();
    store.passwordResets.push({
      id: `rst_${crypto4.randomBytes(6).toString("hex")}`,
      userId: user.id,
      tokenHash: hashResetToken(rawToken),
      expiresAt: Date.now() + 1e3 * 60 * 30,
      // 30 minutes
      usedAt: null
    });
    saveStore(store);
    if (process.env.NODE_ENV !== "production") {
      devResetToken = rawToken;
    }
    console.info(`[auth] password reset token generated for ${user.email}`);
  }
  res.json({
    ok: true,
    message: "If an account matches that email, a reset token has been sent.",
    ...devResetToken ? { devResetToken } : {}
  });
});
apiRouter.post("/auth/password-reset/confirm", (req, res) => {
  const parsed = passwordResetConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.email === parsed.data.email);
  if (!user) {
    res.status(400).json({ error: "Invalid or expired reset token." });
    return;
  }
  const tokenHash = hashResetToken(parsed.data.token);
  const record = store.passwordResets.find(
    (r) => r.userId === user.id && r.tokenHash === tokenHash && !r.usedAt && Date.now() < r.expiresAt
  );
  if (!record) {
    res.status(400).json({ error: "Invalid or expired reset token." });
    return;
  }
  record.usedAt = Date.now();
  user.passwordHash = hashPassword(parsed.data.newPassword);
  saveStore(store);
  res.json({ ok: true, message: "Password updated. You can now sign in with your new password." });
});
apiRouter.patch("/profile", requireAuth, (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.auth.sub);
  if (!user) {
    res.status(404).json({ error: "Account not found." });
    return;
  }
  if (parsed.data.name !== void 0) user.name = parsed.data.name;
  if (parsed.data.phone !== void 0) user.phone = parsed.data.phone;
  if (parsed.data.bio !== void 0) user.bio = parsed.data.bio;
  if (parsed.data.location !== void 0) user.location = parsed.data.location;
  if (parsed.data.avatarUrl !== void 0) user.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.role !== void 0) user.role = parsed.data.role;
  if (parsed.data.pushToken !== void 0) user.pushToken = parsed.data.pushToken;
  if (parsed.data.emailNotifications !== void 0) user.emailNotifications = parsed.data.emailNotifications;
  if (parsed.data.pushNotifications !== void 0) user.pushNotifications = parsed.data.pushNotifications;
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
apiRouter.post("/events/ticket", requireAuth, (req, res) => {
  const ticket = issueSseTicket(req.auth.sub);
  res.json({ ticket });
});
apiRouter.get("/events", (req, res) => {
  const ticket = typeof req.query.ticket === "string" ? req.query.ticket : "";
  const userId = consumeSseTicket(ticket);
  if (!userId) {
    res.status(401).json({ error: "Invalid or expired stream ticket." });
    return;
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  registerSseClient(userId, res);
});
apiRouter.get("/listings", (req, res) => {
  const store = loadStore();
  const category = typeof req.query.category === "string" ? req.query.category : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const filtered = store.listings.filter((item) => {
    if (!item.isActive) return false;
    if (category && category !== "All" && item.category !== category) return false;
    if (search) {
      const hay = `${item.title} ${item.subtitle} ${item.category} ${item.location} ${item.providerName}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
  res.json({ listings: filtered });
});
apiRouter.get("/listings/:id", (req, res) => {
  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: "Listing not found." });
    return;
  }
  const bookedSlotsByDate = {};
  for (const b of store.bookings) {
    if (b.listingId === listing.id && b.status !== "cancelled") {
      if (!bookedSlotsByDate[b.date]) bookedSlotsByDate[b.date] = [];
      bookedSlotsByDate[b.date].push(b.timeSlot);
    }
  }
  res.json({ listing, bookedSlotsByDate });
});
apiRouter.post("/listings", requireAuth, requireRole("provider"), (req, res) => {
  const parsed = createListingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }
  const store = loadStore();
  const provider = store.users.find((u) => u.id === req.auth.sub);
  if (!provider) {
    res.status(404).json({ error: "Provider account not found." });
    return;
  }
  const listing = {
    id: `lst_${crypto4.randomBytes(6).toString("hex")}`,
    providerId: provider.id,
    providerName: provider.name,
    providerAvatar: provider.avatarUrl,
    ...parsed.data,
    currency: "USD",
    rating: 5,
    reviewCount: 0,
    imageUrl: null,
    isActive: true,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.listings.unshift(listing);
  saveStore(store);
  res.status(201).json({ listing });
});
apiRouter.patch("/listings/:id", requireAuth, requireRole("provider"), (req, res) => {
  const parsed = updateListingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: "Listing not found." });
    return;
  }
  if (listing.providerId !== req.auth.sub) {
    res.status(403).json({ error: "You can only edit your own listings." });
    return;
  }
  Object.assign(listing, parsed.data);
  saveStore(store);
  res.json({ listing });
});
apiRouter.delete("/listings/:id", requireAuth, requireRole("provider"), (req, res) => {
  const store = loadStore();
  const listing = store.listings.find((item) => item.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: "Listing not found." });
    return;
  }
  if (listing.providerId !== req.auth.sub) {
    res.status(403).json({ error: "You can only remove your own listings." });
    return;
  }
  listing.isActive = false;
  saveStore(store);
  res.json({ ok: true });
});
apiRouter.get("/bookings", requireAuth, (req, res) => {
  const store = loadStore();
  const userId = req.auth.sub;
  const bookings = store.bookings.filter((b) => canAccessBooking(userId, b)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ bookings });
});
apiRouter.get("/bookings/:id", requireAuth, (req, res) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You do not have access to this booking." });
    return;
  }
  res.json({ booking });
});
apiRouter.post("/bookings", requireAuth, (req, res) => {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error), details: parsed.error.issues });
    return;
  }
  const store = loadStore();
  const customer = store.users.find((u) => u.id === req.auth.sub);
  const listing = store.listings.find((l) => l.id === parsed.data.listingId && l.isActive);
  if (!customer || !listing) {
    res.status(404).json({ error: "Selected service listing is unavailable." });
    return;
  }
  if (parsed.data.guests > listing.capacity) {
    res.status(400).json({ error: `Maximum capacity for this listing is ${listing.capacity} guests.` });
    return;
  }
  if (!listing.availableSlots.includes(parsed.data.timeSlot)) {
    res.status(400).json({ error: "Selected time slot is not offered for this listing." });
    return;
  }
  const conflict = store.bookings.some(
    (b) => b.listingId === listing.id && b.date === parsed.data.date && b.timeSlot === parsed.data.timeSlot && b.status !== "cancelled"
  );
  if (conflict) {
    res.status(409).json({ error: "That date and time slot is already reserved. Please pick another slot." });
    return;
  }
  const subtotalCents = listing.priceCents;
  const serviceFeeCents = Math.round(subtotalCents * 0.08);
  const totalCents = subtotalCents + serviceFeeCents;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const referenceCode = `CV-${Math.floor(1e3 + Math.random() * 9e3)}`;
  const booking = {
    id: `bkg_${crypto4.randomBytes(6).toString("hex")}`,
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
    notes: parsed.data.notes || "",
    subtotalCents,
    serviceFeeCents,
    totalCents,
    currency: "USD",
    status: "pending_payment",
    paymentStatus: "pending",
    paymentProvider: parsed.data.paymentProvider,
    paymentIntentId: null,
    last4: null,
    invoiceId: null,
    createdAt: now,
    updatedAt: now
  };
  store.bookings.unshift(booking);
  saveStore(store);
  emitToUsers([customer.id, listing.providerId], "booking_updated", booking);
  dispatchNotification({
    userId: listing.providerId,
    type: "booking_created",
    title: `New booking hold \xB7 ${referenceCode}`,
    body: `${customer.name} requested ${listing.title} for ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id
  });
  res.status(201).json({ booking });
});
apiRouter.patch("/bookings/:id/reschedule", requireAuth, (req, res) => {
  const parsed = rescheduleBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You cannot reschedule this booking." });
    return;
  }
  if (booking.status === "cancelled" || booking.status === "completed") {
    res.status(400).json({ error: "Cancelled or completed bookings cannot be rescheduled." });
    return;
  }
  const conflict = store.bookings.some(
    (b) => b.id !== booking.id && b.listingId === booking.listingId && b.date === parsed.data.date && b.timeSlot === parsed.data.timeSlot && b.status !== "cancelled"
  );
  if (conflict) {
    res.status(409).json({ error: "That slot is already reserved. Please pick another time." });
    return;
  }
  booking.date = parsed.data.date;
  booking.timeSlot = parsed.data.timeSlot;
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : void 0;
  if (invoice) {
    invoice.scheduledDate = booking.date;
    invoice.scheduledTime = booking.timeSlot;
  }
  saveStore(store);
  const otherPartyId = req.auth.sub === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  dispatchNotification({
    userId: otherPartyId,
    type: "booking_rescheduled",
    title: `Booking rescheduled \xB7 ${booking.referenceCode}`,
    body: `${booking.listingTitle} moved to ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id
  });
  res.json({ booking });
});
apiRouter.patch("/bookings/:id/cancel", requireAuth, (req, res) => {
  const parsed = cancelBookingSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You cannot cancel this booking." });
    return;
  }
  if (booking.status === "cancelled") {
    res.json({ booking, refunded: booking.paymentStatus === "refunded" });
    return;
  }
  let refunded = false;
  if (booking.paymentStatus === "paid") {
    booking.paymentStatus = "refunded";
    refunded = true;
    const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : void 0;
    if (invoice) {
      invoice.status = "refunded";
      invoice.refundedAt = (/* @__PURE__ */ new Date()).toISOString();
    }
  }
  booking.status = "cancelled";
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  const otherPartyId = req.auth.sub === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  dispatchNotification({
    userId: otherPartyId,
    type: "booking_cancelled",
    title: `Booking cancelled \xB7 ${booking.referenceCode}`,
    body: `${booking.listingTitle} on ${booking.date} was cancelled${refunded ? " and refunded" : ""}.`,
    bookingId: booking.id
  });
  res.json({ booking, refunded });
});
apiRouter.patch("/bookings/:id/complete", requireAuth, requireRole("provider"), (req, res) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (booking.providerId !== req.auth.sub) {
    res.status(403).json({ error: "Only the listing provider can complete this booking." });
    return;
  }
  booking.status = "completed";
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  res.json({ booking });
});
apiRouter.post("/payments/create-intent", requireAuth, (req, res) => {
  const parsed = createPaymentIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (booking.customerId !== req.auth.sub) {
    res.status(403).json({ error: "Only the booking customer can initiate payment." });
    return;
  }
  if (booking.paymentStatus === "paid") {
    res.status(400).json({ error: "This booking is already paid." });
    return;
  }
  if (booking.status === "cancelled") {
    res.status(400).json({ error: "Cannot pay for a cancelled booking." });
    return;
  }
  const intent = createSandboxPaymentIntent(booking, parsed.data.provider);
  booking.paymentProvider = parsed.data.provider;
  booking.paymentIntentId = intent.paymentIntentId;
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  res.json(intent);
});
apiRouter.post("/payments/confirm", requireAuth, (req, res) => {
  const parsed = confirmPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  const customer = store.users.find((u) => u.id === req.auth.sub);
  if (!booking || !customer) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (booking.customerId !== customer.id) {
    res.status(403).json({ error: "Only the booking customer can confirm payment." });
    return;
  }
  if (booking.paymentIntentId !== parsed.data.paymentIntentId) {
    res.status(400).json({ error: "Payment intent mismatch. Please retry checkout." });
    return;
  }
  const cardCheck = validateSandboxCard(parsed.data.cardNumber, parsed.data.expiry);
  if (!cardCheck.ok) {
    booking.paymentStatus = "failed";
    booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveStore(store);
    res.status(402).json({ error: cardCheck.error || "Card declined in sandbox mode." });
    return;
  }
  booking.paymentStatus = "paid";
  booking.status = "confirmed";
  booking.paymentProvider = parsed.data.provider;
  booking.last4 = cardCheck.last4;
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const invoice = generateInvoiceForBooking(booking, customer.email, parsed.data.paymentIntentId, cardCheck.last4);
  booking.invoiceId = invoice.id;
  store.invoices.unshift(invoice);
  saveStore(store);
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  dispatchNotification({
    userId: booking.customerId,
    type: "payment_paid",
    title: `Receipt ready \xB7 ${invoice.invoiceNumber}`,
    body: `Sandbox payment of $${(booking.totalCents / 100).toFixed(2)} confirmed for ${booking.listingTitle}.`,
    bookingId: booking.id
  });
  dispatchNotification({
    userId: booking.providerId,
    type: "booking_confirmed",
    title: `Payment received \xB7 ${booking.referenceCode}`,
    body: `${customer.name} confirmed ${booking.listingTitle} for ${booking.date} at ${booking.timeSlot}.`,
    bookingId: booking.id
  });
  res.json({ booking, invoice });
});
apiRouter.post("/payments/refund", requireAuth, (req, res) => {
  const parsed = refundPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === parsed.data.bookingId);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "Not authorized to refund this booking." });
    return;
  }
  if (booking.paymentStatus !== "paid") {
    res.status(400).json({ error: "Only paid bookings can be refunded." });
    return;
  }
  booking.paymentStatus = "refunded";
  booking.status = "cancelled";
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : void 0;
  if (invoice) {
    invoice.status = "refunded";
    invoice.refundedAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  saveStore(store);
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  dispatchNotification({
    userId: booking.customerId,
    type: "payment_refunded",
    title: `Refund processed \xB7 ${booking.referenceCode}`,
    body: `$${(booking.totalCents / 100).toFixed(2)} refunded in sandbox mode.`,
    bookingId: booking.id
  });
  res.json({ booking, invoice });
});
apiRouter.get("/bookings/:id/invoice", requireAuth, (req, res) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You cannot view this invoice." });
    return;
  }
  const invoice = store.invoices.find((i) => i.bookingId === booking.id);
  if (!invoice) {
    res.status(404).json({ error: "Invoice is issued once payment completes." });
    return;
  }
  res.json({ invoice });
});
apiRouter.post("/webhooks/stripe", (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || "";
  if (!secret) {
    res.status(501).json({
      error: "STRIPE_WEBHOOK_SECRET is not configured. Set it in your environment to enable live Stripe webhook processing."
    });
    return;
  }
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const signature = req.header("stripe-signature");
  if (!verifyStripeWebhookSignature(rawBody, signature, secret)) {
    res.status(400).json({ error: "Invalid Stripe webhook signature." });
    return;
  }
  res.json({ received: true });
});
apiRouter.post("/webhooks/razorpay", (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "";
  if (!secret) {
    res.status(501).json({
      error: "RAZORPAY_WEBHOOK_SECRET is not configured. Set it in your environment to enable live Razorpay webhook processing."
    });
    return;
  }
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const signature = req.header("x-razorpay-signature");
  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    res.status(400).json({ error: "Invalid Razorpay webhook signature." });
    return;
  }
  res.json({ received: true });
});
apiRouter.get("/bookings/:id/messages", requireAuth, (req, res) => {
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You cannot access messages for this booking." });
    return;
  }
  const messages = store.messages.filter((m) => m.bookingId === booking.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  res.json({ messages });
});
apiRouter.post("/bookings/:id/messages", requireAuth, (req, res) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  const sender = store.users.find((u) => u.id === req.auth.sub);
  if (!booking || !sender) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(sender.id, booking)) {
    res.status(403).json({ error: "You cannot send messages in this booking." });
    return;
  }
  const message = {
    id: `msg_${crypto4.randomBytes(6).toString("hex")}`,
    bookingId: booking.id,
    senderId: sender.id,
    senderName: sender.name,
    senderRole: sender.role,
    body: parsed.data.body,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.messages.push(message);
  saveStore(store);
  const recipientId = sender.id === booking.customerId ? booking.providerId : booking.customerId;
  emitToUsers([booking.customerId, booking.providerId], "message", message);
  dispatchNotification({
    userId: recipientId,
    type: "message_received",
    title: `Message from ${sender.name}`,
    body: `${booking.referenceCode}: ${message.body.slice(0, 90)}`,
    bookingId: booking.id
  });
  res.status(201).json({ message });
});
apiRouter.get("/notifications", requireAuth, (req, res) => {
  const store = loadStore();
  const list = store.notifications.filter((n) => n.userId === req.auth.sub).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50);
  res.json({
    notifications: list,
    unreadCount: list.filter((n) => !n.read).length
  });
});
apiRouter.patch("/notifications/:id/read", requireAuth, (req, res) => {
  const store = loadStore();
  const item = store.notifications.find((n) => n.id === req.params.id && n.userId === req.auth.sub);
  if (!item) {
    res.status(404).json({ error: "Notification not found." });
    return;
  }
  item.read = true;
  saveStore(store);
  res.json({ notification: item });
});
apiRouter.post("/notifications/read-all", requireAuth, (req, res) => {
  const store = loadStore();
  for (const n of store.notifications) {
    if (n.userId === req.auth.sub) n.read = true;
  }
  saveStore(store);
  res.json({ ok: true });
});
apiRouter.post("/bookings/:id/dispute", requireAuth, (req, res) => {
  const parsed = openDisputeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const booking = store.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: "Booking not found." });
    return;
  }
  if (!canAccessBooking(req.auth.sub, booking)) {
    res.status(403).json({ error: "You cannot open a dispute on this booking." });
    return;
  }
  booking.disputeStatus = "open";
  booking.disputeReason = parsed.data.reason;
  booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  saveStore(store);
  emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
  res.json({ booking });
});
apiRouter.get("/admin/metrics", requireAuth, requireRole("admin"), (_req, res) => {
  const store = loadStore();
  const metrics = {
    totalUsers: store.users.length,
    customers: store.users.filter((u) => u.role === "customer").length,
    providers: store.users.filter((u) => u.role === "provider").length,
    activeListings: store.listings.filter((l) => l.isActive).length,
    totalBookings: store.bookings.length,
    confirmedBookings: store.bookings.filter((b) => b.status === "confirmed" || b.status === "completed").length,
    grossVolumeCents: store.bookings.filter((b) => b.paymentStatus === "paid").reduce((sum, b) => sum + b.totalCents, 0),
    openDisputes: store.bookings.filter((b) => b.disputeStatus === "open").length,
    refundedCount: store.bookings.filter((b) => b.paymentStatus === "refunded").length
  };
  res.json({ metrics });
});
apiRouter.get("/admin/users", requireAuth, requireRole("admin"), (_req, res) => {
  const store = loadStore();
  res.json({ users: store.users.map(toPublicUser) });
});
apiRouter.patch("/admin/users/:id/role", requireAuth, requireRole("admin"), (req, res) => {
  const parsed = adminUpdateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const store = loadStore();
  const target = store.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }
  target.role = parsed.data.role;
  saveStore(store);
  res.json({ user: toPublicUser(target) });
});
apiRouter.get("/admin/listings", requireAuth, requireRole("admin"), (_req, res) => {
  const store = loadStore();
  res.json({ listings: store.listings });
});
apiRouter.patch("/admin/listings/:id", requireAuth, requireRole("admin"), (req, res) => {
  const isActive = typeof req.body?.isActive === "boolean" ? req.body.isActive : void 0;
  if (isActive === void 0) {
    res.status(400).json({ error: "Provide boolean isActive flag." });
    return;
  }
  const store = loadStore();
  const listing = store.listings.find((l) => l.id === req.params.id);
  if (!listing) {
    res.status(404).json({ error: "Listing not found." });
    return;
  }
  listing.isActive = isActive;
  saveStore(store);
  res.json({ listing });
});
apiRouter.get("/admin/bookings", requireAuth, requireRole("admin"), (_req, res) => {
  const store = loadStore();
  const bookings = [...store.bookings].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ bookings });
});
apiRouter.patch(
  "/admin/bookings/:id/resolve-dispute",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    const parsed = adminResolveDisputeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    const store = loadStore();
    const booking = store.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: "Booking not found." });
      return;
    }
    booking.disputeStatus = "resolved";
    if (parsed.data.action === "resolve_refund" && booking.paymentStatus === "paid") {
      booking.paymentStatus = "refunded";
      booking.status = "cancelled";
      const invoice = booking.invoiceId ? store.invoices.find((i) => i.id === booking.invoiceId) : void 0;
      if (invoice) {
        invoice.status = "refunded";
        invoice.refundedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
      dispatchNotification({
        userId: booking.customerId,
        type: "payment_refunded",
        title: `Dispute resolved & refunded \xB7 ${booking.referenceCode}`,
        body: parsed.data.note || `Admin issued a sandbox refund for ${booking.listingTitle}.`,
        bookingId: booking.id
      });
    } else {
      dispatchNotification({
        userId: booking.customerId,
        type: "booking_confirmed",
        title: `Dispute resolved \xB7 ${booking.referenceCode}`,
        body: parsed.data.note || `Admin reviewed and closed your dispute on ${booking.listingTitle}.`,
        bookingId: booking.id
      });
    }
    booking.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveStore(store);
    emitToUsers([booking.customerId, booking.providerId], "booking_updated", booking);
    res.json({ booking, disputeStatus: booking.disputeStatus });
  }
);

// server.ts
var PORT = Number(process.env.PORT || 3e3);
var isProduction = process.env.NODE_ENV === "production";
var allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000,http://localhost:8081").split(",").map((s) => s.trim()).filter(Boolean);
async function startServer() {
  loadStore();
  const app = express2();
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(
    express2.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        if (req.originalUrl.startsWith("/api/webhooks/")) {
          req.rawBody = Buffer.from(buf);
        }
      }
    })
  );
  app.use("/api", apiRouter);
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express2.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api")) {
        next();
        return;
      }
      res.sendFile(path2.join(distDir, "index.html"));
    });
  }
  app.use((err, _req, res, _next) => {
    console.error("[server-error]", err);
    res.status(500).json({ error: "An unexpected server error occurred." });
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cova server listening on http://localhost:${PORT} (${isProduction ? "production" : "development"})`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start Cova server:", err);
  process.exit(1);
});
