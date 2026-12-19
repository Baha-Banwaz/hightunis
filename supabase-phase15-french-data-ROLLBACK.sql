-- ============================================================
-- ROLLBACK OF supabase-phase15-french-data.sql  --  SQL Editor
--
-- Empties the French text that file wrote: the rows it marked with
-- fr_translated_at = 2026-12-19T12:00:00Z that are still French written by the
-- machine. French edited and saved in Admin since, or translated again by the
-- nightly job, has another status or time and is kept.
--
-- The French pages then show the English text again for those rows (within
-- an hour), and the nightly job or "Translate to French" in Admin translates
-- them again. If some of these rows had machine French before the file ran,
-- that is emptied too, not brought back; the job translates them again.
--
-- The French columns themselves stay (supabase-phase15-french-ROLLBACK.sql
-- removes those). Safe to re-run.
-- ============================================================

BEGIN;

-- region guides (2 written by the file)
UPDATE public.guides SET
  title_fr = NULL,
  heading_fr = NULL,
  meta_description_fr = NULL,
  body_fr = NULL,
  faqs_fr = NULL,
  fr_status = NULL,
  fr_source_hash = NULL,
  fr_translated_at = NULL
WHERE fr_status = 'machine' AND fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz;

-- stays (157 written by the file)
UPDATE public.hotels SET
  description_fr = NULL,
  facilities_fr = NULL,
  seo_title_fr = NULL,
  seo_description_fr = NULL,
  guide_best_for_fr = NULL,
  guide_body_fr = NULL,
  guide_good_to_know_fr = NULL,
  guide_faqs_fr = NULL,
  fr_description_source = NULL,
  fr_status = NULL,
  fr_source_hash = NULL,
  fr_translated_at = NULL
WHERE fr_status = 'machine' AND fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz;

-- agency services (6 written by the file)
UPDATE public.services SET
  title_fr = NULL,
  description_fr = NULL,
  fr_status = NULL,
  fr_source_hash = NULL,
  fr_translated_at = NULL
WHERE fr_status = 'machine' AND fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz;

COMMIT;

-- Check (read-only): expect 0 on every line.
SELECT 'guides' AS "table", count(*) AS still_from_the_file FROM public.guides WHERE fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz
UNION ALL
SELECT 'hotels', count(*) FROM public.hotels WHERE fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz
UNION ALL
SELECT 'services', count(*) FROM public.services WHERE fr_translated_at = '2026-12-19T12:00:00Z'::timestamptz;
