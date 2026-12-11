-- ============================================================
-- PHASE 10: HOTELS FROM NUITEE (LITEAPI)  --  Supabase Dashboard > SQL Editor
--
-- Adds public.hotels: the hotels shown on the estates page (/listings) and
-- the homepage, synced from Nuitee once a day (and on "Sync now" in the
-- admin). Names, photos and descriptions live here; prices are never stored,
-- they are asked of Nuitee live when a page is opened.
--
--   synced from Nuitee   liteapi_id ... synced_at, in_feed
--   set in the admin     featured, featured_order, hidden
--
-- and inquiries.hotel_id, so an "Ask the concierge" request about a hotel
-- lands in the existing admin inbox with the hotel attached.
--
-- SECURITY MODEL
--   RLS on, one public read policy: rows the site shows (in_feed and not
--   hidden). Column-level grants, as the column-privacy migration made the
--   rule here: the public key can read only the columns the pages render.
--   Every write goes through the service role (the sync and the admin API).
--
-- Safe to re-run: IF NOT EXISTS everywhere, policies dropped and recreated.
-- Undo with supabase-phase10-hotels-ROLLBACK.sql.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.hotels (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  liteapi_id        text NOT NULL UNIQUE,
  slug              text NOT NULL UNIQUE,
  name              text NOT NULL,
  city              text,
  destination_slug  text NOT NULL,
  stars             numeric(2,1),
  rating            numeric(3,1),
  review_count      integer,
  address           text,
  lat               double precision,
  lng               double precision,
  chain             text,
  description       text[] NOT NULL DEFAULT '{}',
  photos            text[] NOT NULL DEFAULT '{}',
  facilities        text[] NOT NULL DEFAULT '{}',
  -- Still matches the filters at the last sync. A hotel that stops matching
  -- is kept (with the admin's choices) but leaves the site.
  in_feed           boolean NOT NULL DEFAULT true,
  featured          boolean NOT NULL DEFAULT false,
  featured_order    integer NOT NULL DEFAULT 0,
  hidden            boolean NOT NULL DEFAULT false,
  synced_at         timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hotels_shown ON public.hotels (featured DESC, featured_order, rating DESC)
  WHERE in_feed AND NOT hidden;

ALTER TABLE public.hotels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_shown_hotels" ON public.hotels;
CREATE POLICY "public_read_shown_hotels" ON public.hotels
  FOR SELECT TO anon, authenticated USING (in_feed AND NOT hidden);

-- Supabase grants new tables to anon by default: take that away, then give
-- back exactly the columns the public pages render.
REVOKE ALL ON public.hotels FROM anon, authenticated;
GRANT SELECT (id, liteapi_id, slug, name, city, destination_slug, stars, rating, review_count,
              address, lat, lng, chain, description, photos, facilities,
              in_feed, featured, featured_order, hidden)
  ON public.hotels TO anon, authenticated;

-- A concierge request about a hotel.
ALTER TABLE public.inquiries
  ADD COLUMN IF NOT EXISTS hotel_id uuid REFERENCES public.hotels(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_inquiries_hotel ON public.inquiries (hotel_id);

COMMIT;
