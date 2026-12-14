-- ============================================================
-- PHASE 12: SEO FOR STAY PAGES  --  Supabase Dashboard > SQL Editor
--
-- New columns, all nullable, nothing removed:
--
--   hotels.seo_title, hotels.seo_description
--   properties.seo_title, properties.seo_description
--       Written in the admin. When filled they replace the title and meta
--       description the site builds for the stay's page. Empty = generated.
--
--   hotels.hotel_type_id    Nuitee's hotel type (resort, riad, B&B, villa,
--                           tent camp, ...), written by every sync
--   hotels.photo_captions   Nuitee's caption of each photo ("pool",
--                           "building"), same order as photos; '' for none
--   hotels.checkin_time     "15:00": check-in from
--   hotels.checkout_time    "12:00": check-out until
--       Written by the sync when it fetches a stay's details. The first
--       "Sync now" after this phase fetches them for every stay (one or two
--       presses, or the nightly sync).
--
-- Run this BEFORE merging the code that uses it. Until then the current
-- site keeps working: every change here is an added column.
--
-- SECURITY: the public key may additionally read these columns (the stay
-- pages show them). Writes stay service-role only, as in phases 10 and 11.
--
-- Safe to re-run. Undo with supabase-phase12-seo-ROLLBACK.sql.
-- ============================================================

BEGIN;

ALTER TABLE public.hotels
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text,
  ADD COLUMN IF NOT EXISTS hotel_type_id integer,
  ADD COLUMN IF NOT EXISTS photo_captions text[],
  ADD COLUMN IF NOT EXISTS checkin_time text,
  ADD COLUMN IF NOT EXISTS checkout_time text;

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS seo_title text,
  ADD COLUMN IF NOT EXISTS seo_description text;

-- Same limits as the admin form, so nothing longer can be saved by mistake.
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_seo_title_length;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_seo_title_length CHECK (char_length(seo_title) <= 120);
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_seo_description_length;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_seo_description_length CHECK (char_length(seo_description) <= 320);
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_seo_title_length;
ALTER TABLE public.properties ADD CONSTRAINT properties_seo_title_length CHECK (char_length(seo_title) <= 120);
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_seo_description_length;
ALTER TABLE public.properties ADD CONSTRAINT properties_seo_description_length CHECK (char_length(seo_description) <= 320);

GRANT SELECT (seo_title, seo_description, hotel_type_id, photo_captions, checkin_time, checkout_time)
  ON public.hotels TO anon, authenticated;
GRANT SELECT (seo_title, seo_description) ON public.properties TO anon, authenticated;

COMMIT;
