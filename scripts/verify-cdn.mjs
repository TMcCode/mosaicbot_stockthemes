/**
 * Smoke test for public R2 custom domain (storage.stockthemes.ai → stockthemes-public).
 *
 * Fails when JSON is not edge-cached (cf-cache-status: DYNAMIC). Origin Cache-Control
 * alone is not enough — Cloudflare does not cache .json by default; zone Cache Rules
 * must mark storage.stockthemes.ai Eligible for cache (see docs/CLOUDFLARE_APEX_CACHE_RULES.md).
 */
const CDN_BASE = "https://storage.stockthemes.ai";
const CDN_MANIFEST = `${CDN_BASE}/manifest.json`;
const CDN_HOME_TRENDING = `${CDN_BASE}/home_trending.v0.json`;
const CDN_THEME_SAMPLE = `${CDN_BASE}/themes/agentic-utilities-26-backbone-infra.json`;
const CDN_COMPARE = `${CDN_BASE}/compare_themes.v0.json`;

async function head(url) {
  const res = await fetch(url, { method: "HEAD" });
  return {
    url,
    status: res.status,
    cacheControl: res.headers.get("cache-control") || "",
    cfCache: (res.headers.get("cf-cache-status") || "").toUpperCase(),
    age: res.headers.get("age") || "",
  };
}

function isEdgeCached(status) {
  // HIT / STALE / REVALIDATED / UPDATING are good; MISS is ok on first PoP hit.
  // DYNAMIC means the object is ineligible for cache (rule missing).
  return Boolean(status) && status !== "DYNAMIC" && status !== "BYPASS" && status !== "NONE";
}

async function main() {
  const first = await head(CDN_MANIFEST);
  const second = await head(CDN_MANIFEST);
  const home = await head(CDN_HOME_TRENDING);
  const theme = await head(CDN_THEME_SAMPLE);
  const compare = await head(CDN_COMPARE);

  console.log("CDN manifest (1st):", first);
  console.log("CDN manifest (2nd):", second);
  console.log("CDN home_trending:", home);
  console.log("CDN theme sample:", theme);
  console.log("CDN compare_themes:", compare);

  if (first.status !== 200) {
    console.error(
      "\nPublic R2 domain not ready. Attach stockthemes-public to storage.stockthemes.ai.",
    );
    process.exit(1);
  }
  if (home.status !== 200) {
    console.error(
      `\nhome_trending returned ${home.status} — check R2 public access and publish output.`,
    );
    process.exit(1);
  }
  if (!first.cfCache) {
    console.error(
      "\nNo cf-cache-status — is storage.stockthemes.ai proxied through Cloudflare?",
    );
    process.exit(1);
  }

  const samples = [first, second, home, theme, compare];
  const dynamic = samples.filter((s) => s.cfCache === "DYNAMIC");
  if (dynamic.length) {
    console.error(`
CDN JSON is NOT edge-cached (cf-cache-status: DYNAMIC).

Every browser/bot hit is an R2 Class B GetObject. Origin Cache-Control is fine;
Cloudflare still needs a Cache Rule for storage.stockthemes.ai:

  Expression: (http.host eq "storage.stockthemes.ai")
  Cache eligibility: Eligible for cache
  Edge TTL: Use cache-control header if present
  Browser TTL: Respect origin

See docs/CLOUDFLARE_APEX_CACHE_RULES.md
Then: npm run ensure:storage-cache-rule   # needs Zone Cache Rules Edit on the API token
`);
    process.exit(1);
  }

  if (second.cfCache === "HIT" || second.cfCache === "STALE" || second.cfCache === "REVALIDATED") {
    console.log("\nOK: second manifest request was served from edge cache");
  } else if (isEdgeCached(second.cfCache)) {
    console.log(`\nOK: edge-eligible (${second.cfCache}); another PoP may still MISS once`);
  } else {
    console.warn(`\nWarning: unexpected cf-cache-status on 2nd hit: ${second.cfCache}`);
  }

  console.log("OK: storage.stockthemes.ai JSON is Cloudflare-cache-eligible");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
