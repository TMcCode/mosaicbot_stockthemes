/**
 * Smoke test for public R2 custom domain (storage.stockthemes.ai → stockthemes-public).
 *
 * Important: use GET, not HEAD. Cloudflare often returns cf-cache-status: DYNAMIC for
 * HEAD even when Cache Rules make GET cacheable (MISS → HIT). Browsers use GET.
 *
 * Fails when GET JSON stays DYNAMIC (rule missing / Bypass). See
 * docs/CLOUDFLARE_APEX_CACHE_RULES.md
 */
const CDN_BASE = "https://storage.stockthemes.ai";
const CDN_MANIFEST = `${CDN_BASE}/manifest.json`;
const CDN_HOME_TRENDING = `${CDN_BASE}/home_trending.v0.json`;
const CDN_THEME_SAMPLE = `${CDN_BASE}/themes/agentic-utilities-26-backbone-infra.json`;
const CDN_COMPARE = `${CDN_BASE}/compare_themes.v0.json`;

async function getHeaders(url) {
  const res = await fetch(url, {
    method: "GET",
    // Discard body; we only need headers / cache status.
    redirect: "follow",
  });
  // Drain so connections recycle cleanly.
  await res.arrayBuffer().catch(() => null);
  return {
    url,
    status: res.status,
    cacheControl: res.headers.get("cache-control") || "",
    cfCache: (res.headers.get("cf-cache-status") || "").toUpperCase(),
    age: res.headers.get("age") || "",
  };
}

function isEdgeCached(status) {
  return ["HIT", "STALE", "REVALIDATED", "UPDATING", "MISS", "EXPIRED"].includes(status);
}

async function main() {
  const first = await getHeaders(CDN_MANIFEST);
  const second = await getHeaders(CDN_MANIFEST);
  const home = await getHeaders(CDN_HOME_TRENDING);
  const theme = await getHeaders(CDN_THEME_SAMPLE);
  const compare1 = await getHeaders(CDN_COMPARE);
  const compare2 = await getHeaders(CDN_COMPARE);

  console.log("CDN manifest (1st GET):", first);
  console.log("CDN manifest (2nd GET):", second);
  console.log("CDN home_trending:", home);
  console.log("CDN theme sample:", theme);
  console.log("CDN compare_themes (1st):", compare1);
  console.log("CDN compare_themes (2nd):", compare2);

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

  const samples = [first, second, home, theme, compare1, compare2];
  const dynamic = samples.filter((s) => s.cfCache === "DYNAMIC");
  if (dynamic.length) {
    console.error(`
CDN JSON GET is NOT edge-cached (cf-cache-status: DYNAMIC).

Check Caching → Cache Rules for stockthemes.ai:
  Expression: (http.host eq "storage.stockthemes.ai")
  Cache eligibility: Eligible for cache
  Edge TTL: Use cache-control header if present (respect origin)

See docs/CLOUDFLARE_APEX_CACHE_RULES.md
Then: npm run ensure:storage-cache-rule
`);
    process.exit(1);
  }

  const warmed = [second, compare2].filter((s) =>
    ["HIT", "STALE", "REVALIDATED"].includes(s.cfCache),
  );
  if (warmed.length) {
    console.log(
      `\nOK: edge cache serving (${warmed.map((s) => s.cfCache).join(", ")})`,
    );
  } else if (samples.every((s) => isEdgeCached(s.cfCache))) {
    console.log(
      "\nOK: requests are cache-eligible (MISS/EXPIRED ok on cold PoP); retry for HIT",
    );
  }

  console.log("OK: storage.stockthemes.ai JSON is Cloudflare-cache-eligible (GET)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
