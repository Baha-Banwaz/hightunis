-- ============================================================
-- Phase 9: Viator destination ids for the AI planner
-- ============================================================
-- Run once in the Supabase SQL editor, after phase 8. Safe to run again.
--
-- Fills destinations.viator_destination_id so search_experiences returns
-- Viator tours. The ids come from Viator's /destinations list (all under
-- Tunisia, 4393). Mahdia has no Viator destination of its own, so it uses
-- Monastir (24335), 45 km away. Douz (50632) stands for the Sahara.
--
-- Rollback: UPDATE public.destinations SET viator_destination_id = NULL;
-- ============================================================

UPDATE public.destinations AS d
SET viator_destination_id = v.viator_id
FROM (VALUES
  ('djerba',              '27430'),  -- Djerba
  ('tunis-sidi-bou-said', '30157'),  -- Tunis
  ('hammamet',            '4457'),   -- Hammamet
  ('sousse',              '4466'),   -- Sousse
  ('mahdia',              '24335'),  -- Monastir (nearest Viator destination)
  ('tozeur',              '50631'),  -- Tozeur
  ('sahara',              '50632')   -- Douz
) AS v(slug, viator_id)
WHERE d.slug = v.slug;

-- Check: every row should show an id.
SELECT slug, name, viator_destination_id FROM public.destinations ORDER BY slug;
