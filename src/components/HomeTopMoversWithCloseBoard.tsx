"use client";

import { useEffect, useMemo, useState } from "react";

import { HomeTopMoversTickerLive } from "@/components/HomeTopMoversTickerLive";
import {
  buildCloseMoversBoard,
  type CloseMoversBoardPayload,
} from "@/lib/buildCloseMoversBoard";
import {
  isCloseMoversBoardWindow,
  isSessionCloseMoversAsOfReady,
  isWeekendCloseMoversBoardWindow,
  isWeekdayCloseMoversBoardWindow,
} from "@/lib/closeMoversBoardWindow";
import {
  homeTopMoversTickerPeriod,
  type TopMoverTickerItem,
  type TopMoverTickerPeriod,
} from "@/lib/buildTopMoversTicker";
import {
  useLiveCompareBundles,
  type ServerCompareSeed,
} from "@/hooks/useLiveCompareBundles";
import { fetchHomeCloseMoverBlurbsBrowser } from "@/lib/fetchHomeCloseMoverBlurbsBrowser";
import { pickHomeTopMovers } from "@/lib/pickHomeTopMovers";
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
 * close→7a window is open **and** movers ``as_of`` is post-close (or
 * ``/?close_leaders=1``) — nothing in SSR HTML. Clock + period stay on the
 * client so a static Pages bake does not freeze 1D/10D across the morning hide.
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
  const [clockOk, setClockOk] = useState(false);
  // Seed from the static bake so hydration matches; then follow the ET clock.
  const [livePeriod, setLivePeriod] = useState<TopMoverTickerPeriod | undefined>(period);

  const { topMoversBundle, liveTickerPerformanceAsOf } = useLiveCompareBundles(
    serverCompare,
    serverTopMovers,
  );

  const moversAsOf = useMemo(() => {
    return (
      topMoversBundle?.as_of ||
      liveTickerPerformanceAsOf ||
      tickerPerformanceAsOf ||
      ""
    ).trim();
  }, [liveTickerPerformanceAsOf, tickerPerformanceAsOf, topMoversBundle?.as_of]);

  useEffect(() => {
    const sync = () => {
      setClockOk(isCloseMoversBoardWindow() || wantsCloseLeadersPreview());
      setLivePeriod(homeTopMoversTickerPeriod());
    };
    sync();
    const id = window.setInterval(sync, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const activePeriod = livePeriod ?? period;
  const periodItems = useMemo(() => {
    if (!activePeriod) return items;
    const picked = pickHomeTopMovers(topMoversBundle ?? serverTopMovers, activePeriod);
    return picked.length > 0 ? picked : items;
  }, [activePeriod, items, serverTopMovers, topMoversBundle]);

  // Weekday 1D board needs real closing prints — wall-clock after 4pm alone is
  // not enough (midday home_top_movers / compare as_of must not show as "1D close").
  // Weekend 10D board stays clock-window only. Preview query bypasses the as_of gate.
  const wantBoard = useMemo(() => {
    if (wantsCloseLeadersPreview()) return true;
    if (!clockOk) return false;
    if (isWeekendCloseMoversBoardWindow() && !isWeekdayCloseMoversBoardWindow()) {
      return true;
    }
    return isSessionCloseMoversAsOfReady(moversAsOf);
  }, [clockOk, moversAsOf]);

  // Weekday overnight board is 1D; weekend board (Sat 7a → Mon 7a) is 10D.
  const boardPeriodOk = isWeekendCloseMoversBoardWindow()
    ? activePeriod === "10D"
    : activePeriod === "1D";
  const boardHorizon = activePeriod === "10D" ? "10D" : "1D";

  // Paint chips immediately from movers; attach blurbs when the (session-cached) fetch returns.
  useEffect(() => {
    if (!wantBoard || !boardPeriodOk) {
      setBoard(null);
      return;
    }
    setBoard(buildCloseMoversBoard(periodItems, blurbs, { n: 15, horizon: boardHorizon }));
  }, [wantBoard, boardPeriodOk, boardHorizon, periodItems, blurbs]);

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
      items={periodItems}
      period={activePeriod}
      asOfLabel={asOfLabel}
      tickerPerformanceAsOf={tickerPerformanceAsOf}
      serverCompare={serverCompare}
      serverTopMovers={serverTopMovers}
      closeBoard={activeBoard}
    />
  );
}
