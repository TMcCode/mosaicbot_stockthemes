"use client";

import { type ReactNode, useMemo, useState } from "react";
import dynamic from "next/dynamic";

import styles from "@/app/page.module.css";
import tableStyles from "@/components/ThemeConstituentsTable.module.css";
import { HorizontalScrollArea } from "@/components/HorizontalScrollArea";
import { ConstituentLogo } from "@/components/ConstituentLogo";
import { CompanyNameLink } from "@/components/CompanyNameLink";
import { TickerBadge } from "@/components/TickerBadge";
import type { ThemeQualityRiskSidecarState } from "@/hooks/useThemeQualityRiskSidecar";
import {
  compareNullableNumbers,
  compareText,
  DEFAULT_CONSTITUENT_SORT,
  toggleConstituentSort,
  type ConstituentSortState,
} from "@/lib/constituentTableSort";
import { formatWeight } from "@/lib/formatWeight";
import { ConstituentsTableSortHint } from "@/components/ConstituentsTableSortHint";
import { TableFooterBrandMark } from "@/components/TableFooterBrandMark";
import {
  formatQualityRiskValue,
  mergeQualityRiskConstituents,
  QUALITY_RISK_STAT_ROW_LABELS,
  qualityRiskColumns,
  type QualityRiskColumnDef,
  type QualityRiskDisplayMode,
  type QualityRiskStatRowKey,
} from "@/lib/themeQualityRisk";
import type { ThemeDetailV0 } from "@/types/theme.detail.v0";

type Props = {
  detail: ThemeDetailV0;
  sidecarState: ThemeQualityRiskSidecarState;
  slug: string;
  dataBaseUrl: string;
};

type QualityRiskRow = ReturnType<typeof mergeQualityRiskConstituents>[number];
type QualityRiskPanelMode = QualityRiskDisplayMode | "correlation" | "factor_drivers";

const ThemeConstituentsCorrelationPanel = dynamic(
  () => import("@/components/ThemeConstituentsCorrelationPanel"),
  { loading: () => <p className={styles.muted}>Loading correlation…</p> },
);

const ThemeConstituentsFactorDriversPanel = dynamic(
  () => import("@/components/ThemeConstituentsFactorDriversPanel"),
  { loading: () => <p className={styles.muted}>Loading factor drivers…</p> },
);

const STAT_ROWS: QualityRiskStatRowKey[] = [
  "average",
  "median",
  "std_dev",
  "min",
  "max",
  "positive_tickers_pct",
];

function compareRows(
  a: QualityRiskRow,
  b: QualityRiskRow,
  sorts: ConstituentSortState[],
  columns: QualityRiskColumnDef[],
): number {
  for (const sort of sorts) {
    if (sort.key === "company") {
      const compared = compareText(a.name?.trim() || a.ticker, b.name?.trim() || b.ticker, sort.dir);
      if (compared !== 0) return compared;
      continue;
    }
    if (sort.key === "weight") {
      const compared = compareNullableNumbers(a.weight, b.weight, sort.dir);
      if (compared !== 0) return compared;
      continue;
    }
    const column = columns.find((item) => item.id === sort.key);
    if (column) {
      const compared = compareNullableNumbers(
        column.getValue(a.metrics),
        column.getValue(b.metrics),
        sort.dir,
      );
      if (compared !== 0) return compared;
    }
  }
  return compareText(a.name?.trim() || a.ticker, b.name?.trim() || b.ticker, "asc");
}

function headerTooltip(column: QualityRiskColumnDef, rows: QualityRiskRow[], summary: QualityRiskRow["metrics"]) {
  const dates = new Set<string>();
  const summaryDate = column.getPeriod?.(summary);
  if (summaryDate) dates.add(summaryDate);
  for (const row of rows) {
    const date = column.getPeriod?.(row.metrics);
    if (date) dates.add(date);
  }
  const periodText = [...dates].sort().slice(0, 6).join(", ");
  return periodText ? `${column.tooltip} Period ends: ${periodText}.` : column.tooltip;
}

export default function ThemeConstituentsQualityRiskPanel({
  detail,
  sidecarState,
  slug,
  dataBaseUrl,
}: Props) {
  const [mode, setMode] = useState<QualityRiskPanelMode>("quarterly");
  const [sorts, setSorts] = useState<ConstituentSortState[]>(DEFAULT_CONSTITUENT_SORT);
  const activeSortKeys = useMemo(() => new Set(sorts.map((sort) => sort.key)), [sorts]);
  const columnLabels = sidecarState.status === "ok" ? sidecarState.data.column_labels : undefined;
  const summaryMetrics = sidecarState.status === "ok" ? sidecarState.data.summary : undefined;

  const rows = useMemo(() => {
    if (sidecarState.status !== "ok") return [];
    return mergeQualityRiskConstituents(detail.constituents, sidecarState.data);
  }, [detail.constituents, sidecarState]);

  const columns = useMemo(() => {
    if (mode === "factor_drivers" || mode === "correlation") return [];
    const available = qualityRiskColumns(mode, columnLabels);
    if (mode !== "fiscal_ebitda") return available;
    return available.filter(
      (column) =>
        !column.id.endsWith("_gross_pct") ||
        column.getValue(summaryMetrics) != null ||
        rows.some((row) => column.getValue(row.metrics) != null),
    );
  }, [columnLabels, mode, rows, summaryMetrics]);

  /** Mint divider before EBITDA block (Gross | EBITDA). */
  const groupStartIds = useMemo(() => {
    const ids = new Set<string>();
    if (mode === "quarterly") {
      ids.add("ttm_ebitda_pct");
    } else if (mode === "fiscal_ebitda") {
      const firstEbitda = columns.find((c) => c.id.endsWith("_ebitda_pct"));
      if (firstEbitda) ids.add(firstEbitda.id);
    }
    return ids;
  }, [mode, columns]);

  const metricCellClass = (colId: string) =>
    groupStartIds.has(colId) ? tableStyles.metricGroupStart : undefined;

  const sortedRows = useMemo(() => {
    const out = [...rows];
    out.sort((a, b) => compareRows(a, b, sorts, columns));
    return out;
  }, [columns, rows, sorts]);

  const hasWeight = detail.constituents.some(
    (constituent) => constituent.weight != null && Number.isFinite(constituent.weight),
  );

  const onHeaderClick = (key: string, shiftKey: boolean) => {
    setSorts((previous) => toggleConstituentSort(previous, key, shiftKey));
  };

  const renderSortHead = (key: string, label: ReactNode, title?: string) => (
    <button
      type="button"
      className={`${tableStyles.sortHead} ${activeSortKeys.has(key) ? tableStyles.sortHeadActive : ""}`}
      onClick={(event) => onHeaderClick(key, event.shiftKey)}
      onPointerDown={(event) => event.stopPropagation()}
      title={title}
    >
      {label}
    </button>
  );

  if (sidecarState.status === "idle" || sidecarState.status === "loading") {
    return <p className={styles.muted}>Loading quality and risk data…</p>;
  }
  if (sidecarState.status === "absent") {
    return <p className={styles.muted}>Quality and risk data is not available for this theme yet.</p>;
  }
  if (sidecarState.status === "error") {
    return <p className={styles.muted}>Could not load quality and risk data.</p>;
  }

  const data = sidecarState.data;
  const summary = data.summary ?? {};
  const stats =
    mode === "factor_drivers" || mode === "correlation"
      ? undefined
      : data.table_stats?.[mode];

  return (
    <>
      <div className={tableStyles.revenueToolbar}>
        <div className={tableStyles.toggleScroll}>
          <div className={tableStyles.toggle} role="group" aria-label="Quality and risk display mode">
            <button
              type="button"
              className={mode === "quarterly" ? tableStyles.active : undefined}
              aria-pressed={mode === "quarterly"}
              onClick={() => setMode("quarterly")}
            >
              Quarterly
            </button>
            <button
              type="button"
              className={mode === "fiscal_ebitda" ? tableStyles.active : undefined}
              aria-pressed={mode === "fiscal_ebitda"}
              onClick={() => setMode("fiscal_ebitda")}
            >
              Fiscal Margins
            </button>
            <button
              type="button"
              className={mode === "risk" ? tableStyles.active : undefined}
              aria-pressed={mode === "risk"}
              onClick={() => setMode("risk")}
            >
              Risk
            </button>
            <button
              type="button"
              className={mode === "correlation" ? tableStyles.active : undefined}
              aria-pressed={mode === "correlation"}
              onClick={() => setMode("correlation")}
            >
              Correlation
            </button>
            <button
              type="button"
              className={mode === "factor_drivers" ? tableStyles.active : undefined}
              aria-pressed={mode === "factor_drivers"}
              onClick={() => setMode("factor_drivers")}
            >
              Factor Drivers
            </button>
          </div>
        </div>
      </div>
      {mode === "correlation" ? (
        <ThemeConstituentsCorrelationPanel
          detail={detail}
          slug={slug}
          dataBaseUrl={dataBaseUrl}
        />
      ) : mode === "factor_drivers" ? (
        <ThemeConstituentsFactorDriversPanel
          detail={detail}
          slug={slug}
          dataBaseUrl={dataBaseUrl}
        />
      ) : (
        <>
      <p className={styles.mobileTableScrollHint}>Swipe horizontally to see all metrics.</p>
      <div className={styles.tableWrap}>
        <HorizontalScrollArea
          className={styles.constituentsScrollWrap}
          data-constituents-view="quality-risk"
          tabIndex={0}
          role="region"
          aria-label="Quality and risk table"
        >
          <div className={styles.constituentsTableSizer}>
            <table className={styles.dataTable}>
              <thead>
                <tr>
                  <th scope="col">{renderSortHead("company", "Company")}</th>
                  {hasWeight ? <th scope="col">{renderSortHead("weight", "Wgt")}</th> : null}
                  {columns.map((column) => {
                    const tooltip = headerTooltip(column, rows, summary);
                    return (
                      <th key={column.id} scope="col" className={metricCellClass(column.id)} title={tooltip}>
                        {renderSortHead(
                          column.id,
                          column.label.split("\n").map((line, index) => (
                            <span key={line}>
                              {index > 0 ? <br /> : null}
                              {line}
                            </span>
                          )),
                          tooltip,
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => (
                  <tr key={row.ticker}>
                    <td>
                      <div className={styles.companyCell}>
                        <ConstituentLogo ticker={row.ticker} />
                        <CompanyNameLink ticker={row.ticker} name={row.name} />
                        <TickerBadge ticker={row.ticker} />
                      </div>
                    </td>
                    {hasWeight ? <td>{row.weight != null ? formatWeight(row.weight) : "—"}</td> : null}
                    {columns.map((column) => {
                      const value = column.getValue(row.metrics);
                      const kind = column.getKind?.(row.metrics);
                      const periodEnd = column.getPeriod?.(row.metrics);
                      const quarters = column.getQuarters?.(row.metrics);
                      const suffix =
                        value != null && Number.isFinite(value)
                          ? kind === "estimate"
                            ? " E"
                            : kind === "ytd"
                              ? " YTD"
                              : ""
                          : "";
                      const title =
                        kind === "ytd"
                          ? [
                              quarters != null ? `${quarters}Q YTD` : "YTD",
                              periodEnd ? `through ${periodEnd}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ") || undefined
                          : [
                              periodEnd ? `Period end ${periodEnd}` : "",
                              kind === "estimate" ? "Estimate" : kind === "actual" ? "Actual" : "",
                            ]
                              .filter(Boolean)
                              .join(" · ") || undefined;
                      return (
                        <td
                          key={column.id}
                          className={metricCellClass(column.id)}
                          title={title}
                        >
                          {formatQualityRiskValue(value, column.format)}
                          {suffix}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr className={tableStyles.themeReturnRow}>
                  <td>
                    <strong className={tableStyles.themeReturnLabel} title="Manual theme-weight aggregate">
                      Theme quality
                    </strong>
                  </td>
                  {hasWeight ? <td>—</td> : null}
                  {columns.map((column) => {
                    const value = column.getValue(summary);
                    const kind = column.getKind?.(summary);
                    const suffix =
                      value != null && Number.isFinite(value)
                        ? kind === "estimate"
                          ? " E"
                          : kind === "ytd"
                            ? " YTD"
                            : ""
                        : "";
                    return (
                      <td key={column.id} className={metricCellClass(column.id)}>
                        <strong>
                          {formatQualityRiskValue(value, column.format)}
                          {suffix}
                        </strong>
                      </td>
                    );
                  })}
                </tr>
                {STAT_ROWS.map((rowKey) => (
                  <tr key={rowKey}>
                    <td>
                      <strong>{QUALITY_RISK_STAT_ROW_LABELS[rowKey]}</strong>
                    </td>
                    {hasWeight ? <td>—</td> : null}
                    {columns.map((column) => {
                      const value = stats?.[rowKey]?.[column.id];
                      return (
                        <td key={column.id} className={metricCellClass(column.id)}>
                          <strong>
                            {rowKey === "positive_tickers_pct" && value != null
                              ? `${Math.round(value)}%`
                              : formatQualityRiskValue(value, column.format)}
                          </strong>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HorizontalScrollArea>
        <div className={styles.tableFooter}>
          <p className={styles.tableFootnote}>
            Theme: manual weights; footer: equal-weight.
            {mode === "quarterly"
              ? " Quarters/TTM: reported only."
              : mode === "fiscal_ebitda"
                ? " GM: reported (YTD = fiscal YTD); E = EBITDA est."
                : null}
          </p>
          <ConstituentsTableSortHint />
          <TableFooterBrandMark className={styles.tableWatermark} />
        </div>
      </div>
        </>
      )}
    </>
  );
}
