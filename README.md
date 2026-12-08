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
| `LITEAPI_WHITELABEL_URL` | **server-only** | Optional. Your LiteAPI white-label site, e.g. `https://book.hightunis.com`; hotels then get a "Book ↗" link. See "Hotel Book links" below. |
| `LITEAPI_MARGIN_PERCENT` | **server-only** | Optional; normally leave empty. Overrides the margin (%) on LiteAPI hotel rates. Empty = the default Markup set in Connect → Commission, which the storefront uses too. |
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
5. Then run `supabase-phase8c-transfer-routes.sql`: it adds the 10 missing transfer routes, so all 21 pairs of destinations are covered. Safe to re-run; it never overwrites a price you have set.

## AI trip planner

- The homepage hero reveals a search bar; it and the mobile bottom bar open a slide-over planner. The browser talks only to `/api/planner` (NDJSON stream) and `/api/planner/enquiry`.
- Claude (`claude-sonnet-5-5`) plans with four tools: partner stays, LiteAPI hotel rates, Viator experiences and transfer prices. Every price in the final plan is re-derived on the server from what those tools returned, so the model cannot invent one.
- "Request this plan" saves the plan as an inquiry (type "AI trip plan") in `/admin/inquiries` and emails `ENQUIRY_EMAIL`. Nothing is paid on the site: partner items link out, HighTunis items are confirmed by hand.
- Add partner stays in Supabase (`partner_stays`). Set `destinations.viator_destination_id` once Viator access is approved.
- Transfer prices: a `transfer_prices` row with `is_placeholder = true` shows to guests as "Price on request" and is left out of the plan total. When you decide a price, set `price_eur` and `is_placeholder = false` (example in `supabase-phase8c-transfer-routes.sql`); it then shows and counts.
- Try LiteAPI from the command line: `node --env-file=.env.local scripts/try-search-hotels.ts`.

### Hotel "Book" links (`LITEAPI_WHITELABEL_URL`)

Without it, hotels in a plan say "Arranged by HighTunis" and come through the inquiry. With it, each hotel gets a "Book ↗" link to its page on your LiteAPI (Nuitee) white-label booking site, with the dates and rooms filled in; the guest pays LiteAPI there.

1. Every LiteAPI account comes with a white-label site. Sign in to the white-label back office (`https://partners.wlbl.cloud/`, also reachable from the LiteAPI dashboard) and open its configuration: set the company name, logo and colours, and the support contact if you want guests to reach HighTunis first.
2. Your commission: in Nuitee Connect, open the **Commission** section in the sidebar and set the account's default **Markup** (0 = net rates, no commission). It applies both to the storefront and to the planner's hotel searches, so plans keep matching the Book page. Leave `LITEAPI_MARGIN_PERCENT` empty unless you want the planner to use a different margin. Note: LiteAPI treats publicly showing a price below a hotel's suggested selling price (SSP) as a rate violation; a markup around 15% usually lands at or above it.
3. Pick the address: either the free subdomain (**Settings → Domains → Use Nuitee's domain**, e.g. `https://hightunis.nuitee.link`), or your own subdomain such as `book.hightunis.com` (**Use Custom Domain**, then add the CNAME records it shows at your DNS provider and click **Verify**; it can take 15 minutes to 48 hours, and HTTPS is set up automatically).
4. In Vercel → Settings → Environment Variables, set `LITEAPI_WHITELABEL_URL` to that address with `https://` and nothing after it, e.g. `https://book.hightunis.com`. Redeploy.

The planner builds each link as `{site}/hotels/{hotelId}?checkin=…&checkout=…&occupancies=…&currency=EUR`, following Nuitee's "Deeplinking to Whitelabel" guide (`occupancies` is base64 of the rooms, e.g. `[{"adults":2,"children":[]}]`). Plans made before you set the variable keep their old cards; new plans get the links.

## Admin panel

- `/admin/login` — single password (`ADMIN_PASSWORD`), verified server-side. On success an HTTP-only signed session cookie (8h) is set.
- `proxy.ts` redirects unauthenticated visitors away from `/admin/*`; the API routes independently verify the cookie.
- Content edits automatically revalidate the affected public pages (`revalidatePath`), so changes appear immediately; pages also re-generate hourly (ISR).

## Site configuration

Brand facts (contact emails, HQ, social URLs) live in `lib/site-config.ts`. **Update the social links there to your real profiles** — they currently point at placeholder handles.

## Adding image hosts

`next/image` only loads remote images from hosts allowed in `next.config.ts` (`images.remotePatterns`). Unsplash, Pexels, and Supabase Storage are allowed; add any new host there.
