import type { OverlayEntityKind } from "@/lib/chartSidecar";
import { parseJsonPayload } from "@/lib/parseJsonPayload";
import { publicAssetPath } from "@/lib/siteUrl";
import { stockthemesBrowserCacheBusterQuery, stockthemesBrowserFetchCache } from "@/lib/stockthemesCache";
import {
  stockthemesBrowserOverlayFixtures,
  stockthemesBrowserSidecarFetchBase,
  stockthemesPublicDataBase,
} from "@/lib/stockthemesPublicBase";
import { themeTierBBrowserPath } from "@/lib/themeTierB";
import type { ChartMedianSidecarV0 } from "@/types/chart_median.v0";

export { medianWindowKeys, medianWindowPerformance } from "@/lib/medianChartWindow";

export const MEDIAN_SIDECAR_SUFFIX = ".median.v0.json";

export type ChartAggregation = "weighted" | "median";

export function parseChartMedianSidecar(raw: string): ChartMedianSidecarV0 | null {
  try {
    const data = parseJsonPayload<ChartMedianSidecarV0>(raw);
    if (data?.schema_version !== "chart_median.v0") return null;
    if (data.entity_type !== "theme" && data.entity_type !== "group") return null;
    if (!Array.isArray(data.dates) || !data.dates.length) return null;
    if (!data.windows || typeof data.windows !== "object") return null;
    return data;
  } catch {
    return null;
  }
}

const medianCache = new Map<string, ChartMedianSidecarV0 | null>();
const medianInflight = new Map<string, Promise<ChartMedianSidecarV0 | null>>();

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: "omit", cache: stockthemesBrowserFetchCache() });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/**
 * Median sidecar for a theme (Tier B via ``/cdn-app``) or group (public bucket).
 * Null when the entity is too thin for a Median line or the file is not published yet.
 */
export async function fetchChartMedianSidecar(
  kind: OverlayEntityKind,
  slug: string,
): Promise<ChartMedianSidecarV0 | null> {
  if (kind !== "theme" && kind !== "group") return null;
  const normalized = slug.trim();
  if (!normalized) return null;
  const key = `${kind}:${normalized}`;
  const cacheEnabled = process.env.NODE_ENV !== "development";
  if (cacheEnabled && medianCache.has(key)) return medianCache.get(key)!;

  let promise = medianInflight.get(key);
  if (!promise) {
    promise = (async () => {
      const q = stockthemesBrowserCacheBusterQuery();
      const rel = `${kind === "theme" ? "themes" : "groups"}/${encodeURIComponent(normalized)}${MEDIAN_SIDECAR_SUFFIX}`;
      let raw: string | null = null;
      if (stockthemesPublicDataBase()) {
        if (kind === "theme") {
          raw = await fetchText(`${themeTierBBrowserPath(normalized, MEDIAN_SIDECAR_SUFFIX)}?${q}`);
        } else {
          const base = stockthemesBrowserSidecarFetchBase();
          if (base) raw = await fetchText(`${base}/${rel}?${q}`);
        }
      }
      if (
        !raw &&
        (stockthemesBrowserOverlayFixtures() ||
          !stockthemesPublicDataBase() ||
          process.env.NODE_ENV === "development")
      ) {
        raw = await fetchText(publicAssetPath(`/fixtures/${rel}`));
      }
      return raw ? parseChartMedianSidecar(raw) : null;
    })();
    medianInflight.set(key, promise);
    void promise.finally(() => {
      if (medianInflight.get(key) === promise) medianInflight.delete(key);
    });
  }
  const result = await promise;
  if (cacheEnabled) medianCache.set(key, result);
  return result;
}
