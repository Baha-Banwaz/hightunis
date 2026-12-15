-- ============================================================
-- PHASE 13: THE HIGHTUNIS GUIDE ON STAY PAGES  --  Supabase Dashboard > SQL Editor
--
-- New columns on public.hotels, all nullable, nothing removed:
--
--   guide_best_for       text     "Best for" line: who the stay suits
--   guide_body           text     the write-up, in markdown (paragraphs,
--                                 "- " lists, **bold**, links)
--   guide_good_to_know   text[]   the "Good to know" list
--   guide_faqs           jsonb    the FAQs: [{"q": "...", "a": "..."}]
--
-- A stay with guide_body shows "The HighTunis guide" on its page, instead of
-- the partner's "About the hotel" text, plus FAQPage structured data. Stays
-- without it are unchanged. The fields are edited in Admin > Stays.
--
-- The ten approved write-ups are NOT written here: the next "Sync now" (or
-- the nightly sync) seeds them from the code, filling only empty fields, so
-- it is safe to run any number of times and never undoes an admin edit. It
-- also fills seo_description for those ten where it is empty, rebuilds their
-- pages and sends them to IndexNow.
--
-- Run before or after merging the code that uses it: until it runs, the site
-- reads stays without these columns and shows them as before.
--
-- SECURITY: the public key may additionally read these four columns (the
-- stay pages show them). Writes stay service-role only, as in phases 10-12.
--
-- Safe to re-run. Undo with supabase-phase13-stay-guides-ROLLBACK.sql.
-- ============================================================

BEGIN;

ALTER TABLE public.hotels
  ADD COLUMN IF NOT EXISTS guide_best_for text,
  ADD COLUMN IF NOT EXISTS guide_body text,
  ADD COLUMN IF NOT EXISTS guide_good_to_know text[],
  ADD COLUMN IF NOT EXISTS guide_faqs jsonb;

-- Same limits as the admin form, so nothing bigger or malformed is saved by mistake.
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_best_for_length;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_guide_best_for_length CHECK (char_length(guide_best_for) <= 400);
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_body_length;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_guide_body_length CHECK (char_length(guide_body) <= 20000);
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_good_to_know_size;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_guide_good_to_know_size CHECK (cardinality(guide_good_to_know) <= 30);
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_faqs_shape;
ALTER TABLE public.hotels ADD CONSTRAINT hotels_guide_faqs_shape
  CHECK (guide_faqs IS NULL OR (jsonb_typeof(guide_faqs) = 'array' AND jsonb_array_length(guide_faqs) <= 30));

GRANT SELECT (guide_best_for, guide_body, guide_good_to_know, guide_faqs)
  ON public.hotels TO anon, authenticated;

COMMIT;

-- Check (read-only): the four columns exist, and which of the ten stays have
-- a guide yet (all "no" until the first sync after this file).
SELECT slug,
       guide_body IS NOT NULL AS has_guide,
       coalesce(jsonb_array_length(guide_faqs), 0) AS faqs,
       char_length(seo_description) AS seo_description_length
FROM public.hotels
WHERE slug IN ('dar-el-jeld-hotel-and-spa', 'the-residence-tunis', 'four-seasons-hotel-tunis',
               'iberostar-selection-royal-el-mansour', 'la-cigale-tabarka', 'iberostar-waves-mehari-djerba',
               'royal-azur-thalassa', 'dar-said', 'dar-ben-gacem', 'the-residence-douz')
ORDER BY slug;
