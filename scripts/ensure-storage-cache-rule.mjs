/**
 * Create/update the zone Cache Rule that makes storage.stockthemes.ai JSON
 * Eligible for cache (respect origin Cache-Control).
 *
 * Requires CLOUDFLARE_API_TOKEN with Zone → Cache Rules → Edit, and
 * CLOUDFLARE_ZONE_ID for stockthemes.ai.
 *
 * Usage:
 *   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ZONE_ID=… node scripts/ensure-storage-cache-rule.mjs
 */
const ZONE = (process.env.CLOUDFLARE_ZONE_ID || "").trim();
const TOKEN = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
const HOST = "storage.stockthemes.ai";
const RULE_DESCRIPTION = "Cache R2 public JSON on storage.stockthemes.ai";

if (!ZONE || !TOKEN) {
  console.error("Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ZONE_ID");
  process.exit(1);
}

async function cf(method, path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok && json.success !== false, status: res.status, json };
}

const desiredRule = {
  expression: `(http.host eq "${HOST}")`,
  description: RULE_DESCRIPTION,
  action: "set_cache_settings",
  enabled: true,
  action_parameters: {
    cache: true,
    edge_ttl: { mode: "respect_origin" },
    browser_ttl: { mode: "respect_origin" },
  },
};

async function main() {
  const entry = await cf(
    "GET",
    `/zones/${ZONE}/rulesets/phases/http_request_cache_settings/entrypoint`,
  );
  if (!entry.ok && entry.status === 404) {
    // No ruleset yet — PUT creates the phase entrypoint.
  } else if (!entry.ok) {
    console.error(
      "Cannot read cache rules entrypoint:",
      entry.status,
      JSON.stringify(entry.json.errors || entry.json, null, 2),
    );
    console.error(
      "\nToken needs Zone → Cache Rules → Edit (purge-only tokens fail with auth error 10000).",
    );
    process.exit(1);
  }

  const existingRules = Array.isArray(entry.json?.result?.rules)
    ? entry.json.result.rules
    : [];
  const others = existingRules.filter(
    (r) =>
      String(r.description || "") !== RULE_DESCRIPTION &&
      String(r.expression || "") !== desiredRule.expression,
  );
  const rules = [...others, desiredRule];

  const put = await cf(
    "PUT",
    `/zones/${ZONE}/rulesets/phases/http_request_cache_settings/entrypoint`,
    { rules },
  );
  if (!put.ok) {
    console.error(
      "Failed to upsert cache rule:",
      put.status,
      JSON.stringify(put.json.errors || put.json, null, 2),
    );
    process.exit(1);
  }

  console.log(`OK: cache rule for ${HOST} is Eligible for cache (respect origin TTL)`);
  console.log("Verify: npm run verify:cdn  (expect MISS then HIT, never DYNAMIC)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
