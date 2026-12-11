-- ============================================================
-- ROLLBACK: put the 9 sample estates back  --  Supabase Dashboard > SQL Editor
--
-- Restores the estates, their calendar blocks and the links from their
-- inquiries, from the backup tables supabase-phase10-remove-fake-estates.sql
-- made. Then drops the backups.
-- ============================================================

BEGIN;

INSERT INTO public.properties SELECT * FROM public.properties_removed_phase10
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.property_bookings SELECT * FROM public.property_bookings_removed_phase10
  ON CONFLICT (id) DO NOTHING;
UPDATE public.inquiries i SET property_id = u.property_id
  FROM public.inquiries_unlinked_phase10 u
  WHERE i.id = u.inquiry_id AND i.property_id IS NULL;

DROP TABLE public.inquiries_unlinked_phase10;
DROP TABLE public.property_bookings_removed_phase10;
DROP TABLE public.properties_removed_phase10;

COMMIT;
