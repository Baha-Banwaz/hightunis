-- ============================================================
-- ROLLBACK for supabase-phase8-ai-planner.sql
--
-- Removes the planner tables and the two columns it added to inquiries.
-- DESTRUCTIVE: deletes every planner conversation, every partner stay and
-- transfer price you have entered, and the plan JSON attached to planner
-- inquiries. The inquiry rows themselves are kept (name, email, message,
-- dates), so nothing disappears from the admin inbox.
--
-- Export partner_stays and transfer_prices first if you have edited them.
-- ============================================================

BEGIN;

ALTER TABLE public.inquiries DROP COLUMN IF EXISTS planner_session_id;
ALTER TABLE public.inquiries DROP COLUMN IF EXISTS plan;

DROP TABLE IF EXISTS public.planner_messages;
DROP TABLE IF EXISTS public.planner_sessions;
DROP TABLE IF EXISTS public.transfer_prices;
DROP TABLE IF EXISTS public.partner_stays;
DROP TABLE IF EXISTS public.destinations;

COMMIT;
