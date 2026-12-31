export type ChartDmaSidecarV0 = {
  schema_version: "chart_dma.v0";
  slug: string;
  as_of: string;
  build_id?: string;
  session_basis?: "closed_market" | "weekday";
  dates: string[];
  sma50: Array<number | null>;
  sma200: Array<number | null>;
};
