-- ============================================================
-- ROLLBACK OF PHASE 14 (supabase-phase14-guides.sql)  --  SQL Editor
--
-- Drops public.guides, and with it every edit made to the guides in the
-- admin. The /guides pages keep working: without the table they show the
-- approved text from the code. The next sync would seed the table again
-- only if it existed, so nothing comes back on its own.
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS public.guides;

COMMIT;
