-- ============================================================
-- PHASE 8b: AI TRIP PLANNER FIXES  --  Supabase Dashboard > SQL Editor
--
-- Run once, after supabase-phase8-ai-planner.sql. Safe to run again.
--
-- The Sahara search area was centred between Tozeur and Douz with a 150 km
-- radius, so a "Sahara" hotel search returned Tozeur hotels (Tozeur is its
-- own destination). It now centres between Douz and Ksar Ghilane with a
-- 60 km radius: both are inside, Tozeur (about 135 km away) is not.
--
-- Changes this one row only. Undo: set lat 33.6, lng 8.6, radius_m 150000.
-- ============================================================

UPDATE public.destinations
SET lat = 33.22, lng = 9.33, radius_m = 60000
WHERE slug = 'sahara';

-- VERIFY: one row, 33.22 / 9.33 / 60000
SELECT slug, name, lat, lng, radius_m FROM public.destinations WHERE slug = 'sahara';
