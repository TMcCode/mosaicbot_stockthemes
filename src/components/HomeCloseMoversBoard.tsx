"use client";

import Link from "next/link";
import { useState } from "react";

import type { CloseMoversBoardPayload, CloseMoversBoardRow } from "@/lib/buildCloseMoversBoard";
import { themeDisplayLabel } from "@/lib/rotationThemeLabel";
import { trendingReturnHeatStyle } from "@/lib/trendingPerfHeat";

import styles from "./HomeCloseMoversBoard.module.css";

function fmtPct(v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(2)}%`;
}

function ThemeRow({ row }: { row: CloseMoversBoardRow }) {
  const [blurbOpen, setBlurbOpen] = useState(false);
  const hasBlurb = Boolean(row.blurb?.trim());
  const label = themeDisplayLabel(row.name);
  const heat =
    row.returnPct != null && Number.isFinite(row.returnPct)
      ? trendingReturnHeatStyle(row.returnPct)
      : undefined;

  return (
    <li className={styles.row}>
      <div className={styles.themeRow}>
        <Link
          href={`/themes/${encodeURIComponent(row.slug)}`}
          className={styles.themeLink}
          style={
            heat
              ? { backgroundColor: heat.backgroundColor, color: heat.color }
              : undefined
          }
        >
          <span className={styles.rank}>
            {row.tier === "top" ? `#${row.rank}` : `▼${row.rank}`}
          </span>
          <span className={styles.name}>{label}</span>
          <span className={styles.pct}>{fmtPct(row.returnPct)}</span>
        </Link>
        {hasBlurb ? (
          <button
            type="button"
            className={styles.newsToggle}
            aria-expanded={blurbOpen}
            aria-controls={`close-mover-blurb-${row.tier}-${row.slug}`}
            aria-label={
              blurbOpen ? `Hide why ${label} moved` : `Show why ${label} moved`
            }
            title={blurbOpen ? "Hide why" : "Why it moved"}
            onClick={() => setBlurbOpen((v) => !v)}
          >
            {blurbOpen ? "−" : "+"}
          </button>
        ) : null}
      </div>
      {hasBlurb && blurbOpen ? (
        <div
          id={`close-mover-blurb-${row.tier}-${row.slug}`}
          className={styles.blurb}
          role="note"
        >
          {row.blurb}
        </div>
      ) : null}
    </li>
  );
}

type Props = {
  board: CloseMoversBoardPayload;
};

/** Body only — lives inside the Top movers today shell when expanded. */
export function HomeCloseMoversBoard({ board }: Props) {
  return (
    <div id="home-close-movers-board" className={styles.columns}>
      <div className={styles.column}>
        <span className={styles.colLabel}>Top {board.top.length}</span>
        <ul className={styles.list}>
          {board.top.map((row) => (
            <ThemeRow key={`t-${row.slug}`} row={row} />
          ))}
        </ul>
      </div>
      <div className={styles.column}>
        <span className={styles.colLabel}>Bottom {board.bottom.length}</span>
        <ul className={styles.list}>
          {board.bottom.map((row) => (
            <ThemeRow key={`b-${row.slug}`} row={row} />
          ))}
        </ul>
      </div>
    </div>
  );
}
