-- ============================================================
-- PHASE 15: THE FRENCH SITE (/fr)  --  Supabase Dashboard > SQL Editor
--
-- Only ADDS columns; nothing is changed or removed. The English site does
-- not read any of them, so running this changes nothing for visitors.
--
-- public.hotels (the stays):
--   description_fr        text[]  the description, paragraph by paragraph
--   facilities_fr         text[]  the facilities, in the same order
--   seo_title_fr          text    overrides the French title template
--   seo_description_fr    text    overrides the French description template
--   guide_best_for_fr     text    the HighTunis guide, in French
--   guide_body_fr         text
--   guide_good_to_know_fr text[]
--   guide_faqs_fr         jsonb   [{"q": "...", "a": "..."}]
--
-- public.guides (/guides):   title_fr, heading_fr, meta_description_fr,
--                            body_fr, faqs_fr
-- public.properties (our own estates): description_fr, seo_title_fr,
--                            seo_description_fr
-- public.services (/services): title_fr, description_fr
--
-- Bookkeeping for the translation job, on hotels, guides, properties and
-- services (admin only, never readable with the public key):
--   fr_status        'machine'  translated automatically
--                    'reviewed' checked by a person: never overwritten
--                    'stale'    reviewed, but the English changed since
--   fr_source_hash   a fingerprint of the English the French was made from,
--                    so the nightly job translates only what changed
--   fr_translated_at when the French was last written
-- And on hotels only:
--   fr_description_source  'nuitee' (Nuitee's own French) or 'claude'
--
-- public.inquiries:
--   locale  'en' or 'fr': which site the enquiry was sent from. Every
--           existing enquiry becomes 'en'. Admin shows a FR badge.
--
-- Empty French fields are fine: a French page shows the English text for
-- any field that has no French yet. The text itself is written by
-- "Translate to French" in Admin and the nightly job, not by this file.
--
-- SECURITY: the public key may additionally read the French text columns
-- (the /fr pages show them). The bookkeeping columns and inquiries stay
-- service-role only, as before.
--
-- Safe to re-run. Undo with supabase-phase15-french-ROLLBACK.sql.
-- ============================================================

BEGIN;

-- ---------- hotels ----------
ALTER TABLE public.hotels
  ADD COLUMN IF NOT EXISTS description_fr text[],
  ADD COLUMN IF NOT EXISTS facilities_fr text[],
  ADD COLUMN IF NOT EXISTS seo_title_fr text,
  ADD COLUMN IF NOT EXISTS seo_description_fr text,
  ADD COLUMN IF NOT EXISTS guide_best_for_fr text,
  ADD COLUMN IF NOT EXISTS guide_body_fr text,
  ADD COLUMN IF NOT EXISTS guide_good_to_know_fr text[],
  ADD COLUMN IF NOT EXISTS guide_faqs_fr jsonb,
  ADD COLUMN IF NOT EXISTS fr_status text,
  ADD COLUMN IF NOT EXISTS fr_source_hash text,
  ADD COLUMN IF NOT EXISTS fr_translated_at timestamptz,
  ADD COLUMN IF NOT EXISTS fr_description_source text;

-- The same limits as the English columns.
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_lengths;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_fr_lengths CHECK (
  coalesce(cardinality(description_fr), 0) <= 60
  AND coalesce(cardinality(facilities_fr), 0) <= 300
  AND coalesce(char_length(seo_title_fr), 0) <= 120
  AND coalesce(char_length(seo_description_fr), 0) <= 320
  AND coalesce(char_length(guide_best_for_fr), 0) <= 400
  AND coalesce(char_length(guide_body_fr), 0) <= 20000
  AND coalesce(cardinality(guide_good_to_know_fr), 0) <= 30
);
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_faqs_fr_shape;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_guide_faqs_fr_shape
  CHECK (guide_faqs_fr IS NULL OR (jsonb_typeof(guide_faqs_fr) = 'array' AND jsonb_array_length(guide_faqs_fr) <= 30));
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_status_values;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_fr_status_values
  CHECK (fr_status IS NULL OR fr_status IN ('machine', 'reviewed', 'stale'));
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_fr_description_source_values;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_fr_description_source_values
  CHECK (fr_description_source IS NULL OR fr_description_source IN ('nuitee', 'claude'));

GRANT SELECT (description_fr, facilities_fr, seo_title_fr, seo_description_fr,
              guide_best_for_fr, guide_body_fr, guide_good_to_know_fr, guide_faqs_fr)
  ON public.hotels TO anon, authenticated;

-- ---------- guides ----------
ALTER TABLE public.guides
  ADD COLUMN IF NOT EXISTS title_fr text,
  ADD COLUMN IF NOT EXISTS heading_fr text,
  ADD COLUMN IF NOT EXISTS meta_description_fr text,
  ADD COLUMN IF NOT EXISTS body_fr text,
  ADD COLUMN IF NOT EXISTS faqs_fr jsonb,
  ADD COLUMN IF NOT EXISTS fr_status text,
  ADD COLUMN IF NOT EXISTS fr_source_hash text,
  ADD COLUMN IF NOT EXISTS fr_translated_at timestamptz;

ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_fr_lengths;
ALTER TABLE public.guides ADD CONSTRAINT guides_fr_lengths CHECK (
  coalesce(char_length(title_fr), 0) <= 200
  AND coalesce(char_length(heading_fr), 0) <= 200
  AND coalesce(char_length(meta_description_fr), 0) <= 320
  AND coalesce(char_length(body_fr), 0) <= 60000
);
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_faqs_fr_shape;
ALTER TABLE public.guides ADD CONSTRAINT guides_faqs_fr_shape
  CHECK (faqs_fr IS NULL OR (jsonb_typeof(faqs_fr) = 'array' AND jsonb_array_length(faqs_fr) <= 30));
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_fr_status_values;
ALTER TABLE public.guides ADD CONSTRAINT guides_fr_status_values
  CHECK (fr_status IS NULL OR fr_status IN ('machine', 'reviewed', 'stale'));

GRANT SELECT (title_fr, heading_fr, meta_description_fr, body_fr, faqs_fr)
  ON public.guides TO anon, authenticated;

-- ---------- properties (our own estates) ----------
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS description_fr text,
  ADD COLUMN IF NOT EXISTS seo_title_fr text,
  ADD COLUMN IF NOT EXISTS seo_description_fr text,
  ADD COLUMN IF NOT EXISTS fr_status text,
  ADD COLUMN IF NOT EXISTS fr_source_hash text,
  ADD COLUMN IF NOT EXISTS fr_translated_at timestamptz;

ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_fr_lengths;
ALTER TABLE public.properties ADD CONSTRAINT properties_fr_lengths CHECK (
  coalesce(char_length(description_fr), 0) <= 20000
  AND coalesce(char_length(seo_title_fr), 0) <= 120
  AND coalesce(char_length(seo_description_fr), 0) <= 320
);
ALTER TABLE public.properties DROP CONSTRAINT IF EXISTS properties_fr_status_values;
ALTER TABLE public.properties ADD CONSTRAINT properties_fr_status_values
  CHECK (fr_status IS NULL OR fr_status IN ('machine', 'reviewed', 'stale'));

GRANT SELECT (description_fr, seo_title_fr, seo_description_fr)
  ON public.properties TO anon, authenticated;

-- ---------- services (/services) ----------
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS title_fr text,
  ADD COLUMN IF NOT EXISTS description_fr text,
  ADD COLUMN IF NOT EXISTS fr_status text,
  ADD COLUMN IF NOT EXISTS fr_source_hash text,
  ADD COLUMN IF NOT EXISTS fr_translated_at timestamptz;

ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_fr_lengths;
ALTER TABLE public.services ADD CONSTRAINT services_fr_lengths CHECK (
  coalesce(char_length(title_fr), 0) <= 200
  AND coalesce(char_length(description_fr), 0) <= 5000
);
ALTER TABLE public.services DROP CONSTRAINT IF EXISTS services_fr_status_values;
ALTER TABLE public.services ADD CONSTRAINT services_fr_status_values
  CHECK (fr_status IS NULL OR fr_status IN ('machine', 'reviewed', 'stale'));

GRANT SELECT (title_fr, description_fr)
  ON public.services TO anon, authenticated;

-- ---------- inquiries ----------
-- Existing rows get 'en'. No grant: inquiries stay service-role only.
ALTER TABLE public.inquiries
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';
ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_locale_values;
ALTER TABLE public.inquiries ADD CONSTRAINT inquiries_locale_values CHECK (locale IN ('en', 'fr'));

COMMIT;

-- Check (read-only): every new column exists. Expect 32 rows:
-- hotels 12, guides 8, properties 6, services 5, inquiries 1.
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name IN ('hotels', 'guides', 'properties', 'services')
       AND (column_name LIKE '%\_fr' ESCAPE '\' OR column_name LIKE 'fr\_%' ESCAPE '\'))
    OR (table_name = 'inquiries' AND column_name = 'locale')
  )
ORDER BY table_name, column_name;
