"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ConstituentLogo } from "@/components/ConstituentLogo";
import { useSupabaseAuth } from "@/components/SupabaseAuthProvider";
import { WatchlistStar } from "@/components/WatchlistStar";
import { useWatchlist } from "@/components/WatchlistProvider";
import type { HomeRadarCardV0, HomeRadarV0 } from "@/types/home_radar.v0";
import type { RadarNewsCardV0, RadarNewsDayV0, RadarNewsV0 } from "@/types/radar_news.v0";
import { collapseNewTabGroupFlippers } from "@/lib/collapseNewTabGroupFlippers";
import {
  normalizeRadarTickersPreview,
  type RadarTickerPreview,
} from "@/lib/normalizeRadarTickers";
import { subscribeSearchIndex } from "@/lib/searchIndexBrowser";
import { loadSearchIndexClient } from "@/lib/searchThemeHits";
import type { SearchIndexV0 } from "@/types/search_index.v0";
import {
  applyWatchlistRadarEnrich,
  type WatchlistRadarEnrichV0,
} from "@/lib/buildWatchlistRadarEnrich";
import { normalizeWatchlistKey } from "@/lib/watchlist/api";
import { HOME_RADAR_HOME_CARD_LIMIT } from "@/lib/watchlist/limitsCopy";
import { rotationThemeLabelSuffix, themeDisplayLabel } from "@/lib/rotationThemeLabel";
import { fetchRadarNewsBrowser } from "@/lib/fetchRadarNewsBrowser";
import { splitAfternoonMorning } from "@/lib/radarNewsLayout";
import { trendingReturnCardGradientStyle } from "@/lib/trendingPerfHeat";

import styles from "./HomeNarrativeRadar.module.css";

type TabKey = "new" | "accelerating" | "fading" | "news" | "watchlist";

const TAB_LABELS: Record<TabKey, string> = {
  news: "In the News",
  new: "New Themes",
  accelerating: "Accelerating",
  fading: "Fading",
  watchlist: "Watchlist",
};

/** Native hover titles for radar tabs (keep short). */
const TAB_TITLES: Partial<Record<TabKey, string>> = {
  accelerating:
    "Themes moving up on 1M with strong motion — price momentum plus estimate revisions and forward revenue growth/acceleration.",
  fading:
    "Themes moving down on 1M with strong motion — price weakness plus estimate revisions and forward revenue growth/acceleration.",
};

/** Max logos mounted per card (matches ETL bake). */
const PREVIEW_LOGOS_VISIBLE_MAX = 6;
/** Home grid: 2 rows × 3 columns. Full `/radar` page passes `previewLimit={0}`. */
export const HOME_RADAR_PREVIEW_LIMIT = 6;
/** Full radar page cap for Accelerating / Fading (matches bake). */
const ACCEL_FADING_ALL_LIMIT = 15;
/** Progressive reveal on full `/radar` grids (15 first paint; Show more adds batches). */
const RADAR_PAGE_INITIAL = 15;
const RADAR_PAGE_BATCH = 15;

function fmtPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(Number(v))) return "—";
  const n = Number(v);
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

/** Arrow intensity from CQ revenue-revision Δ (percentage points). */
function revRevisionArrows(pp: number): string {
  const mag = Math.abs(pp);
  // Keep triple arrows rare — only large CQ growth-revision moves.
  if (mag < 0.5) return "→";
  const count = mag < 2 ? 1 : mag < 5 ? 2 : 3;
  const arrow = pp > 0 ? "↑" : "↓";
  return arrow.repeat(count);
}

function fmtRevRevisions(v: number | null | undefined): {
  label: string;
  title: string;
  tone: "up" | "down" | "flat";
} | null {
  if (v == null || Number.isNaN(Number(v))) return null;
  const n = Number(v);
  const sign = n > 0 ? "+" : "";
  const arrows = revRevisionArrows(n);
  const tone: "up" | "down" | "flat" =
    Math.abs(n) < 0.5 ? "flat" : n > 0 ? "up" : "down";
  return {
    label: `Rev revisions ${arrows}`,
    title: `${REV_DELTA_TITLE} · ${sign}${n.toFixed(1)}pp`,
    tone,
  };
}

const REV_DELTA_TITLE =
  "CQ lock-quarter: change in estimated YoY revenue growth since first post-report print (theme-weighted)";

/** Calendar date from ISO ``created_at`` → ``Added 9/14/26`` (UTC date parts). */
function fmtAddedLabel(createdAt: string | null | undefined): string | null {
  const raw = String(createdAt || "").trim();
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (m) {
    return `Added ${Number(m[2])}/${Number(m[3])}/${m[1].slice(-2)}`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return `Added ${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(-2)}`;
}

/** Calendar date from ISO → ``9/21/26`` (UTC date parts). */
function fmtArticleDate(publishedAt: string | null | undefined): string | null {
  const raw = String(publishedAt || "").trim();
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (m) {
    return `${Number(m[2])}/${Number(m[3])}/${m[1].slice(-2)}`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(-2)}`;
}

function metricSecondaryLabel(card: HomeRadarCardV0): string | null {
  const added = fmtAddedLabel(card.created_at);
  if (added) return added;
  const label = String(card.signal_label || "").trim();
  if (!label) return null;
  // Accel/fading sometimes bake a duplicate ``1M +x%`` into signal_label.
  if (/^1M\s/i.test(label) || /^new this week$/i.test(label)) return null;
  return label;
}

function logoTitle(
  item: RadarTickerPreview,
  companyNames?: Record<string, string>,
): string {
  const name =
    item.companyName?.trim() || companyNames?.[item.ticker]?.trim() || "";
  return name ? `${item.ticker} · ${name}` : item.ticker;
}

function RadarLogoRow({
  items,
  moreHidden,
  companyNames,
  priority = false,
}: {
  items: RadarTickerPreview[];
  moreHidden: number;
  companyNames?: Record<string, string>;
  /** Eager logos only for the first on-screen card. */
  priority?: boolean;
}) {
  const shown = items.slice(0, PREVIEW_LOGOS_VISIBLE_MAX);
  const more = Math.max(0, items.length - shown.length) + Math.max(0, moreHidden);
  if (!shown.length) return null;

  return (
    <div
      className={styles.logoRow}
      aria-label={`Holdings: ${shown.map((x) => x.ticker).join(", ")}`}
    >
      {shown.map((item) => (
        <span
          key={item.ticker}
          className={styles.logoHit}
          title={logoTitle(item, companyNames)}
        >
          <ConstituentLogo ticker={item.ticker} logoUrl={item.logoUrl} priority={priority} />
          <span className={styles.logoTicker}>{item.ticker}</span>
        </span>
      ))}
      {more > 0 ? <span className={styles.logoMore}>+{more}</span> : null}
    </div>
  );
}

function cardsForTab(
  radar: HomeRadarV0 | null,
  tab: Exclude<TabKey, "watchlist" | "news">,
  previewLimit: number,
): HomeRadarCardV0[] {
  const block = radar?.tabs?.[tab];
  if (!block) return [];
  // Prefer `all` when present so home can show 6 before the next discovery publish
  // still only ships `home: 5`.
  let pool =
    Array.isArray(block.all) && block.all.length > 0
      ? block.all
      : Array.isArray(block.home)
        ? block.home
        : [];
  // New only: ≥3 same group → one flipper (also collapses live JSON until next bake).
  if (tab === "new") pool = collapseNewTabGroupFlippers(pool);
  if ((tab === "accelerating" || tab === "fading") && previewLimit <= 0) {
    pool = pool.slice(0, ACCEL_FADING_ALL_LIMIT);
  }
  if (previewLimit > 0) return pool.slice(0, previewLimit);
  return pool;
}

/** Home Watchlist cards: pinned slugs; radar bake + slim enrich (compare/thesis/added). */
function cardsForWatchlist(
  radar: HomeRadarV0 | null,
  orderedSlugs: readonly string[],
  namesBySlug: Record<string, string>,
  enrichBySlug: Record<string, WatchlistRadarEnrichV0> | undefined,
  addedAtBySlug: ReadonlyMap<string, string> | undefined,
  previewLimit: number,
): HomeRadarCardV0[] {
  if (orderedSlugs.length === 0) return [];
  const bySlug = new Map<string, HomeRadarCardV0>();
  if (radar) {
    for (const tab of ["accelerating", "fading", "new"] as const) {
      for (const card of cardsForTab(radar, tab, 0)) {
        const members =
          card.siblings && card.siblings.length >= 3 ? card.siblings : [card];
        for (const member of members) {
          const slug = normalizeWatchlistKey("theme", member.slug || "");
          if (!slug || bySlug.has(slug)) continue;
          bySlug.set(slug, { ...member, siblings: undefined });
        }
      }
    }
  }
  const ordered: HomeRadarCardV0[] = [];
  for (const key of orderedSlugs) {
    const enrich = enrichBySlug?.[key];
    const addedAt = addedAtBySlug?.get(key);
    const existing = bySlug.get(key);
    if (existing) {
      ordered.push(applyWatchlistRadarEnrich(existing, enrich, addedAt));
      continue;
    }
    ordered.push(
      applyWatchlistRadarEnrich(
        {
          slug: key,
          name: namesBySlug[key] || enrich?.name || key,
          group_name: enrich?.group_name ?? null,
        },
        enrich,
        addedAt,
      ),
    );
  }
  if (previewLimit > 0) return ordered.slice(0, previewLimit);
  return ordered;
}

function newsDayOptions(news: RadarNewsV0 | null): { as_of: string; label: string }[] {
  if (!news?.today?.as_of && !news?.as_of) return [];
  const days: { as_of: string; label: string }[] = [];
  const seen = new Set<string>();
  const push = (asOf: string | null | undefined) => {
    const key = String(asOf || "").trim().slice(0, 10);
    if (!key || seen.has(key)) return;
    seen.add(key);
    days.push({ as_of: key, label: fmtNewsDayLabel(key) });
  };
  push(news?.today?.as_of || news?.as_of);
  for (const row of news?.history || []) {
    push(row?.as_of);
  }
  return days;
}

function fmtNewsDayLabel(asOf: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(asOf);
  if (!m) return asOf;
  return `${Number(m[2])}/${Number(m[3])}/${m[1].slice(-2)}`;
}

function newsDayForAsOf(news: RadarNewsV0 | null, asOf: string | null): RadarNewsDayV0 | null {
  if (!news) return null;
  const key = String(asOf || "").trim().slice(0, 10);
  const todayKey = String(news.today?.as_of || news.as_of || "").slice(0, 10);
  if (!key || key === todayKey) return news.today || null;
  for (const row of news.history || []) {
    if (String(row?.as_of || "").slice(0, 10) === key) return row;
  }
  return news.today || null;
}

function newsCardsForTab(
  news: RadarNewsV0 | null,
  previewLimit: number,
  asOf?: string | null,
): RadarNewsCardV0[] {
  const day = newsDayForAsOf(news, asOf ?? null);
  if (!day) return [];
  const rawPool =
    previewLimit <= 0 && Array.isArray(day.all) && day.all.length > 0
      ? day.all
      : Array.isArray(day.home)
        ? day.home
        : Array.isArray(day.all)
          ? day.all
          : [];
  // Preserve publish/bake order (afternoon-first when editorial). Do not re-sort
  // by lead date — that buried deep cuts and fought the Afternoon break.
  if (previewLimit > 0) return rawPool.slice(0, previewLimit);
  return rawPool;
}

function RadarCardStar({ slug, name }: { slug?: string | null; name: string }) {
  const key = String(slug || "").trim();
  if (!key) return null;
  return (
    <span className={styles.cardStar}>
      <WatchlistStar
        compact
        itemType="theme"
        itemKey={key}
        label={name}
        signInNext={`/themes/${key}`}
      />
    </span>
  );
}

function RadarCardBody({
  card,
  companyNames,
  omitTitle = false,
  priorityLogos = false,
}: {
  card: HomeRadarCardV0;
  companyNames?: Record<string, string>;
  omitTitle?: boolean;
  priorityLogos?: boolean;
}) {
  const previewItems = normalizeRadarTickersPreview(
    card.tickers_preview,
    // Keep full bake list so RadarLogoRow can compute +N from array overflow;
    // display still caps at PREVIEW_LOGOS_VISIBLE_MAX.
    64,
  );
  const moreHidden = Number.isFinite(card.tickers_preview_more)
    ? Math.max(0, Number(card.tickers_preview_more))
    : 0;
  const title =
    rotationThemeLabelSuffix(card.name, card.group_name) || themeDisplayLabel(card.name);
  const secondary = metricSecondaryLabel(card);
  const rev = fmtRevRevisions(card.rev_delta_pp);
  return (
    <>
      {!omitTitle ? <div className={styles.cardTitle}>{title}</div> : null}
      {card.thesis ? <p className={styles.whyNow}>{card.thesis}</p> : null}
      <div className={styles.metrics}>
        <span>1M {fmtPct(card.return_1m)}</span>
        {rev ? (
          <span
            className={
              rev.tone === "up"
                ? styles.metricUp
                : rev.tone === "down"
                  ? styles.metricDown
                  : styles.metricFlat
            }
            title={rev.title}
            aria-label={rev.title}
          >
            {rev.label}
          </span>
        ) : null}
        {secondary ? <span>{secondary}</span> : null}
      </div>
      {previewItems.length > 0 ? (
        <RadarLogoRow
          items={previewItems}
          moreHidden={moreHidden}
          companyNames={companyNames}
          priority={priorityLogos}
        />
      ) : null}
    </>
  );
}

function RadarCardStatic({
  card,
  companyNames,
  priorityLogos = false,
}: {
  card: HomeRadarCardV0;
  companyNames?: Record<string, string>;
  priorityLogos?: boolean;
}) {
  const group = String(card.group_name || "").trim();
  const href = card.slug ? `/themes/${card.slug}` : "/themes";
  const title =
    rotationThemeLabelSuffix(card.name, card.group_name) || themeDisplayLabel(card.name);
  const heat =
    card.return_1m != null && Number.isFinite(Number(card.return_1m))
      ? trendingReturnCardGradientStyle(Number(card.return_1m))
      : undefined;
  const meta = group ? (
    <div className={styles.cardMeta}>
      <span className={styles.cardGroup}>{group}</span>
    </div>
  ) : null;

  return (
    <div className={styles.card} style={heat}>
      <div className={styles.cardTitleRow}>
        <Link href={href} className={styles.cardTitleLink}>
          <div className={styles.cardTitle}>{title}</div>
        </Link>
        <RadarCardStar slug={card.slug} name={title} />
      </div>
      {meta}
      <Link href={href} className={styles.cardBodyLink}>
        <RadarCardBody
          card={card}
          companyNames={companyNames}
          omitTitle
          priorityLogos={priorityLogos}
        />
      </Link>
    </div>
  );
}

function RadarCardFlipper({
  card,
  companyNames,
  priorityLogos = false,
}: {
  card: HomeRadarCardV0;
  companyNames?: Record<string, string>;
  priorityLogos?: boolean;
}) {
  const siblings = card.siblings!;
  const [idx, setIdx] = useState(0);
  const safeIdx = ((idx % siblings.length) + siblings.length) % siblings.length;
  const current = siblings[safeIdx] ?? card;
  const group = String(card.group_name || current.group_name || "").trim();
  const href = current.slug ? `/themes/${current.slug}` : "/themes";
  const title =
    rotationThemeLabelSuffix(current.name, current.group_name) ||
    themeDisplayLabel(current.name);
  const heat =
    current.return_1m != null && Number.isFinite(Number(current.return_1m))
      ? trendingReturnCardGradientStyle(Number(current.return_1m))
      : undefined;

  const meta = group ? (
    <div className={styles.cardMeta}>
      <span className={styles.cardGroup}>{group}</span>
    </div>
  ) : null;

  return (
    <div className={styles.card} style={heat}>
      <div className={styles.cardTitleRow}>
        <Link href={href} className={styles.cardTitleLink}>
          <div className={styles.cardTitle}>{title}</div>
        </Link>
        <div className={styles.flipperNav} role="group" aria-label="Themes in this group">
          <button
            type="button"
            className={styles.flipperBtn}
            aria-label="Previous theme in group"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIdx((i) => i - 1);
            }}
          >
            ‹
          </button>
          <span className={styles.flipperCount} aria-live="polite">
            {safeIdx + 1}/{siblings.length}
          </span>
          <button
            type="button"
            className={styles.flipperBtn}
            aria-label="Next theme in group"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIdx((i) => i + 1);
            }}
          >
            ›
          </button>
        </div>
        <RadarCardStar slug={current.slug} name={title} />
      </div>
      {meta}
      <Link href={href} className={styles.cardBodyLink}>
        <RadarCardBody
          card={current}
          companyNames={companyNames}
          omitTitle
          priorityLogos={priorityLogos}
        />
      </Link>
    </div>
  );
}

/** Flipper island only when ≥3 siblings; otherwise a static card (no useState). */
function RadarCard({
  card,
  companyNames,
  priorityLogos = false,
}: {
  card: HomeRadarCardV0;
  companyNames?: Record<string, string>;
  priorityLogos?: boolean;
}) {
  if (Array.isArray(card.siblings) && card.siblings.length >= 3) {
    return (
      <RadarCardFlipper card={card} companyNames={companyNames} priorityLogos={priorityLogos} />
    );
  }
  return <RadarCardStatic card={card} companyNames={companyNames} priorityLogos={priorityLogos} />;
}

function RadarProgressiveGrid({
  children,
  enabled,
}: {
  children: ReactNode[];
  enabled: boolean;
}) {
  const items = children.filter(Boolean) as ReactNode[];
  const [visible, setVisible] = useState(() =>
    enabled ? Math.min(items.length, RADAR_PAGE_INITIAL) : items.length,
  );
  const hasMore = enabled && visible < items.length;
  const remaining = Math.max(0, items.length - visible);
  const nextBatch = Math.min(RADAR_PAGE_BATCH, remaining);

  useEffect(() => {
    setVisible(enabled ? Math.min(items.length, RADAR_PAGE_INITIAL) : items.length);
  }, [enabled, items.length]);

  return (
    <>
      <div className={styles.grid}>{items.slice(0, visible)}</div>
      {hasMore ? (
        <div className={styles.showMoreWrap}>
          <button
            type="button"
            className={styles.showMore}
            onClick={() => setVisible((n) => Math.min(items.length, n + RADAR_PAGE_BATCH))}
          >
            Show more ({nextBatch})
          </button>
        </div>
      ) : null}
    </>
  );
}

/** Full `/radar` news: afternoon block → break (only if both) → morning. Home: flat grid. */
function NewsRadarDayGrid({
  cards,
  asOf,
  companyNames,
  progressive,
}: {
  cards: RadarNewsCardV0[];
  asOf: string;
  companyNames?: Record<string, string>;
  progressive: boolean;
}) {
  const asOfKey = String(asOf || "").slice(0, 10);
  const { afternoon, morning } = progressive
    ? splitAfternoonMorning(cards, asOfKey)
    : { afternoon: [] as RadarNewsCardV0[], morning: cards };
  const showBreak = progressive && afternoon.length > 0 && morning.length > 0;
  const flat = showBreak ? [...afternoon, ...morning] : cards;
  const [visible, setVisible] = useState(() =>
    progressive ? Math.min(flat.length, RADAR_PAGE_INITIAL) : flat.length,
  );

  useEffect(() => {
    setVisible(progressive ? Math.min(flat.length, RADAR_PAGE_INITIAL) : flat.length);
  }, [progressive, flat.length, asOfKey]);

  const shown = flat.slice(0, visible);
  const shownAfternoon = showBreak ? shown.slice(0, Math.min(visible, afternoon.length)) : [];
  const shownMorning = showBreak ? shown.slice(afternoon.length) : shown;
  const showBreakNow = showBreak && shownAfternoon.length === afternoon.length;
  const hasMore = progressive && visible < flat.length;
  const nextBatch = Math.min(RADAR_PAGE_BATCH, flat.length - visible);

  const renderCard = (c: RadarNewsCardV0, priorityLogos = false) => (
    <NewsRadarCard
      key={`${asOfKey}-${c.slug}-${c.name}-${c.headlines?.[0]?.url || ""}`}
      card={c}
      companyNames={companyNames}
      priorityLogos={priorityLogos}
    />
  );

  return (
    <div className={styles.newsDaySections}>
      {showBreak ? (
        <>
          <div className={styles.grid}>
            {shownAfternoon.map((c, i) => renderCard(c, i === 0))}
          </div>
          {showBreakNow ? (
            <div className={styles.afternoonBreak} role="separator">
              <span className={styles.afternoonBreakLabel}>Afternoon</span>
            </div>
          ) : null}
          {showBreakNow && shownMorning.length > 0 ? (
            <div className={styles.grid}>{shownMorning.map((c) => renderCard(c))}</div>
          ) : null}
        </>
      ) : (
        <div className={styles.grid}>{shown.map((c, i) => renderCard(c, i === 0))}</div>
      )}
      {hasMore ? (
        <div className={styles.showMoreWrap}>
          <button
            type="button"
            className={styles.showMore}
            onClick={() => setVisible((n) => Math.min(flat.length, n + RADAR_PAGE_BATCH))}
          >
            Show more ({nextBatch})
          </button>
        </div>
      ) : null}
    </div>
  );
}

function NewsRadarCard({
  card,
  companyNames,
  priorityLogos = false,
}: {
  card: RadarNewsCardV0;
  companyNames?: Record<string, string>;
  priorityLogos?: boolean;
}) {
  const href = card.slug ? `/themes/${card.slug}` : "/themes";
  const headlines = Array.isArray(card.headlines) ? card.headlines : [];
  const [slide, setSlide] = useState(0);
  const slideCount = Math.max(1, headlines.length);
  const idx = Math.min(slide, slideCount - 1);
  const headline = headlines[idx] ?? headlines[0];
  const previewItems = normalizeRadarTickersPreview(
    card.tickers_preview,
    // Keep full bake list so RadarLogoRow can compute +N from array overflow;
    // display still caps at PREVIEW_LOGOS_VISIBLE_MAX.
    64,
  );
  const moreHidden = Number.isFinite(card.tickers_preview_more)
    ? Math.max(0, Number(card.tickers_preview_more))
    : 0;
  const heat =
    card.return_1m != null && Number.isFinite(Number(card.return_1m))
      ? trendingReturnCardGradientStyle(Number(card.return_1m))
      : undefined;
  const title =
    rotationThemeLabelSuffix(card.name, card.group_name) || themeDisplayLabel(card.name);
  const group = String(card.group_name || "").trim();
  const articleDate = fmtArticleDate(headline?.published_at);
  const sourceName = String(headline?.source_name || "").trim();
  const articleTitle = String(headline?.title || "").trim();
  const snippet = String(headline?.snippet || "").trim();
  // Title takes two lines; snippet keeps the rest of the same text block.
  const showTitle = Boolean(articleTitle && snippet && articleTitle !== snippet);
  const blurb = snippet || articleTitle;

  useEffect(() => {
    setSlide(0);
  }, [card.slug, headlines.length]);

  const storyCopy = showTitle ? (
    <>
      <span className={styles.articleTitle}>{articleTitle}</span>
      <span className={styles.storyBlurb}>{blurb}</span>
    </>
  ) : (
    blurb
  );
  const storyBody = (
    <div className={styles.headlineBody}>
      {blurb && headline?.url ? (
        <a
          href={headline.url}
          target="_blank"
          rel="noopener noreferrer"
          className={showTitle ? styles.storyLink : styles.whyNow}
        >
          {storyCopy}
        </a>
      ) : blurb ? (
        showTitle ? (
          <div className={styles.storyLink}>
            {storyCopy}
          </div>
        ) : (
          <p className={styles.whyNow}>{blurb}</p>
        )
      ) : null}
      <div className={styles.metrics}>
        <span>1M {fmtPct(card.return_1m)}</span>
        {sourceName ? (
          <span className={styles.metricSource} title={sourceName}>
            {sourceName}
          </span>
        ) : null}
        {articleDate ? <span>{articleDate}</span> : null}
      </div>
    </div>
  );

  return (
    <div className={`${styles.card} ${styles.cardNews}`} style={heat}>
      <div className={styles.cardTitleRow}>
        <Link href={href} className={styles.cardTitleLink}>
          <div className={styles.cardTitle}>{title}</div>
        </Link>
        <RadarCardStar slug={card.slug} name={title} />
      </div>
      {group ? (
        <div className={styles.cardMeta}>
          <span className={styles.cardGroup}>{group}</span>
        </div>
      ) : null}
      {slideCount > 1 ? (
        <div
          className={styles.headlineBracket}
          role="group"
          aria-label="More stories for this theme"
        >
          <button
            type="button"
            className={styles.headlinePagerBtn}
            aria-label="Previous story"
            disabled={idx <= 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
          >
            ‹
          </button>
          {storyBody}
          <button
            type="button"
            className={styles.headlinePagerBtn}
            aria-label="Next story"
            disabled={idx >= slideCount - 1}
            onClick={() => setSlide((s) => Math.min(slideCount - 1, s + 1))}
          >
            ›
          </button>
        </div>
      ) : (
        storyBody
      )}
      {previewItems.length > 0 ? (
        <RadarLogoRow
          items={previewItems}
          moreHidden={moreHidden}
          companyNames={companyNames}
          priority={priorityLogos}
        />
      ) : null}
      {card.editorial ? null : <span className={styles.newsApiCredit}>via NewsAPI.ai</span>}
    </div>
  );
}

type Props = {
  radar: HomeRadarV0 | null;
  /** Baked In the News cards (`radar_news.json`). */
  news?: RadarNewsV0 | null;
  /** ticker → company name for hover tooltips (from search index; optional). */
  companyNames?: Record<string, string>;
  /**
   * Slim 1M / thesis / logos for watchlist cards — built server-side from compare +
   * radar/motions thesis (no extra client fetches).
   */
  watchlistEnrichBySlug?: Record<string, WatchlistRadarEnrichV0>;
  /**
   * Max cards on New/Accelerating/Fading/News/Watchlist. Home uses 6 (2×3). Pass 0 on `/radar` for the full list.
   */
  previewLimit?: number;
  /** Initial tab (e.g. from `/radar?tab=news`). */
  initialTab?: TabKey;
  /** Initial In the News day (`YYYY-MM-DD`) from `/radar?as_of=…`. */
  initialNewsAsOf?: string;
  /**
   * When false, keep SSR `news` and skip the mount CDN refetch.
   * Default true so weekday bakes and editorial publishes show without a site rebuild.
   */
  refreshNewsOnMount?: boolean;
};

export function HomeNarrativeRadar({
  radar,
  news = null,
  companyNames,
  watchlistEnrichBySlug,
  previewLimit = HOME_RADAR_PREVIEW_LIMIT,
  initialTab = "news",
  initialNewsAsOf,
  refreshNewsOnMount = true,
}: Props) {
  const { configured: authConfigured, showAuthedUi } = useSupabaseAuth();
  const watchlist = useWatchlist();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [themeNamesBySlug, setThemeNamesBySlug] = useState<Record<string, string>>({});

  useEffect(() => {
    if (tab !== "watchlist") return;
    let cancelled = false;
    const apply = (index: SearchIndexV0) => {
      if (cancelled) return;
      const map: Record<string, string> = {};
      for (const t of index.themes || []) {
        const slug = normalizeWatchlistKey("theme", t.slug || "");
        if (slug) map[slug] = t.name || slug;
      }
      setThemeNamesBySlug(map);
    };
    const unsub = subscribeSearchIndex(apply);
    void loadSearchIndexClient()
      .then((index) => {
        if (index) apply(index);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      unsub();
    };
  }, [tab]);

  const derivedWatchlistCards = useMemo(() => {
    const pins = watchlist?.homeRadarSlugs ?? [];
    return cardsForWatchlist(
      radar,
      pins,
      themeNamesBySlug,
      watchlistEnrichBySlug,
      watchlist?.themeAddedAt,
      // Home preview always caps at 6 home cards; /radar shows all pins (≤6).
      previewLimit > 0 ? HOME_RADAR_HOME_CARD_LIMIT : 0,
    );
  }, [
    radar,
    watchlist?.homeRadarSlugs,
    watchlist?.themeAddedAt,
    themeNamesBySlug,
    watchlistEnrichBySlug,
    previewLimit,
  ]);

  // SSR snapshot for first paint; client refreshes from public CDN (8× weekday bake).
  // Never gate the tab on the live fetch alone — if CDN hangs, keep showing `news`.
  const [newsLocal, setNewsLocal] = useState<RadarNewsV0 | null>(null);
  const [newsFetchDone, setNewsFetchDone] = useState(() => Boolean(news?.today));
  const newsEffective = newsLocal ?? news;
  const newsDays = newsDayOptions(newsEffective);
  const defaultNewsAsOf = newsDays[0]?.as_of || "";
  const [newsAsOf, setNewsAsOf] = useState(() => {
    const want = String(initialNewsAsOf || "").slice(0, 10);
    if (want && newsDays.some((d) => d.as_of === want)) return want;
    return defaultNewsAsOf;
  });
  // Explicit day (URL ?as_of= or dropdown) sticks; otherwise follow the newest day when the
  // live CDN payload replaces the build-time snapshot (e.g. an editorial publish).
  const userPickedNewsDay = useRef(Boolean(String(initialNewsAsOf || "").trim()));

  // Static `/radar` export cannot read searchParams on the server — apply ?tab=&as_of= here.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/radar") return;
    const sp = new URLSearchParams(window.location.search);
    const rawTab = String(sp.get("tab") || "").toLowerCase();
    if (
      rawTab === "new" ||
      rawTab === "accelerating" ||
      rawTab === "fading" ||
      rawTab === "news" ||
      rawTab === "watchlist"
    ) {
      setTab(rawTab);
    }
    const asOf = String(sp.get("as_of") || "").trim().slice(0, 10);
    if (asOf) {
      userPickedNewsDay.current = true;
      setNewsAsOf(asOf);
    }
  }, []);

  useEffect(() => {
    if (!refreshNewsOnMount) {
      setNewsFetchDone(true);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchRadarNewsBrowser();
        if (cancelled || !data?.today) return;
        setNewsLocal(data);
      } finally {
        if (!cancelled) setNewsFetchDone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshNewsOnMount]);

  // Keep selection valid when news bundle loads / refreshes.
  useEffect(() => {
    const days = newsDayOptions(newsEffective);
    if (days.length === 0) return;
    if (!userPickedNewsDay.current) {
      if (days[0].as_of !== newsAsOf) setNewsAsOf(days[0].as_of);
      return;
    }
    if (!days.some((d) => d.as_of === newsAsOf)) {
      const want = String(initialNewsAsOf || "").slice(0, 10);
      setNewsAsOf(days.some((d) => d.as_of === want) ? want : days[0].as_of);
    }
  }, [newsEffective, newsAsOf, initialNewsAsOf]);

  const radarCards: HomeRadarCardV0[] =
    tab === "watchlist"
      ? derivedWatchlistCards
      : tab === "news"
        ? []
        : cardsForTab(radar, tab, previewLimit);
  const newsList = tab === "news" ? newsCardsForTab(newsEffective, previewLimit, newsAsOf) : [];

  const onNewsDayChange = (next: string) => {
    userPickedNewsDay.current = true;
    setNewsAsOf(next);
    if (typeof window === "undefined") return;
    if (window.location.pathname !== "/radar") return;
    const u = new URL(window.location.href);
    u.searchParams.set("tab", "news");
    u.searchParams.set("as_of", next);
    window.history.replaceState({}, "", u.toString());
  };

  const viewAllHref =
    tab === "news" && newsAsOf
      ? `/radar?tab=news&as_of=${encodeURIComponent(newsAsOf)}`
      : `/radar?tab=${tab}`;

  return (
    <section
      className={`${styles.section}${previewLimit <= 0 ? ` ${styles.sectionFlush}` : ""}`}
      aria-labelledby="narrative-radar-heading"
    >
      {previewLimit <= 0 ? (
        <h2 id="narrative-radar-heading" className={styles.srOnly}>
          Narrative Radar
        </h2>
      ) : (
        <div className={styles.head}>
          <h2 id="narrative-radar-heading" className={styles.title}>
            Narrative Radar
          </h2>
          <Link href={viewAllHref} className={styles.viewAll}>
            View all →
          </Link>
        </div>
      )}
      <div className={styles.tabs} role="tablist" aria-label="Radar tabs">
        {(Object.keys(TAB_LABELS) as TabKey[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            title={TAB_TITLES[key]}
            className={tab === key ? styles.tabActive : styles.tab}
            onClick={() => setTab(key)}
          >
            {TAB_LABELS[key]}
          </button>
        ))}
      </div>
      {tab === "news" && previewLimit <= 0 && newsDays.length > 0 ? (
        <div className={styles.newsDayBar}>
          <label className={styles.newsDayLabel} htmlFor="radar-news-day">
            News day
          </label>
          {newsDays.length === 1 ? (
            <span className={styles.newsDayStatic}>{newsDays[0].label}</span>
          ) : (
            <select
              id="radar-news-day"
              className={styles.newsDaySelect}
              value={newsAsOf || newsDays[0].as_of}
              onChange={(e) => onNewsDayChange(e.target.value)}
            >
              {newsDays.map((d) => (
                <option key={d.as_of} value={d.as_of}>
                  {d.label}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : null}
      {tab === "watchlist" ? (
        <div className={styles.watchlistPane}>
          {radarCards.length > 0 ? (
            <RadarProgressiveGrid enabled={previewLimit <= 0}>
              {radarCards.map((c, i) => (
                <RadarCard
                  key={`${c.slug}-${c.name}`}
                  card={c}
                  companyNames={companyNames}
                  priorityLogos={i === 0}
                />
              ))}
            </RadarProgressiveGrid>
          ) : previewLimit > 0 ? (
            authConfigured && !showAuthedUi ? (
              <div className={styles.watchlistCta} aria-label="Sign in to save watchlist themes">
                <p className={styles.watchlistCtaTitle}>Sign in to save themes</p>
                <p className={styles.watchlistCtaCopy}>
                  Watchlist is available with a free account.
                </p>
                <Link href="/sign-in?next=%2Faccount" className={styles.watchlistCtaBtn}>
                  Sign in free
                </Link>
              </div>
            ) : (
              <div className={styles.empty}>
                {watchlist?.ready && watchlist.themeCount > 0
                  ? "No home cards selected yet — "
                  : "No watchlist themes yet — "}
                <Link href="/account#watchlist" className={styles.signInLink}>
                  manage on your account
                </Link>
              </div>
            )
          ) : null}
          {previewLimit <= 0 ? (
            authConfigured && !showAuthedUi ? (
              <div className={styles.watchlistCta} aria-label="Sign in to save watchlist themes">
                <p className={styles.watchlistCtaTitle}>Sign in to save themes</p>
                <p className={styles.watchlistCtaCopy}>
                  Watchlist is available with a free account.
                </p>
                <Link href="/sign-in?next=%2Faccount" className={styles.watchlistCtaBtn}>
                  Sign in free
                </Link>
              </div>
            ) : (
              <div className={styles.empty}>
                {radarCards.length === 0 ? "No watchlist themes yet. " : null}
                Add or remove themes and choose home cards on{" "}
                <Link href="/account#watchlist" className={styles.signInLink}>
                  your account
                </Link>
                .
              </div>
            )
          ) : null}
        </div>
      ) : tab === "news" && !newsEffective && !newsFetchDone ? (
        <div className={styles.empty}>Loading news…</div>
      ) : tab === "news" && newsList.length === 0 ? (
        <div className={styles.empty}>No themes in the news yet — check back after the next publish.</div>
      ) : tab === "news" ? (
        <NewsRadarDayGrid
          cards={newsList}
          asOf={newsAsOf}
          companyNames={companyNames}
          progressive={previewLimit <= 0}
        />
      ) : radarCards.length === 0 ? (
        <div className={styles.empty}>No themes in this tab yet — check back after the next publish.</div>
      ) : (
        <RadarProgressiveGrid enabled={previewLimit <= 0}>
          {radarCards.map((c, i) => (
            <RadarCard
              key={
                c.siblings && c.siblings.length >= 3
                  ? `flip:${String(c.group_name || c.slug)}`
                  : `${c.slug}-${c.name}`
              }
              card={c}
              companyNames={companyNames}
              priorityLogos={i === 0}
            />
          ))}
        </RadarProgressiveGrid>
      )}
    </section>
  );
}
