-- ============================================================
--  VehicleBook — Supabase PostgreSQL Schema
--  Run this entire file in your Supabase SQL Editor
--  Dashboard → SQL Editor → New Query → Paste → Run
-- ============================================================

-- ── Enable UUID extension ─────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
--  TABLES
-- ============================================================

-- ── profiles ──────────────────────────────────────────────────
-- Extends auth.users (Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id                   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name            TEXT,
  phone                TEXT,
  role                 TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  verification_status  TEXT NOT NULL DEFAULT 'pending'  CHECK (verification_status IN ('pending','verified','rejected')),
  rental_credits       INTEGER NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── documents ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.documents (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type         TEXT NOT NULL CHECK (type IN ('driving_license','aadhar_card')),
  file_url     TEXT NOT NULL,
  uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, type)
);

-- ── vehicles ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vehicles (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name             TEXT NOT NULL,
  type             TEXT NOT NULL CHECK (type IN ('bike','car')),
  fuel             TEXT NOT NULL CHECK (fuel IN ('petrol','ev')),
  hourly_rate      NUMERIC(10,2) NOT NULL,
  security_deposit NUMERIC(10,2) NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','booked','in_transit','maintenance')),
  image_url        TEXT,
  description      TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── bookings ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bookings (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_id  UUID NOT NULL REFERENCES public.vehicles(id),
  start_time  TIMESTAMPTZ,
  end_time    TIMESTAMPTZ,
  total_cost  NUMERIC(10,2) NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'reserved'
              CHECK (status IN ('reserved','active','in_transit','completed','cancelled')),
  invoice_url TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── trip_locations ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.trip_locations (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id  UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  latitude    FLOAT8 NOT NULL,
  longitude   FLOAT8 NOT NULL,
  is_sos      BOOLEAN NOT NULL DEFAULT FALSE,
  note        TEXT,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
--  INDEXES (for performance)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_bookings_user_id      ON public.bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_id   ON public.bookings(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status       ON public.bookings(status);
CREATE INDEX IF NOT EXISTS idx_trip_locations_booking ON public.trip_locations(booking_id);
CREATE INDEX IF NOT EXISTS idx_trip_locations_sos    ON public.trip_locations(is_sos) WHERE is_sos = TRUE;
CREATE INDEX IF NOT EXISTS idx_trip_locations_ts     ON public.trip_locations(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_documents_user_id     ON public.documents(user_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_status       ON public.vehicles(status);

-- ============================================================
--  ROW-LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_locations ENABLE ROW LEVEL SECURITY;

-- ── profiles policies ─────────────────────────────────────────
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Allow insert via trigger (see below)
CREATE POLICY "Allow profile creation"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- ── documents policies ────────────────────────────────────────
CREATE POLICY "Users can insert own documents"
  ON public.documents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can read own documents"
  ON public.documents FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all documents"
  ON public.documents FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ── vehicles policies ─────────────────────────────────────────
-- Public read for all authenticated users
CREATE POLICY "Authenticated users can view vehicles"
  ON public.vehicles FOR SELECT
  TO authenticated
  USING (TRUE);

-- Only admins can update vehicle status directly
CREATE POLICY "Admins can update vehicles"
  ON public.vehicles FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ── bookings policies ─────────────────────────────────────────
CREATE POLICY "Users can read own bookings"
  ON public.bookings FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND verification_status = 'verified'
    )
  );

CREATE POLICY "Users can update own bookings"
  ON public.bookings FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can read all bookings"
  ON public.bookings FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "Admins can update all bookings"
  ON public.bookings FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ── trip_locations policies ───────────────────────────────────
CREATE POLICY "Users can insert location for own active booking"
  ON public.trip_locations FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.bookings
      WHERE id = booking_id AND user_id = auth.uid() AND status IN ('active','in_transit')
    )
  );

CREATE POLICY "Users can read own trip locations"
  ON public.trip_locations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings
      WHERE id = booking_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can read all trip locations"
  ON public.trip_locations FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ============================================================
--  AUTO-CREATE PROFILE TRIGGER
--  Fires whenever a new user signs up via Supabase Auth
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, phone, role, verification_status)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'phone',
    'customer',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop old trigger if exists, then recreate
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ============================================================
--  SUPABASE REALTIME — Enable for live tracking
-- ============================================================
-- Run in SQL Editor:
ALTER PUBLICATION supabase_realtime ADD TABLE public.trip_locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.vehicles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;

-- ============================================================
--  STORAGE BUCKET — for KYC documents
--  Create this in Dashboard → Storage → New Bucket
--  Name: kyc-documents
--  Public: false (private bucket, URLs are signed)
-- ============================================================

-- ============================================================
--  SAMPLE VEHICLE DATA (run after schema is created)
-- ============================================================
INSERT INTO public.vehicles (name, type, fuel, hourly_rate, security_deposit, status, description) VALUES
  ('Honda Activa 6G',         'bike', 'petrol', 39,  500,  'available', 'Smooth city commuter, perfect for daily use.'),
  ('TVS iQube Electric',      'bike', 'ev',     49,  1000, 'available', 'Zero emissions, silent & powerful electric scooter.'),
  ('Royal Enfield Bullet 350','bike', 'petrol', 79,  2000, 'available', 'Classic cruiser for long rides & weekend getaways.'),
  ('Maruti Suzuki Swift',     'car',  'petrol', 129, 3000, 'available', 'Compact hatchback, great for city and highways.'),
  ('Tata Nexon EV',           'car',  'ev',     199, 5000, 'available', 'Premium electric SUV with 300km+ range.'),
  ('Honda City',              'car',  'petrol', 159, 4000, 'available', 'Comfortable sedan for business and leisure travel.'),
  ('Hyundai Creta',           'car',  'petrol', 179, 4500, 'available', 'Popular SUV with excellent ride quality.'),
  ('Ather 450X',              'bike', 'ev',     59,  1500, 'available', 'Performance electric scooter with smartphone connectivity.')
ON CONFLICT DO NOTHING;

-- ============================================================
--  CREATE FIRST ADMIN USER
--  1. Sign up normally via the app
--  2. Run the UPDATE below with your user's UUID
--  Find UUID in: Dashboard → Auth → Users
-- ============================================================
-- UPDATE public.profiles
-- SET role = 'admin', verification_status = 'verified'
-- WHERE id = 'YOUR-USER-UUID-HERE';
