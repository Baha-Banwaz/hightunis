-- ============================================================
-- READ-ONLY CHECK before removing the 9 sample estates
-- Supabase Dashboard > SQL Editor. Changes nothing.
--
-- Shows each sample estate and what is attached to it, so you can see what
-- supabase-phase10-remove-fake-estates.sql will touch:
--   inquiries  are KEPT; they only lose the link to the estate
--   bookings   (calendar blocks) are removed with the estate
-- ============================================================

WITH fake AS (
  SELECT id, slug, name, published, featured
  FROM public.properties
  WHERE slug IN ('villa-azure', 'oceans-edge', 'riva-76-perseo', 'the-residence', 'dar-el-jeld',
                 'cap-serrat-retreat', 'palais-hammamet', 'villa-carthage', 'le-golfe')
)
SELECT
  f.slug,
  f.name,
  f.published,
  f.featured,
  (SELECT count(*) FROM public.inquiries i WHERE i.property_id = f.id)          AS inquiries_kept_unlinked,
  (SELECT count(*) FROM public.property_bookings b WHERE b.property_id = f.id)  AS bookings_removed
FROM fake f
ORDER BY f.slug;

-- Any estate NOT in that list (a real one you added) is listed here and is
-- never touched by the removal file.
SELECT slug, name, published, featured
FROM public.properties
WHERE slug NOT IN ('villa-azure', 'oceans-edge', 'riva-76-perseo', 'the-residence', 'dar-el-jeld',
                   'cap-serrat-retreat', 'palais-hammamet', 'villa-carthage', 'le-golfe')
ORDER BY slug;
