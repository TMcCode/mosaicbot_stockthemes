"use client";

import { useEffect, useRef, useState } from "react";

import styles from "@/components/MyWatchlistFilter.module.css";

export const watchlistFilterThemeKey = (slug: string) => `theme:${slug}`;
export const watchlistFilterTickerKey = (ticker: string) => `ticker:${ticker}`;

/** Checkbox that renders the partial (indeterminate) state for group toggles. */
function TriCheckbox({
  checked,
  indeterminate,
  onChange,
  label,
  strong,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
  label: string;
  strong?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className={strong ? styles.optionStrong : styles.option}>
      <input ref={ref} type="checkbox" checked={checked} onChange={onChange} />
      <span>{label}</span>
    </label>
  );
}

type Props = {
  themeSlugs: readonly string[];
  tickers: readonly string[];
  /** Unchecked `theme:<slug>` / `ticker:<SYM>` keys. */
  excluded: ReadonlySet<string>;
  themeName: (slug: string) => string;
  onChange: (next: Set<string>) => void;
};

/** Multi-select over saved themes and tickers; All / Themes / Tickers toggle their group. */
export function MyWatchlistFilter({ themeSlugs, tickers, excluded, themeName, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const themeKeys = themeSlugs.map(watchlistFilterThemeKey);
  const tickerKeys = tickers.map(watchlistFilterTickerKey);
  const allKeys = [...themeKeys, ...tickerKeys];
  const countOn = (keys: string[]) => keys.filter((k) => !excluded.has(k)).length;
  const themesOn = countOn(themeKeys);
  const tickersOn = countOn(tickerKeys);
  const allOn = themesOn + tickersOn;

  const setGroup = (keys: string[], on: boolean) => {
    const next = new Set(excluded);
    for (const k of keys) {
      if (on) next.delete(k);
      else next.add(k);
    }
    onChange(next);
  };
  const toggleOne = (key: string) => setGroup([key], excluded.has(key));

  const summary =
    allOn === allKeys.length
      ? "All saved themes & tickers"
      : allOn === 0
        ? "None selected"
        : [
            themesOn ? `${themesOn} ${themesOn === 1 ? "theme" : "themes"}` : null,
            tickersOn ? `${tickersOn} ${tickersOn === 1 ? "ticker" : "tickers"}` : null,
          ]
            .filter(Boolean)
            .join(", ");

  return (
    <div className={styles.filter} ref={wrapRef}>
      <span className={styles.filterLabel}>Show</span>
      <button
        type="button"
        className={styles.filterButton}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {summary}
        <span className={styles.caret} aria-hidden="true">
          ▾
        </span>
      </button>
      {open ? (
        <div className={styles.menu} role="group" aria-label="Choose themes and tickers to show">
          <TriCheckbox
            strong
            label="All"
            checked={allOn === allKeys.length}
            indeterminate={allOn > 0 && allOn < allKeys.length}
            onChange={() => setGroup(allKeys, allOn < allKeys.length)}
          />
          {themeSlugs.length ? (
            <div className={styles.menuGroup}>
              <TriCheckbox
                strong
                label="Themes"
                checked={themesOn === themeKeys.length}
                indeterminate={themesOn > 0 && themesOn < themeKeys.length}
                onChange={() => setGroup(themeKeys, themesOn < themeKeys.length)}
              />
              <div className={styles.menuItems}>
                {themeSlugs.map((slug) => (
                  <TriCheckbox
                    key={slug}
                    label={themeName(slug)}
                    checked={!excluded.has(watchlistFilterThemeKey(slug))}
                    indeterminate={false}
                    onChange={() => toggleOne(watchlistFilterThemeKey(slug))}
                  />
                ))}
              </div>
            </div>
          ) : null}
          {tickers.length ? (
            <div className={styles.menuGroup}>
              <TriCheckbox
                strong
                label="Tickers"
                checked={tickersOn === tickerKeys.length}
                indeterminate={tickersOn > 0 && tickersOn < tickerKeys.length}
                onChange={() => setGroup(tickerKeys, tickersOn < tickerKeys.length)}
              />
              <div className={styles.menuItems}>
                {tickers.map((t) => (
                  <TriCheckbox
                    key={t}
                    label={t}
                    checked={!excluded.has(watchlistFilterTickerKey(t))}
                    indeterminate={false}
                    onChange={() => toggleOne(watchlistFilterTickerKey(t))}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
