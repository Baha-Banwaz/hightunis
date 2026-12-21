-- ============================================================
-- ROLLBACK OF PHASE 16 (supabase-phase16-email.sql)  --  SQL Editor
--
-- Removes the email status columns from public.inquiries, and with them the
-- record of which emails were sent. The enquiries themselves are untouched.
--
-- The site keeps sending the emails without these columns: it only stops
-- storing how they went, and says so once in the logs. Admin then shows no
-- email chip.
-- ============================================================

BEGIN;

ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_email_status_values;
ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_email_lengths;
ALTER TABLE public.inquiries
  DROP COLUMN IF EXISTS team_email_status,
  DROP COLUMN IF EXISTS team_email_id,
  DROP COLUMN IF EXISTS guest_email_status,
  DROP COLUMN IF EXISTS guest_email_id,
  DROP COLUMN IF EXISTS email_error;

COMMIT;

-- Check (read-only): expect 0 rows.
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'inquiries'
  AND column_name IN ('team_email_status', 'team_email_id', 'guest_email_status', 'guest_email_id', 'email_error');
