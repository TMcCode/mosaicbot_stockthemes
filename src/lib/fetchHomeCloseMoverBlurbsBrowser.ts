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

/** Browser fetch for Claude / sheet blurbs on the post-close movers board. */
export async function fetchHomeCloseMoverBlurbsBrowser(): Promise<HomeCloseMoverBlurbsV0 | null> {
  const base = stockthemesBrowserSidecarFetchBase();
  if (!base) return null;
  const url = `${base.replace(/\/$/, "")}/${HOME_CLOSE_MOVER_BLURBS_OBJECT}`;
  try {
    const res = await fetch(url, { credentials: "omit", cache: "no-cache" });
    if (!res.ok) return null;
    return parseBlurbs(await res.text());
  } catch {
    return null;
  }
}
