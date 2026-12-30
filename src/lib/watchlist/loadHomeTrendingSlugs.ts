import { stockthemesPublicDataBase } from "@/lib/stockthemesPublicBase";
import {
  stockthemesBrowserCacheBusterQuery,
  stockthemesBrowserFetchCache,
} from "@/lib/stockthemesCache";
import type { HomeTrendingV0 } from "@/types/home_trending.v0";

function clientBasePath(): string {
  const raw = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").trim().replace(/\/$/, "");
  if (!raw) return "";
  return raw.startsWith("/") ? raw : `/${raw}`;
}

function trendingFetchUrls(): string[] {
  const prefix = clientBasePath();
  const fixture = `${prefix}/fixtures/home_trending.v0.json`;
  const sameOrigin = `${prefix}/home_trending.v0.json`.replace(/\/+/g, "/");
  const base = stockthemesPublicDataBase();
  if (!base) return [fixture, sameOrigin];
  const upstream = `${base.replace(/\/$/, "")}/home_trending.v0.json`;
  if (process.env.NODE_ENV === "development") {
    return [upstream, sameOrigin, fixture];
  }
  return [sameOrigin, upstream, fixture];
}

function slugsFromBundle(data: HomeTrendingV0): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of data.rows || []) {
    const slug = String(row.slug || "")
      .trim()
      .toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
  }
  return out;
}

/** Current homepage trending theme slugs, in editor order. */
export async function loadHomeTrendingSlugs(): Promise<string[]> {
  const buster = stockthemesBrowserCacheBusterQuery();
  let lastError: Error | null = null;
  for (const url of trendingFetchUrls()) {
    try {
      const href = url.includes("?") ? `${url}&${buster}` : `${url}?${buster}`;
      const res = await fetch(href, {
        credentials: "omit",
        cache: stockthemesBrowserFetchCache(),
      });
      if (!res.ok) {
        lastError = new Error(`HTTP ${res.status}`);
        continue;
      }
      const data = (await res.json()) as HomeTrendingV0;
      if (!data || !Array.isArray(data.rows)) {
        lastError = new Error("Invalid home trending JSON");
        continue;
      }
      const slugs = slugsFromBundle(data);
      if (slugs.length) return slugs;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error("Could not load trending themes.");
}
