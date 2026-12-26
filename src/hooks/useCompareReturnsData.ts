"use client";

import { useEffect, useRef, useState } from "react";

import {
  priceReturnsBrowserCacheBusterQuery,
  priceReturnsRevalidateSeconds,
  stockthemesBrowserFetchCache,
} from "@/lib/stockthemesCache";
import { publicAssetPath } from "@/lib/siteUrl";
import { stockthemesBrowserSidecarFetchBase } from "@/lib/stockthemesPublicBase";
import {
  compareMedianBundlePath,
  parseCompareMedianBundle,
  type CompareMedianBundleV0,
  type CompareMedianKind,
} from "@/lib/compareMedian";
import type { CompareGroupsV0 } from "@/types/compare_groups.v0";

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    credentials: "omit",
    cache: stockthemesBrowserFetchCache(),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function loadCompareMedianBundle(
  base: string,
  kind: CompareMedianKind,
): Promise<CompareMedianBundleV0 | null> {
  const rel = compareMedianBundlePath(kind);
  try {
    return parseCompareMedianBundle(await fetchJson(`${base}/${rel}?${priceReturnsBrowserCacheBusterQuery()}`));
  } catch (err) {
    if (process.env.NODE_ENV !== "development") throw err;
    return parseCompareMedianBundle(await fetchJson(publicAssetPath(`/fixtures/${rel}`)));
  }
}

/** One request per bundle per page session: the availability probe, prefetch, and toggle share it. */
const compareMedianRequests = new Map<CompareMedianKind, Promise<CompareMedianBundleV0 | null>>();

function fetchCompareMedianBundle(
  base: string,
  kind: CompareMedianKind,
): Promise<CompareMedianBundleV0 | null> {
  let request = compareMedianRequests.get(kind);
  if (!request) {
    request = loadCompareMedianBundle(base, kind);
    compareMedianRequests.set(kind, request);
    request.then(
      (bundle) => {
        if (!bundle) compareMedianRequests.delete(kind);
      },
      () => compareMedianRequests.delete(kind),
    );
  }
  return request;
}

/** Warm the bundle before the Median click (hover / focus / touch). */
export function prefetchCompareMedianBundle(kind: CompareMedianKind): void {
  const base = stockthemesBrowserSidecarFetchBase();
  if (base) void fetchCompareMedianBundle(base, kind).catch(() => {});
}

function parseCompareGroups(value: unknown): CompareGroupsV0 | null {
  if (!value || typeof value !== "object") return null;
  const bundle = value as Partial<CompareGroupsV0>;
  if (bundle.schema_version !== 0 || !bundle.as_of || !Array.isArray(bundle.rows)) return null;
  return bundle as CompareGroupsV0;
}

export function useLazyCompareGroups(active: boolean): {
  bundle: CompareGroupsV0 | null;
  loading: boolean;
  failed: boolean;
} {
  const base = stockthemesBrowserSidecarFetchBase();
  const [bundle, setBundle] = useState<CompareGroupsV0 | null>(null);
  const bundleRef = useRef<CompareGroupsV0 | null>(null);
  const lastFetchAtRef = useRef(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active || !base) return;
    let cancelled = false;
    const refresh = async () => {
      if (!bundleRef.current) setLoading(true);
      try {
        const raw = await fetchJson(
          `${base}/compare_groups.v0.json?${priceReturnsBrowserCacheBusterQuery()}`,
        );
        const parsed = parseCompareGroups(raw);
        if (!cancelled && parsed) {
          bundleRef.current = parsed;
          lastFetchAtRef.current = Date.now();
          setBundle(parsed);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const intervalMs = priceReturnsRevalidateSeconds() * 1000;
    if (!bundleRef.current || Date.now() - lastFetchAtRef.current >= intervalMs) {
      void refresh();
    }
    const id = window.setInterval(refresh, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [active, base]);

  return { bundle, loading, failed };
}

/** True once the published median compare bundles exist (probes the small groups file). */
export function useCompareMedianAvailable(): boolean {
  const base = stockthemesBrowserSidecarFetchBase();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!base) return;
    let cancelled = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      void fetchCompareMedianBundle(base, "groups")
        .then((parsed) => {
          if (!cancelled) setAvailable(Boolean(parsed));
        })
        .catch(() => {
          /* toggle stays hidden */
        });
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(run, { timeout: 2500 });
    } else {
      timeoutId = setTimeout(run, 400);
    }
    return () => {
      cancelled = true;
      if (idleId != null && typeof window !== "undefined" && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [base]);
  return available;
}

export function useCompareMedianBundle(
  kind: CompareMedianKind,
  active: boolean,
): { bundle: CompareMedianBundleV0 | null; loading: boolean; failed: boolean } {
  const base = stockthemesBrowserSidecarFetchBase();
  const [bundles, setBundles] = useState<Partial<Record<CompareMedianKind, CompareMedianBundleV0>>>({});
  const [failedKinds, setFailedKinds] = useState<Partial<Record<CompareMedianKind, true>>>({});
  const have = Boolean(bundles[kind]);
  const failed = Boolean(failedKinds[kind]);

  useEffect(() => {
    if (!active || !base || have || failed) return;
    let cancelled = false;
    const markFailed = () => {
      if (!cancelled) setFailedKinds((prev) => ({ ...prev, [kind]: true }));
    };
    void fetchCompareMedianBundle(base, kind)
      .then((parsed) => {
        if (!parsed) return markFailed();
        if (!cancelled) setBundles((prev) => ({ ...prev, [kind]: parsed }));
      })
      .catch(markFailed);
    return () => {
      cancelled = true;
    };
  }, [active, base, kind, have, failed]);

  const loading = Boolean(active && base && !have && !failed);
  return { bundle: bundles[kind] ?? null, loading, failed };
}
