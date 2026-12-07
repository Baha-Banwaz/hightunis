-- ============================================================
-- PHASE 8: AI TRIP PLANNER  --  Supabase Dashboard > SQL Editor
--
-- Adds the data the homepage trip planner reads and writes:
--
--   destinations        where we search, with coordinates and a radius
--   partner_stays       our own villas, dars and desert camps
--   transfer_prices     what we charge to drive guests between destinations
--   planner_sessions    one row per planner conversation
--   planner_messages    every turn of that conversation (the model's full
--                       content blocks, tool calls and results)
--
-- and two columns on public.inquiries, so a "Request this plan" lands in the
-- existing admin inbox with the plan attached.
--
-- ############################################################
-- #  SECURITY MODEL: NOTHING HERE IS PUBLIC                   #
-- ############################################################
--   Every new table has RLS enabled, no policies, and no grants to anon or
--   authenticated. Only the service role (the /api/planner routes) can
--   read or write them. That keeps the conversation logs private, and it
--   means a partner's nightly rate or a transfer price can only reach a
--   browser through a plan the server built.
--
--   Supabase grants new tables to anon by default, so the REVOKEs below are
--   what actually closes them. RLS without the REVOKE would still block
--   reads (no policy = no rows), but the column-privacy migration made
--   "no grant" the rule in this project, and these tables follow it.
--
-- Safe to re-run: every statement is IF NOT EXISTS / ON CONFLICT DO NOTHING.
-- It does not modify or delete any existing row.
-- ============================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------
-- 1. destinations
--    Searched by coordinates and radius, never by city name: LiteAPI lists
--    Djerba hotels under Midoun, Mezraia, Houmt Souk and so on, so a
--    cityName search misses most of the island.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.destinations (
  id                     uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug                   text NOT NULL UNIQUE,
  name                   text NOT NULL,
  lat                    double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng                    double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  radius_m               integer NOT NULL CHECK (radius_m > 0 AND radius_m <= 300000),
  -- Viator's numeric destination id. Null until the Viator account is
  -- approved; the planner then simply returns no experiences for it.
  viator_destination_id  text,
  active                 boolean NOT NULL DEFAULT true,
  created_at             timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.destinations (slug, name, lat, lng, radius_m) VALUES
  ('djerba',              'Djerba',                      33.82,  10.95,   30000),
  ('tunis-sidi-bou-said', 'Tunis & Sidi Bou Said',       36.85,  10.25,   25000),
  ('hammamet',            'Hammamet',                    36.40,  10.60,   20000),
  ('sousse',              'Sousse',                      35.83,  10.63,   20000),
  ('mahdia',              'Mahdia',                      35.504, 11.062,  15000),
  ('tozeur',              'Tozeur',                      33.92,   8.13,   60000),
  ('sahara',              'Sahara (Douz & Ksar Ghilane)', 33.22,   9.33,  60000)
ON CONFLICT (slug) DO NOTHING;


-- ------------------------------------------------------------
-- 2. partner_stays
--    Our own properties. The planner lists these before any LiteAPI hotel
--    when they fit the dates and the party size.
--    property_id optionally links a stay to its public listing page.
--    ical_url is stored now; the sync that blocks dates comes later.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.partner_stays (
  id                   uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name                 text NOT NULL,
  destination_id       uuid NOT NULL REFERENCES public.destinations(id) ON DELETE RESTRICT,
  type                 text NOT NULL
                       CHECK (type IN ('villa','dar','desert_camp','riad','apartment','guesthouse','boutique_hotel')),
  description          text,
  -- An array of absolute https URLs, first one is the cover.
  photos               jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(photos) = 'array'),
  price_per_night_eur  numeric(10,2) NOT NULL CHECK (price_per_night_eur > 0),
  max_guests           integer NOT NULL CHECK (max_guests > 0),
  ical_url             text,
  property_id          uuid REFERENCES public.properties(id) ON DELETE SET NULL,
  active               boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_stays_destination
  ON public.partner_stays (destination_id) WHERE active;


-- ------------------------------------------------------------
-- 3. transfer_prices
--    One row per route and vehicle. A route is looked up in both
--    directions, so Djerba -> Tozeur also prices Tozeur -> Djerba.
--    The seed rows are PLACEHOLDERS (is_placeholder = true): edit the
--    prices and set is_placeholder = false as you confirm each one.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transfer_prices (
  id                   uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_destination_id  uuid NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  to_destination_id    uuid NOT NULL REFERENCES public.destinations(id) ON DELETE CASCADE,
  vehicle              text NOT NULL CHECK (vehicle IN ('sedan','van','4x4')),
  max_guests           integer NOT NULL CHECK (max_guests > 0),
  price_eur            numeric(10,2) NOT NULL CHECK (price_eur >= 0),
  duration_minutes     integer,
  is_placeholder       boolean NOT NULL DEFAULT true,
  active               boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT transfer_prices_distinct_ends CHECK (from_destination_id <> to_destination_id),
  CONSTRAINT transfer_prices_route_vehicle UNIQUE (from_destination_id, to_destination_id, vehicle)
);

-- Placeholder prices: guests see "Price on request" until you set a real price
-- and is_placeholder = false. The figures only pick the cheapest vehicle mix.
INSERT INTO public.transfer_prices
  (from_destination_id, to_destination_id, vehicle, max_guests, price_eur, duration_minutes)
SELECT f.id, t.id, v.vehicle, v.max_guests, v.price, r.minutes
FROM (VALUES
  ('tunis-sidi-bou-said', 'hammamet',  70, 150, 60),
  ('tunis-sidi-bou-said', 'sousse',   130, 220, 120),
  ('tunis-sidi-bou-said', 'mahdia',   180, 260, 150),
  ('tunis-sidi-bou-said', 'tozeur',   430, 520, 330),
  ('tunis-sidi-bou-said', 'djerba',   480, 560, 360),
  ('hammamet',            'sousse',    80, 130, 75),
  ('sousse',              'mahdia',    60, 90,  50),
  ('mahdia',              'djerba',   300, 360, 240),
  ('djerba',              'tozeur',   280, 340, 240),
  ('djerba',              'sahara',   260, 320, 180),
  ('tozeur',              'sahara',   150, 200, 120),
  -- Added in phase 8c, so a fresh install has every route:
  ('tunis-sidi-bou-said', 'sahara',   500, 600, 360),
  ('hammamet',            'mahdia',   120, 180, 105),
  ('hammamet',            'tozeur',   400, 490, 300),
  ('hammamet',            'djerba',   430, 520, 300),
  ('hammamet',            'sahara',   450, 540, 330),
  ('sousse',              'tozeur',   330, 400, 255),
  ('sousse',              'djerba',   350, 420, 240),
  ('sousse',              'sahara',   370, 450, 270),
  ('mahdia',              'tozeur',   330, 400, 270),
  ('mahdia',              'sahara',   330, 400, 240)
) AS r(from_slug, to_slug, sedan_price, van_price, minutes)
JOIN public.destinations f ON f.slug = r.from_slug
JOIN public.destinations t ON t.slug = r.to_slug
CROSS JOIN LATERAL (VALUES
  ('sedan', 3, r.sedan_price),
  ('van',   7, r.van_price)
) AS v(vehicle, max_guests, price)
ON CONFLICT (from_destination_id, to_destination_id, vehicle) DO NOTHING;


-- ------------------------------------------------------------
-- 4. planner_sessions / planner_messages
--    ip_hash is a salted SHA-256 of the client address, never the address
--    itself. It exists for the per-IP rate limit and nothing else.
--    planner_messages.content holds the exact content blocks sent to and
--    returned by the model; the conversation is rebuilt from it on every
--    turn, append-only.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.planner_sessions (
  id              uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  ip_hash         text NOT NULL,
  turn_count      integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_active_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_planner_sessions_ip_recent
  ON public.planner_sessions (ip_hash, last_active_at DESC);

CREATE TABLE IF NOT EXISTS public.planner_messages (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id  uuid NOT NULL REFERENCES public.planner_sessions(id) ON DELETE CASCADE,
  -- 'user' rows with a guest message are what the rate limit counts.
  role        text NOT NULL CHECK (role IN ('user','assistant')),
  -- true for a user row typed by the guest, false for one carrying tool results.
  is_guest_turn boolean NOT NULL DEFAULT false,
  content     jsonb NOT NULL,
  -- The plan the server validated and priced on this turn, if any.
  plan        jsonb,
  tool_calls  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_planner_messages_session
  ON public.planner_messages (session_id, id);
CREATE INDEX IF NOT EXISTS idx_planner_messages_guest_turns
  ON public.planner_messages (created_at) WHERE is_guest_turn;


-- ------------------------------------------------------------
-- 5. inquiries: attach the plan
--    A planner request is an ordinary inquiry (type 'AI trip plan',
--    status 'new') so it appears in /admin with the existing workflow. The
--    readable summary goes in message; the structured plan goes here.
-- ------------------------------------------------------------
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS plan jsonb;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS planner_session_id uuid
  REFERENCES public.planner_sessions(id) ON DELETE SET NULL;


-- ------------------------------------------------------------
-- 6. Lock everything down.
-- ------------------------------------------------------------
ALTER TABLE public.destinations      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_stays     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfer_prices   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_sessions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_messages  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.destinations      FROM anon, authenticated;
REVOKE ALL ON public.partner_stays     FROM anon, authenticated;
REVOKE ALL ON public.transfer_prices   FROM anon, authenticated;
REVOKE ALL ON public.planner_sessions  FROM anon, authenticated;
REVOKE ALL ON public.planner_messages  FROM anon, authenticated;
-- inquiries is already sealed by supabase-migration-column-privacy.sql;
-- re-stated so the two new columns cannot be exposed by an old grant.
REVOKE ALL ON public.inquiries         FROM anon, authenticated;

COMMIT;


-- ============================================================
-- VERIFY  --  run these after the transaction above commits
-- ============================================================

-- 1. Seven destinations.
--    Expect: 7
SELECT count(*) AS destinations FROM public.destinations;

-- 2. Placeholder transfers: 42 rows (21 routes x 2 vehicles), all placeholders,
--    shown to guests as "Price on request" until is_placeholder = false.
SELECT count(*) AS transfers, bool_and(is_placeholder) AS all_placeholder
FROM public.transfer_prices;

-- 3. RLS on, and no grants to the public roles on any planner table.
--    Expect: rowsecurity = true for each, and zero rows from the second query.
SELECT relname, relrowsecurity AS rowsecurity
FROM pg_class
WHERE relname IN ('destinations','partner_stays','transfer_prices','planner_sessions','planner_messages','inquiries')
  AND relnamespace = 'public'::regnamespace;

SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('destinations','partner_stays','transfer_prices','planner_sessions','planner_messages','inquiries')
  AND grantee IN ('anon','authenticated');

-- 4. The two new inquiry columns.
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'inquiries'
  AND column_name IN ('plan','planner_session_id');
