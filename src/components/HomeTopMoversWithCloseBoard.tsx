"use client";

import { useEffect, useState } from "react";

import { HomeTopMoversTickerLive } from "@/components/HomeTopMoversTickerLive";
import {
  buildCloseMoversBoard,
  type CloseMoversBoardPayload,
} from "@/lib/buildCloseMoversBoard";
import {
  isCloseMoversBoardWindow,
  isWeekendCloseMoversBoardWindow,
} from "@/lib/closeMoversBoardWindow";
import type { TopMoverTickerItem, TopMoverTickerPeriod } from "@/lib/buildTopMoversTicker";
import type { ServerCompareSeed } from "@/hooks/useLiveCompareBundles";
import { fetchHomeCloseMoverBlurbsBrowser } from "@/lib/fetchHomeCloseMoverBlurbsBrowser";
import type { HomeCloseMoverBlurbsV0 } from "@/types/home_close_mover_blurbs.v0";
import type { HomeTopMoversV0 } from "@/types/home_top_movers.v0";

type Props = {
  items: TopMoverTickerItem[];
  period?: TopMoverTickerPeriod;
  asOfLabel?: string;
  tickerPerformanceAsOf?: string;
  serverCompare?: ServerCompareSeed;
  serverTopMovers?: HomeTopMoversV0 | null;
};

function wantsCloseLeadersPreview(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("close_leaders") === "1";
  } catch {
    return false;
  }
}

/**
 * Top movers + optional post-close board. Board data/JS load only when the
 * close→4a window is open (or ``/?close_leaders=1``) — nothing in SSR HTML.
 */
export function HomeTopMoversWithCloseBoard({
  items,
  period,
  asOfLabel,
  tickerPerformanceAsOf,
  serverCompare = null,
  serverTopMovers = null,
}: Props) {
  const [board, setBoard] = useState<CloseMoversBoardPayload | null>(null);
  const [blurbs, setBlurbs] = useState<HomeCloseMoverBlurbsV0 | null>(null);
  const [wantBoard, setWantBoard] = useState(false);

  useEffect(() => {
    const sync = () => {
      setWantBoard(isCloseMoversBoardWindow() || wantsCloseLeadersPreview());
    };
    sync();
    const id = window.setInterval(sync, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Weekday overnight board is 1D; weekend board (Sat 6a → Mon 4a) is 10D.
  const boardPeriodOk = isWeekendCloseMoversBoardWindow()
    ? period === "10D"
    : period === "1D";

  // Paint chips immediately from movers; attach blurbs when the (session-cached) fetch returns.
  useEffect(() => {
    if (!wantBoard || !boardPeriodOk) {
      setBoard(null);
      return;
    }
    setBoard(buildCloseMoversBoard(items, blurbs, { n: 15 }));
  }, [wantBoard, boardPeriodOk, items, blurbs]);

  useEffect(() => {
    if (!wantBoard || !boardPeriodOk) return;
    let cancelled = false;
    void (async () => {
      const next = await fetchHomeCloseMoverBlurbsBrowser();
      if (cancelled || !next) return;
      setBlurbs(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [wantBoard, boardPeriodOk]);

  const activeBoard = wantBoard && boardPeriodOk ? board : null;

  return (
    <HomeTopMoversTickerLive
      items={items}
      period={period}
      asOfLabel={asOfLabel}
      tickerPerformanceAsOf={tickerPerformanceAsOf}
      serverCompare={serverCompare}
      serverTopMovers={serverTopMovers}
      closeBoard={activeBoard}
    />
  );
}
