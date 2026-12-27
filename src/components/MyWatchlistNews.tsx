"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  watchlistFilterThemeKey,
  watchlistFilterTickerKey,
} from "@/components/MyWatchlistFilter";
import { TableFooterBrandMark } from "@/components/TableFooterBrandMark";
import newsStyles from "@/components/ThemeNewsPanel.module.css";
import styles from "@/components/MyWatchlistNews.module.css";
import { useWatchlist } from "@/components/WatchlistProvider";
import { themeDisplayLabel } from "@/lib/rotationThemeLabel";
import { fetchAllNewsIndex, fetchAllNewsWeek } from "@/lib/watchlistNews";
import { matchWatchlistNews } from "@/lib/watchlistNewsMatch";
import type { NewsAllIndexV0, NewsAllWeekItemV0 } from "@/types/news.all.v0";

const PAGE = 10;

function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

type Props = {
  /** Unchecked `theme:<slug>` / `ticker:<SYM>` keys from the page filter. */
  excluded: ReadonlySet<string>;
};

/** News tagged with any saved theme or ticker (MosaicBot all-news feed, last 90 days). */
export function MyWatchlistNews({ excluded }: Props) {
  const watchlist = useWatchlist();
  const [index, setIndex] = useState<NewsAllIndexV0 | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [weeks, setWeeks] = useState<Record<string, Record<string, NewsAllWeekItemV0>>>({});
  const [shown, setShown] = useState(PAGE);
  const [shownFor, setShownFor] = useState(excluded);
  const requestedWeeks = useRef(new Set<string>());

  if (shownFor !== excluded) {
    setShownFor(excluded);
    setShown(PAGE);
  }

  const themeOrder = watchlist?.themeOrder;
  const themeSlugs = useMemo(() => themeOrder ?? [], [themeOrder]);
  const tickerKeys = watchlist?.tickerKeys;
  const tickers = useMemo(() => (tickerKeys ? Array.from(tickerKeys) : []), [tickerKeys]);
  const hasItems = themeSlugs.length > 0 || tickers.length > 0;
  const ready = Boolean(watchlist?.ready);

  /** The all-news index is ~2 MB of JSON; only fetch once the section nears the viewport. */
  const sectionRef = useRef<HTMLElement>(null);
  const [nearViewport, setNearViewport] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (nearViewport || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNearViewport(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [nearViewport, ready, hasItems]);

  useEffect(() => {
    if (!hasItems || index || !nearViewport) return;
    const ac = new AbortController();
    void fetchAllNewsIndex(ac.signal).then((idx) => {
      if (ac.signal.aborted) return;
      setIndex(idx);
      setStatus(idx ? "ready" : "error");
    });
    return () => ac.abort();
  }, [hasItems, index, nearViewport]);

  const matches = useMemo(
    () =>
      index
        ? matchWatchlistNews(
            index.items,
            themeSlugs.filter((s) => !excluded.has(watchlistFilterThemeKey(s))),
            tickers.filter((t) => !excluded.has(watchlistFilterTickerKey(t))),
          )
        : [],
    [index, themeSlugs, tickers, excluded],
  );
  const visible = matches.slice(0, shown);

  const neededWeeks = useMemo(
    () => Array.from(new Set(visible.map((m) => m.item.w))).filter((w) => !weeks[w]),
    [visible, weeks],
  );

  useEffect(() => {
    const missing = neededWeeks.filter((w) => !requestedWeeks.current.has(w));
    if (!missing.length) return;
    for (const w of missing) requestedWeeks.current.add(w);
    void Promise.all(missing.map((w) => fetchAllNewsWeek(w))).then((payloads) => {
      setWeeks((prev) => {
        const next = { ...prev };
        payloads.forEach((p, i) => {
          next[missing[i]] = p?.items ?? {};
        });
        return next;
      });
    });
  }, [neededWeeks]);

  if (!ready || !hasItems) return null;

  const themeName = (slug: string) =>
    themeDisplayLabel(index?.themes[slug]?.n || slug);
  const nothingSelected =
    themeSlugs.every((s) => excluded.has(watchlistFilterThemeKey(s))) &&
    tickers.every((t) => excluded.has(watchlistFilterTickerKey(t)));

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      aria-labelledby="my-watchlist-news-heading"
    >
      <div className={styles.head}>
        <h2 id="my-watchlist-news-heading" className={newsStyles.heading}>
          Watchlist news
        </h2>
      </div>

      {nothingSelected ? (
        <span className={styles.note}>
          Nothing selected — check a theme or ticker in the filter above.
        </span>
      ) : status === "loading" ? (
        <span className={styles.note}>Loading news…</span>
      ) : status === "error" ? (
        <span className={styles.note}>News is not available right now.</span>
      ) : matches.length === 0 ? (
        <span className={styles.note}>No stories in the last 90 days for this selection.</span>
      ) : (
        <div className={newsStyles.tableWrap}>
          <table className={newsStyles.table}>
            <thead>
              <tr>
                <th scope="col" className={newsStyles.colDate}>
                  Date
                </th>
                <th scope="col" className={newsStyles.colStory}>
                  Story
                </th>
                <th scope="col" className={styles.colMatch}>
                  On your watchlist
                </th>
                <th scope="col" className={`${newsStyles.colSource} ${styles.hideNarrow}`}>
                  Source
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ item, themes, tickers: matchedTickers }) => {
                const detail = weeks[item.w]?.[item.i];
                const matchLabel = [...matchedTickers, ...themes.map(themeName)].join(" · ");
                return (
                  <tr key={item.i}>
                    <td className={newsStyles.colDate}>{dayLabel(item.d)}</td>
                    <td className={newsStyles.colStory}>
                      <div className={newsStyles.storyCell}>
                        {detail ? (
                          <a
                            className={newsStyles.title}
                            href={detail.u}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={detail.n || detail.t}
                          >
                            {detail.t}
                          </a>
                        ) : (
                          <span className={styles.pending}>
                            {weeks[item.w] ? "Story unavailable" : "Loading…"}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className={styles.colMatch} title={matchLabel}>
                      {matchedTickers.map((t) => (
                        <Link
                          key={t}
                          href={`/stocks/${encodeURIComponent(t)}`}
                          className={styles.matchTicker}
                        >
                          {t}
                        </Link>
                      ))}
                      {themes.map((slug) => (
                        <Link key={slug} href={`/themes/${slug}`} className={styles.matchTheme}>
                          {themeName(slug)}
                        </Link>
                      ))}
                    </td>
                    <td
                      className={`${newsStyles.colSource} ${styles.hideNarrow}`}
                      title={detail?.s ?? undefined}
                    >
                      {detail?.s || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className={newsStyles.footer}>
            <span className={newsStyles.footnote}>
              {matches.length} {matches.length === 1 ? "story" : "stories"} · last{" "}
              {index?.window_days ?? 90} days
            </span>
            <div className={newsStyles.footerCenter}>
              {shown < matches.length ? (
                <button
                  type="button"
                  className={newsStyles.more}
                  onClick={() => setShown((n) => n + PAGE)}
                >
                  Show more ({matches.length - shown})
                </button>
              ) : shown > PAGE ? (
                <button type="button" className={newsStyles.more} onClick={() => setShown(PAGE)}>
                  Collapse
                </button>
              ) : null}
            </div>
            <TableFooterBrandMark className={newsStyles.watermark} />
          </div>
        </div>
      )}
    </section>
  );
}
