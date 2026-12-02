import { stockthemesBrowserFetchCache } from "@/lib/stockthemesCache";
import { stockthemesBrowserSidecarFetchBase } from "@/lib/stockthemesPublicBase";
import {
  HOME_CLOSE_MOVER_BLURBS_OBJECT,
  type HomeCloseMoverBlurbsV0,
} from "@/types/home_close_mover_blurbs.v0";

function parseBlurbs(raw: string): HomeCloseMoverBlurbsV0 | null {
  try {
    const data = JSON.parse(raw) as HomeCloseMoverBlurbsV0;
    if (data?.schema_version !== 0 || !Array.isArray(data.items)) return null;
    return data;
  } catch {
    return null;
  }
}

/** Session memo — blurbs publish once post-close; avoid re-hitting CDN on remount. */
let cached: HomeCloseMoverBlurbsV0 | null | undefined;
let inflight: Promise<HomeCloseMoverBlurbsV0 | null> | null = null;

/** Browser fetch for Claude / sheet blurbs on the post-close movers board. */
export async function fetchHomeCloseMoverBlurbsBrowser(): Promise<HomeCloseMoverBlurbsV0 | null> {
  if (cached !== undefined) return cached;
  if (inflight) return inflight;

  const base = stockthemesBrowserSidecarFetchBase();
  if (!base) {
    cached = null;
    return null;
  }
  const url = `${base.replace(/\/$/, "")}/${HOME_CLOSE_MOVER_BLURBS_OBJECT}`;
  inflight = (async () => {
    try {
      const res = await fetch(url, {
        credentials: "omit",
        cache: stockthemesBrowserFetchCache(),
      });
      if (!res.ok) {
        // Don't cache misses — publish may land mid-evening.
        return null;
      }
      const parsed = parseBlurbs(await res.text());
      cached = parsed;
      return parsed;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}
