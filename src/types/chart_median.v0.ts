/** One precomputed Median line per chart window (``1W`` … ``5Y`` and manifest event keys). */
export type ChartMedianWindowV0 = {
  /** Index into ``dates`` where this window's line starts (value 100). */
  start: number;
  /** Names with a print in this window. */
  n: number;
  values: number[];
};

/** ``themes/<slug>.median.v0.json`` (Tier B) / ``groups/<slug>.median.v0.json`` (public). */
export type ChartMedianSidecarV0 = {
  schema_version: "chart_median.v0";
  slug: string;
  name: string;
  entity_type: "theme" | "group";
  as_of: string;
  aggregation: "median_since_start";
  value_basis: "indexed_100";
  min_names: number;
  /** Names in the theme / unique names across the group's themes. */
  n: number;
  dates: string[];
  windows: Record<string, ChartMedianWindowV0>;
  /** Short themes: values already flipped by ETL. */
  short_display_inverted?: boolean;
  build_id?: string;
};
