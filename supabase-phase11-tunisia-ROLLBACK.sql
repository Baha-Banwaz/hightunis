-- ============================================================
-- ROLLBACK OF PHASE 11 (all of Tunisia)  --  Supabase Dashboard > SQL Editor
--
-- Back to phase 10: hotels only, in the 7 planner destinations. Stays the
-- phase-11 sync added outside those destinations (no destination_slug) are
-- deleted, since phase 10 requires one; concierge requests about them stay
-- in the inbox without the link (inquiries.hotel_id is ON DELETE SET NULL).
-- Run it only after the phase-11 code is reverted, or the next sync adds
-- them back.
-- ============================================================

BEGIN;

DELETE FROM public.hotels WHERE destination_slug IS NULL;
ALTER TABLE public.hotels ALTER COLUMN destination_slug SET NOT NULL;

REVOKE SELECT (kind, governorate) ON public.hotels FROM anon, authenticated;
DROP INDEX IF EXISTS public.idx_hotels_governorate;
ALTER TABLE public.hotels
  DROP COLUMN IF EXISTS governorate,
  DROP COLUMN IF EXISTS governorate_override,
  DROP COLUMN IF EXISTS governorate_auto;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_kind_check;
ALTER TABLE public.hotels DROP COLUMN IF EXISTS kind;

COMMIT;
