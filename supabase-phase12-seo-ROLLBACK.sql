-- ============================================================
-- ROLLBACK OF PHASE 12 (SEO for stay pages)  --  Supabase Dashboard > SQL Editor
--
-- Removes the phase-12 columns and whatever they hold: the custom SEO
-- titles and descriptions written in the admin are lost, and the photo
-- captions, hotel types and check-in times come back with the next sync
-- only if phase 12 is run again.
-- Run it only after the phase-12 code is reverted: the stay pages and the
-- sync read and write these columns.
-- ============================================================

BEGIN;

REVOKE SELECT (seo_title, seo_description, hotel_type_id, photo_captions, checkin_time, checkout_time)
  ON public.hotels FROM anon, authenticated;
REVOKE SELECT (seo_title, seo_description) ON public.properties FROM anon, authenticated;

ALTER TABLE public.hotels
  DROP CONSTRAINT IF EXISTS hotels_seo_title_length,
  DROP CONSTRAINT IF EXISTS hotels_seo_description_length,
  DROP COLUMN IF EXISTS seo_title,
  DROP COLUMN IF EXISTS seo_description,
  DROP COLUMN IF EXISTS hotel_type_id,
  DROP COLUMN IF EXISTS photo_captions,
  DROP COLUMN IF EXISTS checkin_time,
  DROP COLUMN IF EXISTS checkout_time;

ALTER TABLE public.properties
  DROP CONSTRAINT IF EXISTS properties_seo_title_length,
  DROP CONSTRAINT IF EXISTS properties_seo_description_length,
  DROP COLUMN IF EXISTS seo_title,
  DROP COLUMN IF EXISTS seo_description;

COMMIT;
