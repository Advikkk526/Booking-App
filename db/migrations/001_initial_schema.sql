-- Migration: 001_initial_schema.sql
-- Target dialect: PostgreSQL 15+
-- Description: Core schema for Cova booking & service platform.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_role AS ENUM ('customer', 'provider');
CREATE TYPE booking_status AS ENUM ('pending_payment', 'confirmed', 'completed', 'cancelled');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'refunded', 'failed');
CREATE TYPE payment_provider AS ENUM ('stripe_sandbox', 'razorpay_sandbox');

CREATE TABLE IF NOT EXISTS users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  name              TEXT NOT NULL,
  role              user_role NOT NULL DEFAULT 'customer',
  phone             TEXT NOT NULL DEFAULT '',
  bio               TEXT NOT NULL DEFAULT '',
  location          TEXT NOT NULL DEFAULT '',
  avatar_url        TEXT NOT NULL DEFAULT '',
  push_token        TEXT,
  email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  push_notifications  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listings (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title             TEXT NOT NULL,
  subtitle          TEXT NOT NULL,
  category          TEXT NOT NULL,
  description       TEXT NOT NULL,
  location          TEXT NOT NULL,
  price_cents       INTEGER NOT NULL CHECK (price_cents > 0),
  currency          CHAR(3) NOT NULL DEFAULT 'USD',
  duration_minutes  INTEGER NOT NULL CHECK (duration_minutes >= 15),
  capacity          INTEGER NOT NULL DEFAULT 1 CHECK (capacity >= 1),
  rating            NUMERIC(2,1) NOT NULL DEFAULT 5.0,
  review_count      INTEGER NOT NULL DEFAULT 0,
  image_url         TEXT,
  highlights        JSONB NOT NULL DEFAULT '[]'::jsonb,
  available_slots   JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code      TEXT NOT NULL UNIQUE,
  listing_id          UUID NOT NULL REFERENCES listings(id) ON DELETE RESTRICT,
  customer_id         UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider_id         UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  booking_date        DATE NOT NULL,
  time_slot           VARCHAR(5) NOT NULL,
  duration_minutes    INTEGER NOT NULL,
  guests              INTEGER NOT NULL DEFAULT 1,
  notes               TEXT NOT NULL DEFAULT '',
  subtotal_cents      INTEGER NOT NULL,
  service_fee_cents   INTEGER NOT NULL,
  total_cents         INTEGER NOT NULL,
  currency            CHAR(3) NOT NULL DEFAULT 'USD',
  status              booking_status NOT NULL DEFAULT 'pending_payment',
  payment_status      payment_status NOT NULL DEFAULT 'pending',
  payment_provider    payment_provider NOT NULL DEFAULT 'stripe_sandbox',
  payment_intent_id   TEXT,
  card_last4          CHAR(4),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS bookings_unique_active_slot
  ON bookings (listing_id, booking_date, time_slot)
  WHERE status <> 'cancelled';

CREATE TABLE IF NOT EXISTS invoices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number    TEXT NOT NULL UNIQUE,
  booking_id        UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  customer_id       UUID NOT NULL REFERENCES users(id),
  status            payment_status NOT NULL,
  payment_provider  payment_provider NOT NULL,
  payment_ref       TEXT NOT NULL,
  card_last4        CHAR(4) NOT NULL,
  items             JSONB NOT NULL,
  subtotal_cents    INTEGER NOT NULL,
  service_fee_cents INTEGER NOT NULL,
  total_cents       INTEGER NOT NULL,
  currency          CHAR(3) NOT NULL DEFAULT 'USD',
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at           TIMESTAMPTZ,
  refunded_at       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS messages_booking_idx ON messages (booking_id, created_at ASC);

CREATE TABLE IF NOT EXISTS notifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type          TEXT NOT NULL,
  title         TEXT NOT NULL,
  body          TEXT NOT NULL,
  booking_id    UUID REFERENCES bookings(id) ON DELETE SET NULL,
  read          BOOLEAN NOT NULL DEFAULT FALSE,
  email_queued  BOOLEAN NOT NULL DEFAULT FALSE,
  push_queued   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at DESC);
