-- ============================================================
-- REMOVE THE 9 SAMPLE ESTATES  --  Supabase Dashboard > SQL Editor
--
-- Run supabase-phase10-remove-fake-estates-readonly.sql FIRST and check it.
--
-- In one transaction:
--   1. copies the 9 estates and their calendar blocks into backup tables
--      (properties_removed_phase10, property_bookings_removed_phase10) and
--      records which inquiries pointed at them, so the ROLLBACK file can put
--      everything back;
--   2. unlinks their inquiries (property_id = NULL): no request is deleted;
--   3. deletes their calendar blocks and the 9 estates.
--
-- The estates system itself stays: real villas you add in the admin still
-- appear on the site next to the Nuitee hotels.
-- Undo with supabase-phase10-remove-fake-estates-ROLLBACK.sql.
-- ============================================================

BEGIN;

CREATE TEMP TABLE fake_ids ON COMMIT DROP AS
  SELECT id FROM public.properties
  WHERE slug IN ('villa-azure', 'oceans-edge', 'riva-76-perseo', 'the-residence', 'dar-el-jeld',
                 'cap-serrat-retreat', 'palais-hammamet', 'villa-carthage', 'le-golfe');

-- 1. Backups (kept until you drop them). Not readable by the public:
--    Supabase grants new tables to anon by default, so take that away.
CREATE TABLE IF NOT EXISTS public.properties_removed_phase10 AS
  SELECT * FROM public.properties WHERE id IN (SELECT id FROM fake_ids);
CREATE TABLE IF NOT EXISTS public.property_bookings_removed_phase10 AS
  SELECT * FROM public.property_bookings WHERE property_id IN (SELECT id FROM fake_ids);
CREATE TABLE IF NOT EXISTS public.inquiries_unlinked_phase10 AS
  SELECT id AS inquiry_id, property_id FROM public.inquiries WHERE property_id IN (SELECT id FROM fake_ids);
ALTER TABLE public.properties_removed_phase10 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_bookings_removed_phase10 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries_unlinked_phase10 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.properties_removed_phase10, public.property_bookings_removed_phase10,
              public.inquiries_unlinked_phase10 FROM anon, authenticated;

-- 2. Keep every request; only the link to the sample estate goes.
UPDATE public.inquiries SET property_id = NULL WHERE property_id IN (SELECT id FROM fake_ids);

-- 3. Remove the calendar blocks and the estates.
DELETE FROM public.property_bookings WHERE property_id IN (SELECT id FROM fake_ids);
DELETE FROM public.properties WHERE id IN (SELECT id FROM fake_ids);

COMMIT;

-- Check: should return 0.
SELECT count(*) AS sample_estates_left FROM public.properties
WHERE slug IN ('villa-azure', 'oceans-edge', 'riva-76-perseo', 'the-residence', 'dar-el-jeld',
               'cap-serrat-retreat', 'palais-hammamet', 'villa-carthage', 'le-golfe');
