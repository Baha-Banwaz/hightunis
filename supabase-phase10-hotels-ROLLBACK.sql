-- ============================================================
-- ROLLBACK OF PHASE 10 (hotels)  --  Supabase Dashboard > SQL Editor
--
-- Removes inquiries.hotel_id and the hotels table. Requests already sent
-- about a hotel stay in the inbox; they only lose the link to the hotel
-- (the hotel's name is also in their message).
-- ============================================================

BEGIN;

DROP INDEX IF EXISTS public.idx_inquiries_hotel;
ALTER TABLE public.inquiries DROP COLUMN IF EXISTS hotel_id;
DROP TABLE IF EXISTS public.hotels;

COMMIT;
