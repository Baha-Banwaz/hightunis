-- ============================================================
-- ROLLBACK OF PHASE 13 (supabase-phase13-stay-guides.sql)  --  SQL Editor
--
-- Removes the four guide columns (so every guide: the ten seeded and any
-- written in the admin since), and empties seo_description on the ten
-- seeded stays ONLY where it is still exactly the seeded text, so a
-- description edited in the admin since is kept.
--
-- The code keeps working without the columns (stay pages fall back to the
-- partner's "About the hotel" text), but the next sync would seed the
-- descriptions again: deploy code without the guide seed first if they
-- should stay away.
-- ============================================================

BEGIN;

UPDATE public.hotels AS h
SET seo_description = NULL
FROM (VALUES
  ('dar-el-jeld-hotel-and-spa', $seo$Dar El Jeld Hotel and Spa: 16 suites, a rooftop restaurant, a hammam and a spa in the Tunis medina, steps from the Kasbah. Book online or through our concierge.$seo$),
  ('the-residence-tunis', $seo$The Residence Tunis, Gammarth: a private beach, one of Tunisia's largest thalasso-spas and golf next door, near Carthage. Book online or through our concierge.$seo$),
  ('four-seasons-hotel-tunis', $seo$Four Seasons Hotel Tunis on Cap Gammarth: 203 rooms on its own white-sand beach, four restaurants, pools and a spa. Book online or through our concierge.$seo$),
  ('iberostar-selection-royal-el-mansour', $seo$Iberostar Selection Royal El Mansour: a five-star on Mahdia's long beach, with a thalasso centre and a kids' club. Book online or through our concierge.$seo$),
  ('la-cigale-tabarka', $seo$La Cigale Tabarka: a five-star steps from the beach in Tunisia's green north-west, with a thalasso spa and golf nearby. Book online or through our concierge.$seo$),
  ('iberostar-waves-mehari-djerba', $seo$Iberostar Waves Mehari Djerba: a relaxed beach hotel in Taguermess, with pools, a kids' club and all-inclusive rates. Book online or through our concierge.$seo$),
  ('royal-azur-thalassa', $seo$Royal Azur Thalassa: a beachfront five-star with a thalasso spa in the older part of Hammamet, close to the medina. Book online or through our concierge.$seo$),
  ('dar-said', $seo$Dar Said: a 19th-century house in Sidi Bou Said, now a 24-room hotel around four courtyards, with a pool in the garden. Book online or through our concierge.$seo$),
  ('dar-ben-gacem', $seo$Dar Ben Gacem: a 300-year-old house in the Tunis medina with seven rooms, a courtyard breakfast and a rooftop terrace. Book online or through our concierge.$seo$),
  ('the-residence-douz', $seo$The Residence Douz: about 50 rooms in an oasis at the gateway to the Sahara, with a spa and the first dunes minutes away. Book online or through our concierge.$seo$)
) AS seeded(slug, description)
WHERE h.slug = seeded.slug AND h.seo_description = seeded.description;

ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_best_for_length;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_body_length;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_good_to_know_size;
ALTER TABLE public.hotels DROP CONSTRAINT IF EXISTS hotels_guide_faqs_shape;

ALTER TABLE public.hotels
  DROP COLUMN IF EXISTS guide_best_for,
  DROP COLUMN IF EXISTS guide_body,
  DROP COLUMN IF EXISTS guide_good_to_know,
  DROP COLUMN IF EXISTS guide_faqs;

COMMIT;
