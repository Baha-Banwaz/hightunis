-- Phase 15 (French): export of the English the translation job reads.
--
-- READ ONLY: this changes nothing. It returns one value, "export": every row
-- the French translation job would translate, with exactly the columns and
-- filters it uses (lib/i18n/translate-job.ts), so the French written for the
-- first run is made from the text as it is stored now, and its fingerprint
-- (fr_source_hash) matches what the nightly job computes.
--
-- How to use: run it in the Supabase SQL editor, then download the result
-- (Export > Download CSV, or copy the one cell) and upload that file.

select json_build_object(
  'exported_at', now(),
  'guides', (
    select coalesce(json_agg(g order by g.slug), '[]'::json)
    from (
      select slug, title, heading, meta_description, body, faqs, fr_status, fr_source_hash
      from public.guides
    ) g
  ),
  'hotels', (
    select coalesce(json_agg(h order by h.slug), '[]'::json)
    from (
      select liteapi_id, slug, name, city, description, facilities, seo_title, seo_description,
             guide_best_for, guide_body, guide_good_to_know, guide_faqs, facilities_fr, fr_status, fr_source_hash
      from public.hotels
      where in_feed = true and hidden = false
    ) h
  ),
  'estates', (
    select coalesce(json_agg(p order by p.slug), '[]'::json)
    from (
      select id, slug, name, location, description, seo_title, seo_description, fr_status, fr_source_hash
      from public.properties
      where published = true
    ) p
  ),
  'services', (
    select coalesce(json_agg(s order by s.title), '[]'::json)
    from (
      select id, title, description, fr_status, fr_source_hash
      from public.services
      where published = true
    ) s
  )
) as export;
