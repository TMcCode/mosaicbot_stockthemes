import { publicAssetPath } from "@/lib/siteUrl";
import {
  stockthemesBrowserCacheBusterQuery,
  stockthemesBrowserFetchCache,
} from "@/lib/stockthemesCache";
import {
  stockthemesBrowserOverlayFixtures,
  stockthemesBrowserSidecarFetchBase,
  stockthemesPublicDataBase,
} from "@/lib/stockthemesPublicBase";
import { DMA_SIDECAR_SUFFIX, parseChartDmaSidecar } from "@/lib/chartDma";
import type { ChartDmaSidecarV0 } from "@/types/chart_dma.v0";

const dmaResultCache = new Map<string, ChartDmaSidecarV0 | null>();
const dmaInflight = new Map<string, Promise<ChartDmaSidecarV0 | null>>();

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      credentials: "omit",
      cache: stockthemesBrowserFetchCache(),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

/** Lazy-load ticker DMA sidecar. Cached for the tab after the first successful fetch. */
export async function fetchChartDmaSidecar(ticker: string): Promise<ChartDmaSidecarV0 | null> {
  const slug = String(ticker || "").trim().toUpperCase();
  if (!slug) return null;
  const cacheEnabled = process.env.NODE_ENV !== "development";
  if (cacheEnabled && dmaResultCache.has(slug)) return dmaResultCache.get(slug)!;

  let promise = dmaInflight.get(slug);
  if (!promise) {
    promise = (async () => {
      const path = `tickers/${encodeURIComponent(slug)}${DMA_SIDECAR_SUFFIX}`;
      const q = stockthemesBrowserCacheBusterQuery();
      const sidecarBase = stockthemesBrowserSidecarFetchBase();
      if (sidecarBase) {
        const raw = await fetchText(`${sidecarBase}/${path}?${q}`);
        const parsed = raw ? parseChartDmaSidecar(raw) : null;
        if (parsed) return parsed;
      }
      if (stockthemesBrowserOverlayFixtures() || !stockthemesPublicDataBase()) {
        const raw = await fetchText(publicAssetPath(`/fixtures/${path}`));
        return raw ? parseChartDmaSidecar(raw) : null;
      }
      return null;
    })();
    dmaInflight.set(slug, promise);
    void promise.finally(() => {
      if (dmaInflight.get(slug) === promise) dmaInflight.delete(slug);
    });
  }

  const result = await promise;
  if (result && cacheEnabled) dmaResultCache.set(slug, result);
  return result;
}
