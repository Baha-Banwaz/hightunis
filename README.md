# HighTunis

Luxury real-estate showcase for Tunisia — Next.js 16 (App Router) + Supabase, with a password-protected admin panel at `/admin`.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Create `.env.local` (and set the same values in Vercel → Project → Settings → Environment Variables):

| Variable | Exposure | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Supabase anon key (safe to expose — RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server-only** | Used by the admin API to bypass RLS. Never expose. |
| `ADMIN_PASSWORD` | **server-only** | Password for `/admin/login` |
| `ADMIN_SESSION_SECRET` | **server-only** | Signs the admin session cookie. Generate with `openssl rand -hex 32` |
| `NEXT_PUBLIC_SITE_URL` | public | Canonical site URL for SEO/sitemap (optional; defaults to the Vercel URL) |
| `ANTHROPIC_API_KEY` | **server-only** | AI trip planner (`/api/planner`). Without it the planner reports it is unavailable. |
| `LITEAPI_KEY` | **server-only** | LiteAPI hotel rates for the planner. Without it the planner uses partner stays only. |
| `LITEAPI_WHITELABEL_URL` | **server-only** | Optional. LiteAPI white-label site; hotels then get a "Book ↗" link. Bare origin or a template with `{hotelId}` `{checkin}` `{checkout}` `{adults}`. |
| `VIATOR_API_KEY` | **server-only** | Optional. Viator Partner API for experiences. Without it no experiences are suggested. |
| `RESEND_API_KEY` | **server-only** | Optional. Emails plan requests. Without it requests are still saved in `/admin/inquiries`. |
| `RESEND_FROM` | **server-only** | Optional. Sender address on a domain verified in Resend (default `HighTunis Planner <planner@hightunis.com>`). |
| `ENQUIRY_EMAIL` | **server-only** | Where plan requests are emailed (default `hello@hightunis.com`). |
| `PLANNER_IP_SALT` | **server-only** | Optional. Salt for hashed visitor IPs in planner logs; falls back to `ADMIN_SESSION_SECRET`. |

⚠️ Never prefix a secret with `NEXT_PUBLIC_` — those values are compiled into the JavaScript sent to every visitor.

## Database setup

1. Run `supabase-schema.sql` in the Supabase SQL Editor to create tables + seed data (fresh projects only).
2. Run `supabase-migration-security.sql` on the **existing** project to lock down Row Level Security and add indexes. Public visitors can only read published content and submit contact inquiries; all admin writes go through `/api/admin/*` with the service role.

3. For the AI trip planner, run `supabase-phase8-ai-planner.sql` (rollback: `supabase-phase8-ai-planner-ROLLBACK.sql`). It adds `destinations`, `partner_stays`, `transfer_prices` (seeded with **placeholder** prices to replace), `planner_sessions` and `planner_messages`, all service-role only, plus `plan` and `planner_session_id` columns on `inquiries`.
4. Then run `supabase-phase8b-planner-fixes.sql`: it narrows the Sahara search area to Douz and Ksar Ghilane (one `UPDATE`, nothing else).

## AI trip planner

- The homepage hero reveals a search bar; it and the mobile bottom bar open a slide-over planner. The browser talks only to `/api/planner` (NDJSON stream) and `/api/planner/enquiry`.
- Claude (`claude-sonnet-5-5`) plans with four tools: partner stays, LiteAPI hotel rates, Viator experiences and transfer prices. Every price in the final plan is re-derived on the server from what those tools returned, so the model cannot invent one.
- "Request this plan" saves the plan as an inquiry (type "AI trip plan") in `/admin/inquiries` and emails `ENQUIRY_EMAIL`. Nothing is paid on the site: partner items link out, HighTunis items are confirmed by hand.
- Add partner stays and real transfer prices in Supabase (`partner_stays`, `transfer_prices`; set `is_placeholder = false` once a price is real). Set `destinations.viator_destination_id` once Viator access is approved.
- Try LiteAPI from the command line: `node --env-file=.env.local scripts/try-search-hotels.ts`.

## Admin panel

- `/admin/login` — single password (`ADMIN_PASSWORD`), verified server-side. On success an HTTP-only signed session cookie (8h) is set.
- `proxy.ts` redirects unauthenticated visitors away from `/admin/*`; the API routes independently verify the cookie.
- Content edits automatically revalidate the affected public pages (`revalidatePath`), so changes appear immediately; pages also re-generate hourly (ISR).

## Site configuration

Brand facts (contact emails, HQ, social URLs) live in `lib/site-config.ts`. **Update the social links there to your real profiles** — they currently point at placeholder handles.

## Adding image hosts

`next/image` only loads remote images from hosts allowed in `next.config.ts` (`images.remotePatterns`). Unsplash, Pexels, and Supabase Storage are allowed; add any new host there.
