# Auth & watchlist — implementation plan (stockthemes.ai)

Living checklist for sign-in, free watchlists, `/my` Watchlist Performance, and the next phase: watchlist notifications.

Canonical product context: **MosaicBot** `docs/STOCKTHEMES_AI_SPEC.md`.  
Related (Dash / paid later): **MosaicBot** `docs/MULTI_USER_AUTH_BILLING_PLAN.md`.

**Status (2026-12-29):** Phases 1–4 are live. Watchlist editing lives on `/account#watchlist`. `/my` is one sortable table of saved themes and tickers, a filter, and watchlist news. Notifications are specified below and not built.

---

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| **Cost** | Everything free for now; paid tier later on same accounts |
| **Hosting** | Cloudflare Pages static export (`output: 'export'`) + **Supabase** (browser client + RLS). Deploy workflow: `.github/workflows/deploy-pages.yml` |
| **Product scope** | stockthemes watchlist only — **not** MosaicBot Dash |
| **Public content** | Theme, group, and stock pages stay public |
| **Watchlist** | Sign-in required. Max **20 themes** and **20 tickers** per user (`WATCHLIST_TICKERS_UI_ENABLED` is on) |
| **Ticker returns** | `/my` loads each saved ticker's Tier B `stocks/<TICKER>.price_returns.v0.json` via `/cdn-app`. No site-wide `compare_tickers.v0.json` |
| **Newsletter** | **Beehiiv iframe** on production. Independent of watchlist notifications |
| **Personalized UI** | `/my` Watchlist Performance: one table, filter, news. Edit saves and home cards on `/account#watchlist` |
| **Notifications** | Email and on-site. User picks **daily**, **weekly**, or **monthly**. Covers new stories, large 1-day moves, upcoming earnings, and a digest. Not immediate alerts |

---

## What is live

| Surface | Behavior |
|---------|----------|
| `/sign-in` | Magic link and configured OAuth providers |
| `/my` | Signed-in Watchlist Performance. Anonymous visitors see a sign-in prompt |
| `/account#watchlist` | Add or remove themes and tickers, pick up to 6 home cards |
| `/radar?tab=watchlist` | View-only home cards, with a link to the account page |
| Top nav **Watchlist** | Opens `/my` |
| Theme pages, theme lists, factors, radar, site search | ☆ saves a theme |
| Site search ticker rows | ☆ saves a ticker |
| `/my` and `/account` search | Theme, ticker, or company. An exact ticker or company-name match ranks first |

`/my` details:

- One table for saved themes and tickers. First column **Theme / Ticker**. Sortable return columns, including custom SelectedDates columns.
- Checkbox filter: All, Themes, Tickers, or individual items. The same selection narrows the table and the news. New saves start checked. The selection resets on reload.
- Watchlist news: stories from the last 90 days tagged with a saved theme or ticker (`stockcontext/news/all/`). The index loads when the section nears the viewport.
- Theme returns come from `compare_themes.v0.json`. Ticker returns come from per-ticker price-returns sidecars.

---

## Still open (watchlist)

### Product gaps (optional)

- [ ] ☆ on `/stocks/[ticker]` pages. Tickers can already be saved from search and the `/my` / account search box
- [ ] Remember the `/my` filter across reloads
- [ ] Radar Watchlist tab shows saved tickers as well as themes
- [ ] Drop or rename the "My watchlist" label above the "Watchlist Performance" heading

### Ops, legal, and verification

- [x] **Privacy** (`/privacy`): account email, sign-in method, watchlist, and home cards stored in Supabase; kept while the account exists; deleted with the account
- [x] **Terms:** accounts are free; a watchlist is not investment advice
- [x] `/sign-in` links to the privacy policy
- [x] **Email confirmation:** not a separate gate. Sign-in is an email link, Google, or GitHub, so the address is verified before a session exists. Revisit only if password sign-up is added
- [x] **PostHog:** funnel **Auth: sign-in → watchlist → My** is saved (`sign_in` → `watchlist_add` → `my_view`, 14-day window, no theme-only filter) and pinned to **My App Dashboard**. Steps: `docs/POSTHOG_AUTH_FUNNEL.md`
- [ ] **Production smoke:** sign in on `stockthemes.ai`, save a theme and a ticker, confirm `/my` shows both with returns and news, then remove them from the account page
- [ ] RLS check: user A cannot read user B's watchlist
- [ ] Optional: custom SMTP so magic-link mail comes from `@stockthemes.ai`
- [ ] Optional: review Supabase auth rate limits if abuse appears

### Already in place (ops)

- [x] Supabase project, magic link, Google / GitHub providers, redirect URLs for `https://stockthemes.ai` and `http://localhost:3000`
- [x] Schema and RLS in `supabase/migrations/001_watchlist.sql` (profiles, `watchlist_items`, own-row policies, key normalize, 20+20 cap)
- [x] `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local env and the Cloudflare Pages deploy variables. Service role is not in the static build
- [x] `delete_own_account` RPC and the account delete flow
- [x] Home radar pins: `supabase/migrations/006_home_radar_theme_slugs.sql`, cap 6
- [x] PostHog events: `sign_in`, `watchlist_add` (`item_type`, `item_key`), `my_view`, `account_view`

---

## Routes

| Route | Access | Purpose |
|-------|--------|---------|
| `/sign-in` | Public | Magic link and OAuth |
| `/my` | Signed in | Watchlist Performance: returns table, filter, news |
| `/my` | Anonymous | Sign-in prompt |
| `/account` | Signed in | Email, sign out, delete account, watchlist editor, submissions |
| `/radar?tab=watchlist` | Public / signed in | View home cards; manage them on the account page |
| `/themes/[slug]`, theme lists, search | Public | ☆ saves a theme |
| `/stocks/[ticker]` | Public | Stock lens. Ticker ☆ is on search and the watchlist search box, not yet on the stock page |
| `/compare` | Public | Unchanged |

---

## `/my` data

| Rows | Source |
|------|--------|
| Themes | `compare_themes.v0.json` — filter to saved slugs. Theme-index returns, same as homepage trending |
| Tickers | Per-ticker `stocks/<TICKER>.price_returns.v0.json` (≤20). Uses `compare_returns`, else `price_returns` |
| News | `stockcontext/news/all/index.v0.json` plus the needed `weeks/<YYYY-Www>.v0.json` files |

Columns match homepage / compare: 1D, 10D, MTD, YTD, 1Yr, LstRpt, Since LstRpt, then any SelectedDates keys. Custom-date headers keep the same footnote pattern as `/compare`.

`compare_tickers.v0.json` is **not required**. Do not block the ticker rows on a new ETL export.

---

## Notifications (not built)

Locked scope from 2026-12-29. Build this after the open watchlist items above, unless we explicitly start it sooner.

### What a user can receive

Each signed-in user chooses which of these are on. Defaults and the exact move threshold are still open (see below).

| Kind | Fires when |
|------|------------|
| **News** | A new story is tagged with a saved theme or ticker |
| **Moves** | A saved theme or ticker's 1-day return crosses a threshold to be set before build |
| **Earnings** | A saved ticker has an upcoming report date |
| **Digest** | A periodic roundup of the enabled kinds for that user's watchlist |

Immediate / as-it-happens alerts are out of scope. Cadence is the delivery schedule, not a fifth content type. A digest is the body of that scheduled send.

### Delivery

- **Email** and **on the site** (an inbox or notification list the user can open while signed in).
- User chooses **daily**, **weekly**, or **monthly**.
- Unsubscribe / turn off from the email and from account settings.
- Watchlist notifications are separate from the Beehiiv newsletter.

### Suggested data (not migrated yet)

Store on the profile or a sibling table, own-row RLS like `watchlist_items`:

- `notify_cadence`: `daily` \| `weekly` \| `monthly` \| `off`
- `notify_email`, `notify_in_app`: booleans
- `notify_news`, `notify_moves`, `notify_earnings`: booleans
- In-app items: user id, kind, theme or ticker key, title, href, created_at, read_at
- Last-sent watermark so a daily send does not repeat the same story, move, or earnings date

Sending needs a server (Cloudflare Worker, Supabase Edge Function, or a scheduled job). The static site cannot hold a mail secret. Do not put a service-role key in the Pages build.

### Open before build

- [ ] Default cadence and default on/off for news, moves, and earnings
- [ ] Move threshold (for example absolute 1D %, or 1D vs SPY)
- [ ] Earnings window (for example the next 7 days) and whether theme pages imply their constituents
- [ ] Mail provider and from-address
- [ ] Empty digest: skip the send, or send a short "nothing new" note
- [ ] Privacy policy update covering notification email and preference storage

### Checklist

- [ ] Preference UI on `/account`
- [ ] In-site notification list
- [ ] Scheduled job that builds each user's digest from watchlist + news + returns + earnings
- [ ] Email send with unsubscribe
- [ ] Watermark / dedupe
- [ ] Privacy copy

---

## Newsletter

Auth and the Beehiiv newsletter stay independent of watchlist notifications.

- Production uses the Beehiiv embed. `STOCKTHEMES_STATIC_PAGES=1` is set in `deploy-pages.yml`
- Do not depend on `BEEHIIV_API_KEY` in the Pages deploy

---

## Later — paid

- [ ] Stripe + entitlement checks (`profiles.entitlement`)
- [ ] Gate text tables / financials / alt data by entitlement
- [ ] Customer portal on the account page

A paid tier must not require migrating existing watchlist rows.

---

## References

| Area | Location |
|------|----------|
| Watchlist table, filter, news | `src/components/MyWatchlistPerformance.tsx`, `MyWatchlistFilter.tsx`, `MyWatchlistNews.tsx` |
| Account editor | `src/app/account/AccountWatchlist.tsx` |
| Ticker returns | `src/hooks/useWatchlistTickerReturns.ts` |
| News match | `src/lib/watchlistNewsMatch.ts` |
| Ticker UI flag | `src/lib/watchlist/features.ts` |
| Limits | `src/lib/watchlist/limitsCopy.ts` |
| Schema | `supabase/migrations/001_watchlist.sql` |
| PostHog funnel notes | `docs/POSTHOG_AUTH_FUNNEL.md` |
| Compare columns | `src/lib/trendingCompareMetrics.ts` |

---

## Changelog

| Date | Note |
|------|------|
| 2026-05-19 | Initial plan: free watchlist, static site + Supabase, `/my` table, Beehiiv iframe, ETL gap for tickers |
| 2026-05-19 | Added outside-the-codebase checklist |
| 2026-12-29 | Caught the plan up to the live watchlist: tickers without `compare_tickers.v0.json`, combined `/my` table, filter, news, account editor. Notifications locked as email + on-site, daily/weekly/monthly, covering news, moves, earnings, and a digest. Privacy and terms updated. PostHog funnel saved. Open items: production smoke, RLS check |
