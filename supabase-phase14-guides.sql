-- ============================================================
-- PHASE 14: REGION GUIDES (/guides)  --  Supabase Dashboard > SQL Editor
--
-- Adds public.guides: the guide pages under /guides ("Where to stay in
-- Tunis", "Where to stay in Djerba"), edited in Admin > Guides.
--
--   slug              the page's address: /guides/<slug>
--   title             the page's <title>
--   heading           the h1 (and the Article headline)
--   meta_description  the meta, Open Graph and Twitter description
--   body              the guide, in markdown: "## " sections, tables,
--                     "- " lists, **bold**, [links](...)
--   faqs              the FAQs: [{"q": "...", "a": "..."}]
--   published_at      the day it was first published
--   updated_at        the last edit (the admin sets it on every save)
--
-- The two approved guides are NOT written here: the next "Sync now" (or the
-- nightly sync, or opening Admin > Guides) seeds them from the code, writing
-- a guide only when its row is missing, so it is safe to run any number of
-- times and never undoes an admin edit. It also rebuilds /guides and sends
-- the new pages to IndexNow. Until then the site shows the approved text
-- from the code, so this can run before or after the deploy.
--
-- SECURITY: RLS on; the public key may read every guide (they are all
-- published pages), nothing else. Writes are service-role only (the seed and
-- the admin API), as for the other tables.
--
-- Safe to re-run. Undo with supabase-phase14-guides-ROLLBACK.sql.
-- ============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.guides (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug              text NOT NULL UNIQUE,
  title             text NOT NULL,
  heading           text NOT NULL,
  meta_description  text NOT NULL,
  body              text NOT NULL,
  faqs              jsonb NOT NULL DEFAULT '[]'::jsonb,
  published_at      date NOT NULL DEFAULT current_date,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- Same limits as the admin form.
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_slug_shape;
ALTER TABLE public.guides ADD CONSTRAINT guides_slug_shape CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 100);
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_text_lengths;
ALTER TABLE public.guides ADD CONSTRAINT guides_text_lengths CHECK (
  char_length(title) BETWEEN 1 AND 200
  AND char_length(heading) BETWEEN 1 AND 200
  AND char_length(meta_description) BETWEEN 1 AND 320
  AND char_length(body) BETWEEN 1 AND 60000
);
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_faqs_shape;
ALTER TABLE public.guides ADD CONSTRAINT guides_faqs_shape
  CHECK (jsonb_typeof(faqs) = 'array' AND jsonb_array_length(faqs) <= 30);

ALTER TABLE public.guides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_guides" ON public.guides;
CREATE POLICY "public_read_guides" ON public.guides
  FOR SELECT TO anon, authenticated USING (true);

-- Supabase grants new tables to anon by default: take that away, then give
-- back exactly the columns the pages render.
REVOKE ALL ON public.guides FROM anon, authenticated;
GRANT SELECT (slug, title, heading, meta_description, body, faqs, published_at, updated_at)
  ON public.guides TO anon, authenticated;

COMMIT;

-- Check (read-only): empty until the first sync after this file, then the
-- two guides.
SELECT slug, title, jsonb_array_length(faqs) AS faqs, char_length(body) AS body_length, updated_at
FROM public.guides
ORDER BY slug;
