-- ============================================================
-- PHASE 8c: TRANSFER ROUTES ACROSS TUNISIA  --  Supabase SQL Editor
--
-- Run once, after supabase-phase8-ai-planner.sql. Safe to run again: rows
-- that already exist are left alone, so a price you have set is never
-- overwritten.
--
-- Phase 8 seeded 11 of the 21 routes between the planner's 7 destinations.
-- This adds the other 10, so every pair is covered, in a sedan (up to 3
-- guests) and a van (up to 7): 20 rows. A route works in both directions.
--
-- PRICES ARE NOT DECIDED YET. Every row here is is_placeholder = true, and
-- the planner shows a placeholder transfer to guests as "Price on request",
-- left out of the plan total. The price_eur below is a rough distance-based
-- figure the planner uses only to choose the cheapest vehicle mix for a
-- party; guests never see it. The drive times are shown ("about 5 h").
--
-- WHEN YOU DECIDE A PRICE, set it and mark it confirmed, for example:
--
--   UPDATE public.transfer_prices tp
--   SET price_eur = 90, is_placeholder = false
--   FROM public.destinations f, public.destinations t
--   WHERE tp.from_destination_id = f.id AND tp.to_destination_id = t.id
--     AND f.slug = 'tunis-sidi-bou-said' AND t.slug = 'hammamet'
--     AND tp.vehicle = 'sedan';
--
-- From then on that price shows in plans and counts in the total. The
-- query at the end lists every route still on request.
-- ============================================================

INSERT INTO public.transfer_prices
  (from_destination_id, to_destination_id, vehicle, max_guests, price_eur, duration_minutes)
SELECT f.id, t.id, v.vehicle, v.max_guests, v.price, r.minutes
FROM (VALUES
  ('tunis-sidi-bou-said', 'sahara',   500, 600, 360),
  ('hammamet',            'mahdia',   120, 180, 105),
  ('hammamet',            'tozeur',   400, 490, 300),
  ('hammamet',            'djerba',   430, 520, 300),
  ('hammamet',            'sahara',   450, 540, 330),
  ('sousse',              'tozeur',   330, 400, 255),
  ('sousse',              'djerba',   350, 420, 240),
  ('sousse',              'sahara',   370, 450, 270),
  ('mahdia',              'tozeur',   330, 400, 270),
  ('mahdia',              'sahara',   330, 400, 240)
) AS r(from_slug, to_slug, sedan_price, van_price, minutes)
JOIN public.destinations f ON f.slug = r.from_slug
JOIN public.destinations t ON t.slug = r.to_slug
CROSS JOIN LATERAL (VALUES
  ('sedan', 3, r.sedan_price),
  ('van',   7, r.van_price)
) AS v(vehicle, max_guests, price)
ON CONFLICT (from_destination_id, to_destination_id, vehicle) DO NOTHING;

-- VERIFY 1: 21 routes, 42 rows.
SELECT count(DISTINCT (from_destination_id, to_destination_id)) AS routes, count(*) AS rows
FROM public.transfer_prices;

-- VERIFY 2: every route still "on request" (price not decided).
SELECT f.name AS from_destination, t.name AS to_destination, tp.vehicle, tp.duration_minutes
FROM public.transfer_prices tp
JOIN public.destinations f ON f.id = tp.from_destination_id
JOIN public.destinations t ON t.id = tp.to_destination_id
WHERE tp.is_placeholder
ORDER BY f.name, t.name, tp.vehicle;
