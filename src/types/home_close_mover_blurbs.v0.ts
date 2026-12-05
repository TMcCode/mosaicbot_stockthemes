export type HomeCloseMoverBlurbItemV0 = {
  rank: number;
  tier: "top" | "bottom";
  theme: string;
  slug?: string | null;
  return_pct?: number | null;
  blurb: string;
};

export type HomeCloseMoverBlurbsV0 = {
  schema_version: 0;
  as_of: string;
  updated_at?: string;
  /** 1D weekday close board; 10D weekend board. Omitted on older publishes → treat as 1D. */
  horizon?: "1D" | "10D";
  source_tab?: string;
  items: HomeCloseMoverBlurbItemV0[];
};

export const HOME_CLOSE_MOVER_BLURBS_OBJECT = "home_close_mover_blurbs.v0.json";
