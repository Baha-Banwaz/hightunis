-- ============================================================
-- ROLLBACK OF PHASE 15 (supabase-phase15-french.sql)  --  SQL Editor
--
-- Removes every French column, and with them all French text (translated or
-- edited in the admin since), and the language of each enquiry.
--
-- The English site does not use these columns, so it is unaffected. The
-- French pages keep working without them: they show the English text. Run
-- it only once the code that writes French text (the Admin button and the
-- nightly job) is gone too, or the next run fails on the missing columns
-- and says so in the logs.
-- ============================================================

BEGIN;

ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_lengths;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_faqs_fr_shape;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_status_values;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_description_source_values;
ALTER TABLE public.hotels
  DROP COLUMN IF EXISTS description_fr,
  DROP COLUMN IF EXISTS facilities_fr,
  DROP COLUMN IF EXISTS seo_title_fr,
  DROP COLUMN IF EXISTS seo_description_fr,
  DROP COLUMN IF EXISTS guide_best_for_fr,
  DROP COLUMN IF EXISTS guide_body_fr,
  DROP COLUMN IF EXISTS guide_good_to_know_fr,
  DROP COLUMN IF EXISTS guide_faqs_fr,
  DROP COLUMN IF EXISTS fr_status,
  DROP COLUMN IF EXISTS fr_source_hash,
  DROP COLUMN IF EXISTS fr_translated_at,
  DROP COLUMN IF EXISTS fr_description_source;

ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_fr_lengths;
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_faqs_fr_shape;
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_fr_status_values;
ALTER TABLE public.guides
  DROP COLUMN IF EXISTS title_fr,
  DROP COLUMN IF EXISTS heading_fr,
  DROP COLUMN IF EXISTS meta_description_fr,
  DROP COLUMN IF EXISTS body_fr,
  DROP COLUMN IF EXISTS faqs_fr,
  DROP COLUMN IF EXISTS fr_status,
  DROP COLUMN IF EXISTS fr_source_hash,
  DROP COLUMN IF EXISTS fr_translated_at;

ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_fr_lengths;
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_fr_status_values;
ALTER TABLE public.properties
  DROP COLUMN IF EXISTS description_fr,
  DROP COLUMN IF EXISTS seo_title_fr,
  DROP COLUMN IF EXISTS seo_description_fr,
  DROP COLUMN IF EXISTS fr_status,
  DROP COLUMN IF EXISTS fr_source_hash,
  DROP COLUMN IF EXISTS fr_translated_at;

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_fr_lengths;
ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_fr_status_values;
ALTER TABLE public.services
  DROP COLUMN IF EXISTS title_fr,
  DROP COLUMN IF EXISTS description_fr,
  DROP COLUMN IF EXISTS fr_status,
  DROP COLUMN IF EXISTS fr_source_hash,
  DROP COLUMN IF EXISTS fr_translated_at;

ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_locale_values;
ALTER TABLE public.inquiries DROP COLUMN IF EXISTS locale;

COMMIT;

-- Check (read-only): expect 0 rows.
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name IN ('hotels', 'guides', 'properties', 'services')
       AND (column_name LIKE '%\_fr' ESCAPE '\' OR column_name LIKE 'fr\_%' ESCAPE '\'))
    OR (table_name = 'inquiries' AND column_name = 'locale')
  );
