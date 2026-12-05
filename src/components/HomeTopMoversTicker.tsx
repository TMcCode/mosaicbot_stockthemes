"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import dynamic from "next/dynamic";

import type { CloseMoversBoardPayload } from "@/lib/buildCloseMoversBoard";
import type { TopMoverTickerItem, TopMoverTickerPeriod } from "@/lib/buildTopMoversTicker";
import { rotationThemeLabelSuffix } from "@/lib/rotationThemeLabel";
import { trendingColumnHeader } from "@/lib/trendingCompareMetrics";
import { trendingReturnHeatStyle } from "@/lib/trendingPerfHeat";

import styles from "./HomeTopMoversTicker.module.css";

const HomeCloseMoversBoard = dynamic(
  () =>
    import("@/components/HomeCloseMoversBoard").then((m) => m.HomeCloseMoversBoard),
  { ssr: false },
);

const CLOSE_BOARD_STORAGE_KEY = "st-home-close-movers-expanded";
/** ET calendar day the expand/collapse preference applies to — new day → open by default. */
const CLOSE_BOARD_DAY_KEY = "st-home-close-movers-expanded-day";

function etCalendarDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Expanded after close unless the user collapsed it earlier *today* (ET). */
function readCloseBoardExpanded(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const today = etCalendarDay();
    if (window.localStorage.getItem(CLOSE_BOARD_DAY_KEY) !== today) {
      window.localStorage.setItem(CLOSE_BOARD_DAY_KEY, today);
      window.localStorage.setItem(CLOSE_BOARD_STORAGE_KEY, "1");
      return true;
    }
    return window.localStorage.getItem(CLOSE_BOARD_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * Wall-clock seconds for one full marquee loop (higher = slower).
 * Dual lanes stay calm — especially on mobile — so opposite scroll doesn’t feel busy.
 */
const LOOP_SECONDS = {
  top: { desktop: 240, mobile: 360 },
  bottom: { desktop: 280, mobile: 420 },
} as const;

const DRAG_THRESHOLD_PX = 5;
const CLICK_SUPPRESS_MS = 400;
const KEY_STEP_PX = 120;

function fmtPct(v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(2)}%`;
}

type Props = {
  items: TopMoverTickerItem[];
  /** 1D on weekdays (ET); 10D on Sat/Sun — set on server with `homeTopMoversTickerPeriod()`. */
  period?: TopMoverTickerPeriod;
  /** Pre-formatted on the server to avoid locale hydration mismatches. */
  asOfLabel?: string;
  /**
   * Post-close top/bottom 15 (+ why-moved blurbs). Same “Top movers today” shell:
   * expanded = board, collapsed = marquee ticker.
   */
  closeBoard?: CloseMoversBoardPayload | null;
};

function wrapOffset(offset: number, half: number): number {
  if (half <= 0) return 0;
  const wrapped = offset % half;
  return wrapped < 0 ? wrapped + half : wrapped;
}

function TickerChip({
  item,
  suppressClickUntil,
}: {
  item: TopMoverTickerItem;
  suppressClickUntil: React.RefObject<number>;
}) {
  const heat =
    item.returnPct != null && Number.isFinite(item.returnPct)
      ? trendingReturnHeatStyle(item.returnPct)
      : undefined;
  return (
    <Link
      href={`/themes/${encodeURIComponent(item.slug)}`}
      className={styles.chip}
      style={
        heat
          ? { backgroundColor: heat.backgroundColor, color: heat.color }
          : undefined
      }
      draggable={false}
      onClick={(e) => {
        if (Date.now() < suppressClickUntil.current) {
          e.preventDefault();
        }
      }}
    >
      <span className={styles.chipRank}>
        {item.tier === "top" ? `#${item.rank}` : `▼${item.rank}`}
      </span>
      <span className={styles.chipName}>{rotationThemeLabelSuffix(item.name)}</span>
      <span className={styles.chipPct}>{fmtPct(item.returnPct)}</span>
    </Link>
  );
}

type LaneProps = {
  items: TopMoverTickerItem[];
  /** +1 = content drifts left; −1 = content drifts right. */
  direction: 1 | -1;
  loopDesktop: number;
  loopMobile: number;
  reducedMotion: boolean;
  /** Shared pause from header / sibling hover. */
  externallyPaused: boolean;
  onHoverChange: (paused: boolean) => void;
  ariaLabel: string;
};

/** One auto-scroll marquee band with hover pause, wheel/drag scrub, and theme links. */
function MarqueeLane({
  items,
  direction,
  loopDesktop,
  loopMobile,
  reducedMotion,
  externallyPaused,
  onHoverChange,
  ariaLabel,
}: LaneProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const suppressClickUntil = useRef(0);
  const dragRef = useRef({ pointerId: -1, startX: 0, startOffset: 0, moved: false });
  const loopSecondsRef = useRef(loopDesktop);
  const offsetRef = useRef(0);
  const halfRef = useRef(0);
  const [scrubbing, setScrubbing] = useState(false);

  const autoPaused = externallyPaused || scrubbing;

  const setOffset = useCallback((next: number) => {
    const track = trackRef.current;
    offsetRef.current = wrapOffset(next, halfRef.current);
    if (track) {
      track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const apply = () => {
      loopSecondsRef.current = mq.matches ? loopMobile : loopDesktop;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [loopDesktop, loopMobile]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      halfRef.current = track.scrollWidth / 2;
      setOffset(offsetRef.current);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [items.length, setOffset]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || reducedMotion || autoPaused) return;

    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      if (!track.isConnected) return;
      const half = halfRef.current;
      if (half > 0) {
        const dt = Math.min(now - last, 48);
        const delta = (half / (loopSecondsRef.current * 1000)) * dt * direction;
        setOffset(offsetRef.current + delta);
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoPaused, reducedMotion, items.length, setOffset, direction]);

  useEffect(() => {
    return () => {
      const el = viewportRef.current;
      const drag = dragRef.current;
      if (!el || drag.pointerId < 0) return;
      try {
        el.releasePointerCapture(drag.pointerId);
      } catch {
        /* capture already released */
      }
      dragRef.current = { pointerId: -1, startX: 0, startOffset: 0, moved: false };
    };
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta === 0) return;
      e.preventDefault();
      setOffset(offsetRef.current + delta);
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [items.length, setOffset]);

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startOffset: offsetRef.current,
      moved: false,
    };
  }, []);

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = viewportRef.current;
      const drag = dragRef.current;
      if (!el || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        drag.moved = true;
        setScrubbing(true);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (drag.moved) {
        setOffset(drag.startOffset - dx);
      }
    },
    [setOffset],
  );

  const endPointerDrag = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    const drag = dragRef.current;
    if (!el || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      suppressClickUntil.current = Date.now() + CLICK_SUPPRESS_MS;
    }
    dragRef.current = { pointerId: -1, startX: 0, startOffset: 0, moved: false };
    setScrubbing(false);
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  }, []);

  const renderSequence = (keyPrefix: string) => (
    <div className={styles.sequence}>
      {items.map((item) => (
        <TickerChip
          key={`${keyPrefix}-${item.tier}-${item.rank}-${item.slug}`}
          item={item}
          suppressClickUntil={suppressClickUntil}
        />
      ))}
    </div>
  );

  const viewportClass = [
    styles.viewport,
    scrubbing ? styles.viewportDragging : "",
    reducedMotion ? styles.viewportReducedMotion : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={viewportRef}
      className={viewportClass}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointerDrag}
      onPointerCancel={endPointerDrag}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setOffset(offsetRef.current + KEY_STEP_PX);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setOffset(offsetRef.current - KEY_STEP_PX);
        }
      }}
      role="region"
      aria-roledescription="carousel"
      tabIndex={0}
      aria-label={ariaLabel}
    >
      <div ref={trackRef} className={styles.track}>
        {renderSequence("a")}
        {renderSequence("b")}
      </div>
    </div>
  );
}

/** Dual-lane top/bottom movers marquee with hover pause, wheel/drag scrub, and theme links. */
export function HomeTopMoversTicker({
  items,
  period = "1D",
  asOfLabel,
  closeBoard = null,
}: Props) {
  const hasCloseBoard = Boolean(closeBoard?.top.length || closeBoard?.bottom.length);
  const [boardExpanded, setBoardExpanded] = useState(readCloseBoardExpanded);

  // Close board can arrive after first paint — reopen for a new ET day if still collapsed from yesterday.
  useEffect(() => {
    if (!hasCloseBoard) return;
    setBoardExpanded(readCloseBoardExpanded());
  }, [hasCloseBoard]);

  const [hoverPaused, setHoverPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const externallyPaused = hoverPaused || userPaused;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReducedMotion(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const { topItems, bottomItems } = useMemo(() => {
    const safe = items.filter((i) => i.returnPct != null && Number.isFinite(i.returnPct));
    return {
      topItems: safe.filter((i) => i.tier === "top"),
      bottomItems: safe.filter((i) => i.tier === "bottom"),
    };
  }, [items]);

  if (topItems.length === 0 && bottomItems.length === 0) return null;

  const showBoard = hasCloseBoard && boardExpanded && closeBoard;
  const periodLabel = showBoard
    ? period === "10D"
      ? "10D"
      : "1D close"
    : trendingColumnHeader(period);
  /** Weekends use 10D — avoid “today” when markets are closed. Pure string from existing `period`. */
  const sectionTitle =
    showBoard && period === "10D"
      ? "Biggest movers · last 10 trading days"
      : showBoard || period === "1D"
        ? "Top movers today"
        : "Biggest movers · last 10 trading days";
  const sectionAria =
    period === "10D"
      ? "Biggest movers over the last 10 trading days"
      : "Top movers today by 1 day percent change";

  return (
    <section className={styles.wrap} aria-label={sectionAria}>
      <div className={styles.header}>
        <div className={styles.headerStart}>
          <span className={styles.label}>{sectionTitle}</span>
          {hasCloseBoard ? (
            <button
              type="button"
              className={styles.pauseBtn}
              onClick={() => {
                setBoardExpanded((v) => {
                  const next = !v;
                  try {
                    window.localStorage.setItem(CLOSE_BOARD_DAY_KEY, etCalendarDay());
                    window.localStorage.setItem(
                      CLOSE_BOARD_STORAGE_KEY,
                      next ? "1" : "0",
                    );
                  } catch {
                    /* ignore */
                  }
                  return next;
                });
              }}
              aria-expanded={boardExpanded}
              aria-controls={boardExpanded ? "home-close-movers-board" : undefined}
              title={boardExpanded ? "Hide top & bottom 10" : "Show top & bottom 10"}
            >
              <span className={styles.pauseIcon} aria-hidden>
                {boardExpanded ? "▾" : "▸"}
              </span>
            </button>
          ) : null}
          {!reducedMotion ? (
            <button
              type="button"
              className={styles.pauseBtn}
              onClick={() => setUserPaused((paused) => !paused)}
              aria-pressed={userPaused}
              aria-label={userPaused ? "Resume auto-scroll" : "Pause auto-scroll"}
              title={userPaused ? "Resume auto-scroll" : "Pause auto-scroll"}
            >
              <span className={styles.pauseIcon} aria-hidden>
                {userPaused ? "▶" : "⏸"}
              </span>
            </button>
          ) : null}
        </div>
        <span className={styles.meta}>
          {periodLabel}
          {asOfLabel ? <> · Last updated: {asOfLabel}</> : null}
          {" · "}
          <Link href="/compare" className={styles.metaLink}>
            All theme returns →
          </Link>
        </span>
      </div>
      {showBoard && closeBoard ? <HomeCloseMoversBoard board={closeBoard} /> : null}
      <div className={styles.lanes}>
        {topItems.length > 0 ? (
          <MarqueeLane
            items={topItems}
            direction={1}
            loopDesktop={LOOP_SECONDS.top.desktop}
            loopMobile={LOOP_SECONDS.top.mobile}
            reducedMotion={reducedMotion}
            externallyPaused={externallyPaused}
            onHoverChange={setHoverPaused}
            ariaLabel="Gainers — scroll horizontally; drag or use trackpad to scrub"
          />
        ) : null}
        {bottomItems.length > 0 ? (
          <MarqueeLane
            items={bottomItems}
            direction={-1}
            loopDesktop={LOOP_SECONDS.bottom.desktop}
            loopMobile={LOOP_SECONDS.bottom.mobile}
            reducedMotion={reducedMotion}
            externallyPaused={externallyPaused}
            onHoverChange={setHoverPaused}
            ariaLabel="Losers — scroll horizontally; drag or use trackpad to scrub"
          />
        ) : null}
      </div>
    </section>
  );
}
