-- ============================================================
-- PHASE 16: EMAIL STATUS ON ENQUIRIES  --  Supabase Dashboard > SQL Editor
--
-- Only ADDS columns; nothing is changed or removed.
--
-- Each new enquiry sends two emails through Resend, after the guest has
-- already seen the thank-you page:
--   the team email   to hello@hightunis.com, Reply-To the guest
--   the guest email  a short confirmation, in English or French
--
-- public.inquiries:
--   team_email_status   'sent', 'failed' or 'skipped' (no RESEND_API_KEY)
--   team_email_id       Resend's id for the team email, to look it up there
--   guest_email_status  'sent', 'failed' or 'skipped'
--   guest_email_id      Resend's id for the guest email
--   email_error         why an email failed, in a few words (never an address)
--
-- Enquiries sent before this phase keep NULL in all five: Admin shows
-- nothing for them. Until this file is run, the site still sends the emails;
-- it only cannot store how they went, and says so once in the logs.
--
-- SECURITY: no grant. Inquiries stay service-role only, as before.
--
-- Safe to re-run. Undo with supabase-phase16-email-ROLLBACK.sql.
-- ============================================================

BEGIN;

ALTER TABLE public.inquiries
  ADD COLUMN IF NOT EXISTS team_email_status text,
  ADD COLUMN IF NOT EXISTS team_email_id text,
  ADD COLUMN IF NOT EXISTS guest_email_status text,
  ADD COLUMN IF NOT EXISTS guest_email_id text,
  ADD COLUMN IF NOT EXISTS email_error text;

ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_email_status_values;
ALTER TABLE public.inquiries ADD CONSTRAINT inquiries_email_status_values CHECK (
  (team_email_status IS NULL OR team_email_status IN ('sent', 'failed', 'skipped'))
  AND (guest_email_status IS NULL OR guest_email_status IN ('sent', 'failed', 'skipped'))
);

ALTER TABLE public.inquiries DROP CONSTRAINT IF EXISTS inquiries_email_lengths;
ALTER TABLE public.inquiries ADD CONSTRAINT inquiries_email_lengths CHECK (
  (team_email_id IS NULL OR char_length(team_email_id) <= 100)
  AND (guest_email_id IS NULL OR char_length(guest_email_id) <= 100)
  AND (email_error IS NULL OR char_length(email_error) <= 600)
);

COMMIT;

-- Check (read-only): the five new columns exist. Expect 5 rows.
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'inquiries'
  AND column_name IN ('team_email_status', 'team_email_id', 'guest_email_status', 'guest_email_id', 'email_error')
ORDER BY column_name;
