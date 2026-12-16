# Cloudflare cache rules for stockthemes.ai

Configure these in the `stockthemes.ai` zone under **Caching → Cache Rules**.

## 1) Immutable Next.js assets (apex)

Expression:

```text
(http.host eq "stockthemes.ai" and starts_with(http.request.uri.path, "/_next/static/"))
```

Settings:

- Cache eligibility: **Eligible for cache**
- Edge TTL: **Ignore cache-control header and use this TTL → 1 year**
- Browser TTL: **Override origin and use this TTL → 1 year**
- Cache key: **Default**

Next.js filenames under `/_next/static/` are content hashed, so a new deployment creates new URLs.
Do not broaden this rule to HTML, icons, or apex JSON paths.

## 2) R2 public JSON (`storage.stockthemes.ai`) — required

> **Health check (2026-12-15):** Cache Rule **storage.stockthemes.ai JSON** is live
> (Eligible for cache). Verify with **GET**, not `curl -I` / HEAD — HEAD often shows
> `DYNAMIC` even when GET is `HIT`. `npm run verify:cdn` uses GET and fails only if
> GET stays `DYNAMIC`.

Cloudflare does **not** cache `.json` by default on custom domains. Object `Cache-Control`
alone is not enough: without this rule, responses show `cf-cache-status: DYNAMIC` and every
browser/bot hit is an R2 **Class B** `GetObject` (this is what drove most of the Nov 2026
~$47 Class B line).

Expression:

```text
(http.host eq "storage.stockthemes.ai")
```

Settings:

- Cache eligibility: **Eligible for cache**
- Edge TTL: **Use cache-control header if present, bypass cache if not** (respect origin)
- Browser TTL: **Respect origin**
- Cache key: **Default**
- Do **not** enable Cache Reserve (separate paid product)

Origin TTLs (set by MosaicBot ETL on PutObject):

| Object | Typical `Cache-Control` | Freshness |
|---|---|---|
| Hot price bundles (`compare_themes.v0.json`, movers, spy, …) | `s-maxage=180` | ~3 min edge |
| Theme/group/stock Tier A JSON | `s-maxage=3600` (or longer) | ~1 h edge |
| `manifest.json` | `s-maxage=86400` | up to 1 day |

After each publish, `cloudflare_purge_stockthemes_cdn.py` purges the URLs that changed so
RTH updates do not wait for TTL.

### Why this was missing

We assumed R2 custom domain + origin `Cache-Control` meant edge caching. That is true for
default-cached extensions (images, js, css, …), **not** JSON. The old note below this section
explicitly told operators not to add a storage rule — that was wrong for Class B cost.

### Downsides (real, but acceptable)

1. **Stale until TTL or purge** — hot bundles can lag up to ~3 minutes if purge fails; Tier A
   longer. Mitigated by selective CDN purge on upload.
2. **Do not mark private/Tier B public** — only public `storage.stockthemes.ai` objects.
   Protected sidecars stay on `/cdn-app` / private R2.
3. **Error caching** — rare 5xx/404 can stick for the edge TTL. Prefer “Eligible for cache”
   + respect origin over blanket long override TTLs.
4. **Multi-PoP cold misses** — first request per PoP still hits R2; still orders of magnitude
   cheaper than `DYNAMIC` on every request.

## Verification

```bash
# Apex hashed assets (HEAD is fine for hashed static)
curl -sI "https://stockthemes.ai/_next/static/chunks/<content-hash>.js" \
  | egrep -i 'cache-control|cf-cache-status'

# R2 JSON — use GET (not -I). First may be MISS/REVALIDATED; second should be HIT.
curl -sL -o /dev/null -D - "https://storage.stockthemes.ai/manifest.json" \
  | egrep -i 'cache-control|cf-cache-status|age'
curl -sL -o /dev/null -D - "https://storage.stockthemes.ai/manifest.json" \
  | egrep -i 'cf-cache-status|age'
curl -sL -o /dev/null -D - "https://storage.stockthemes.ai/compare_themes.v0.json" \
  | egrep -i 'cache-control|cf-cache-status|age'

# Or: npm run verify:cdn
```

Expected for storage JSON after the rule (GET):

```text
cf-cache-status: MISS   # or EXPIRED / REVALIDATED
# then
cf-cache-status: HIT
```

`DYNAMIC` on **GET** means the rule is missing, Bypass, or not matching. `DYNAMIC` on
**HEAD** alone is a false alarm — recheck with GET.
