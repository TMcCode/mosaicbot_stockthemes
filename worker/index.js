/**
 * Cloudflare Worker entry for stockthemes.ai (Workers Static Assets).
 *
 * Static assets (`out/`) are served directly by Cloudflare's edge without invoking
 * this Worker, except for routes listed in `assets.run_worker_first` in wrangler.toml:
 *   - /cdn-app/*  → same-origin Tier B proxy to private R2 (`MOSAIC_THEMES`)
 *   - /stocks/*   → static fixture/allowlist if present, else `/stocks/ondemand` shell + SEO meta
 */

import {
  onRequestGet as cdnAppGet,
  onRequestHead as cdnAppHead,
  onRequestOptions as cdnAppOptions,
} from "../functions/cdn-app/[[path]].js";
import {
  onRequestGet as stockGet,
  onRequestHead as stockHead,
} from "../functions/stocks/[ticker].js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Same-origin Tier B R2 proxy: /cdn-app/<path>
    if (pathname.startsWith("/cdn-app/")) {
      const rest = pathname.slice("/cdn-app/".length);
      const segments = rest ? rest.split("/").filter(Boolean) : [];
      const context = { request, env, ctx, params: { path: segments } };
      if (request.method === "GET") return cdnAppGet(context);
      if (request.method === "HEAD") return cdnAppHead(context);
      if (request.method === "OPTIONS") return cdnAppOptions(context);
      return new Response("Method Not Allowed", { status: 405 });
    }

    // 2. On-demand stock pages: /stocks/<ticker>
    if (pathname.startsWith("/stocks/")) {
      const rest = pathname.slice("/stocks/".length).replace(/\/+$/, "");
      // Single-segment /stocks/<ticker> (skip /stocks/ondemand* and nested paths)
      if (
        rest &&
        !rest.includes("/") &&
        rest !== "ondemand" &&
        rest !== "ondemand.html"
      ) {
        const context = { request, env, ctx, params: { ticker: rest } };
        if (request.method === "GET") return stockGet(context);
        if (request.method === "HEAD") return stockHead(context);
      }
    }

    // 3. Fallback to static assets
    return env.ASSETS.fetch(request);
  },
};
