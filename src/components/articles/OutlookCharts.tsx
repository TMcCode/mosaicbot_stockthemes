"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";

import chartData from "@/data/articles/outlook-2027-charts.json";

import styles from "./outlookArticle.module.css";

const DATA = chartData;

const CHART_SEQUENCE = [
  "#26fcd6",
  "#6b8cff",
  "#ffb84d",
  "#ff5a9a",
  "#9d6bff",
  "#34d399",
  "#fbbf24",
  "#ff6b45",
];

function useHostTheme() {
  return {
    text: {
      primary: "var(--text-primary)",
      secondary: "var(--text-secondary)",
      tertiary: "var(--text-muted)",
      link: "var(--accent)",
    },
    fill: { tertiary: "color-mix(in srgb, var(--card-surface) 88%, transparent)" },
    stroke: {
      primary: "var(--card-border)",
      secondary: "color-mix(in srgb, var(--text-muted) 55%, transparent)",
      tertiary: "color-mix(in srgb, var(--text-muted) 28%, transparent)",
    },
    bg: { chrome: "var(--card-surface)" },
    radius: { lg: 10 },
    category: { green: "#3fa266", red: "#fc6b83" },
    chart: { sequence: CHART_SEQUENCE },
  };
}

function Stack({
  gap = 8,
  style,
  children,
}: {
  gap?: number;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return <div style={{ display: "flex", flexDirection: "column", gap, ...style }}>{children}</div>;
}

function Row({
  gap = 8,
  align,
  children,
}: {
  gap?: number;
  align?: "start" | "center" | "end" | "stretch";
  wrap?: boolean;
  children?: ReactNode;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "row", gap, alignItems: align ?? "stretch", flexWrap: "wrap" }}>
      {children}
    </div>
  );
}

function Grid({
  columns,
  gap = 8,
  align,
  children,
}: {
  columns: number | string;
  gap?: number;
  align?: "start" | "center" | "end" | "stretch";
  children?: ReactNode;
}) {
  const template = typeof columns === "number" ? `repeat(${columns}, minmax(0, 1fr))` : columns;
  return <div style={{ display: "grid", gridTemplateColumns: template, gap, alignItems: align ?? "stretch" }}>{children}</div>;
}

function Text({
  children,
  weight,
  size,
  tone,
  as,
  style,
}: {
  children?: ReactNode;
  weight?: "normal" | "semibold" | "bold";
  size?: "body" | "small";
  tone?: "primary" | "secondary" | "tertiary" | "quaternary";
  as?: "p" | "span";
  style?: CSSProperties;
}) {
  const Tag = as ?? "p";
  const color =
    tone === "secondary" ? "var(--text-secondary)" : tone === "tertiary" || tone === "quaternary" ? "var(--text-muted)" : "var(--text-primary)";
  return (
    <Tag
      style={{
        margin: 0,
        color,
        fontSize: size === "small" ? 12 : 14,
        lineHeight: size === "small" ? "16px" : "20px",
        fontWeight: weight === "bold" ? 700 : weight === "semibold" ? 600 : 400,
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}

const CHART_META: Record<string, { title: string; axes: string; source: string }> = {
  spending: {
    title: "Card spending per household",
    axes: "Year-over-year growth by income group, Jan 2025 to Nov 2026.",
    source: "Source: Bank of America Institute, Consumer Checkpoint, Dec 2026. Seasonally adjusted three-month averages; income groups are thirds of households.",
  },
  wages: {
    title: "After-tax wages and salaries",
    axes: "Year-over-year growth by income group, Jan 2025 to Nov 2026.",
    source: "Source: Bank of America Institute, Consumer Checkpoint, Dec 2026. Wages from consumer deposit data; income groups are thirds of households.",
  },
  canaries: {
    title: "Entry-level employment in AI-exposed jobs keeps shrinking",
    axes: "Employment change from a year earlier, ages 22 to 25.",
    source: "Source: Stanford Digital Economy Lab and ADP Research, Canaries Dashboard, Dec 2026. Sample of ADP firms; exposure groups are the top and bottom fifth of occupations.",
  },
  categories: {
    title: "Lower-income households lead in value retail, trail in airlines",
    axes: "Card spending growth by category, year-over-year change.",
    source: "Source: Bank of America Institute, Consumer Checkpoint, Dec 2026. Seasonally adjusted three-month averages; income groups are thirds of households.",
  },
  overlay: {
    title: "White-collar economy has outpaced the market despite AI buildout",
    axes: "Performance indexed to 100 on the ChatGPT launch (Nov 30, 2022).",
    source: "Source: stockthemes.ai theme indexes; SPY adjusted close. Nov 30, 2022 to Dec 18, 2026. Theme lines after Oct 30 connect published period returns.",
  },
  denim: {
    title: "High-rise jeans lost share at all tracked retailers",
    axes: "Share of women's jeans styles by stated rise, among styles whose names state one.",
    source: "Source: stockthemes.ai analysis of women's jeans pages (Internet Archive snapshots, 2019 to 2026). Classified by product name; only styles that name a rise are counted.",
  },
  goingout: {
    title: "Going-out details reached 25% to 29% of tops at Nordstrom and ASOS in 2026 as basics fell",
    axes: "Share of women's tops styles with going-out details, and share that are basics, spring and summer snapshots.",
    source: "Source: stockthemes.ai analysis of women's tops pages (Internet Archive snapshots, Mar to Aug each year). Classified by product name; going-out = lace, satin, sheer, mesh, corset, halter, sequin and similar details. Thin years: ASOS 2026 (96 styles) and Zara 2023 (20).",
  },
  shoes: {
    title: "Heels, flats and loafers are taking back share of women's shoe listings",
    axes: "Share of women's shoe listings that are heels, flats or loafers.",
    source: "Source: stockthemes.ai analysis of women's shoes pages (Internet Archive snapshots). Classified by product name. Thin years: ASOS 2023 and Zara 2022.",
  },
  pinterest: {
    title: "Pinterest searches for 2010s fashion rose 125%",
    axes: "Year-over-year growth in Pinterest activity for its \"Extradressed\" trend.",
    source: "Source: Pinterest Predicts 2027 (Dec 2026). Global, normalized; Sep 2025 to Aug 2026 vs. the prior year. Searches, saves and outbound clicks are separate measures.",
  },
  realreal: {
    title: "The RealReal's trusts and estates channel grew faster than its sales",
    axes: "Q3 2026 year-over-year growth.",
    source: "Source: The RealReal Q3 2026 results and earnings call. Trusts & estates growth is units; its dollar size is not disclosed. Active buyers are trailing twelve months.",
  },
  durables: {
    title: "Baby Boomers hold 40% of U.S. consumer durables as the Silent Generation's share shrinks",
    axes: "Value of consumer-durable goods held, by generation.",
    source: "Source: Federal Reserve Distributional Financial Accounts, through Q3 2026. Durables include vehicles, furniture and appliances, so this is a broad proxy, not a measure of collectibles.",
  },
  glp1: {
    title: "GLP-1 households spent more on wearables and apparel in year two",
    axes: "Change in household spending index vs. the pre-treatment baseline, second year of GLP-1 use (index points).",
    source: "Source: Circana, GLP-1 Unlocked (Nov 2026). Index points vs. non-user households, not % changes in spending. Restaurants were down 4.3 in year one.",
  },
  grocery: {
    title: "Online grocery baskets were 44% bigger, with less spent on candy and desserts",
    axes: "Same shoppers, online (curbside pickup) vs. in-store, per transaction. Data from 2015 to 2017.",
    source: "Source: Zatz et al., J Nutr Educ Behav (2021). 137 shoppers, 5,573 transactions, two Maine supermarkets, one chain.",
  },
  impulse: {
    title: "Online minus in-store spending, by category",
    axes: "Online minus in-store spending per transaction, same shoppers.",
    source: "Source: Zatz et al., J Nutr Educ Behav (2021). 137 shoppers, 5,573 transactions, two Maine supermarkets, one chain.",
  },
  beef: {
    title: "Swapping ground beef for chicken breast now saves $2.74 a pound, up from $0.43 in 2022",
    axes: "Ground beef price minus boneless chicken breast price, per pound, monthly.",
    source: "Source: BLS Average Price Data, Jan 2017 to Nov 2026; savings calculated by stockthemes.ai. No Oct 2025 print.",
  },
  frozen: {
    title: "Chicken fingers and crispy chicken led growth in takeout-style frozen foods",
    axes: "Frozen volume sales, 3-year CAGR, restaurant-inspired items.",
    source: "Source: Conagra Future of Frozen Food 2026, Circana data, 52 weeks ending Oct 19, 2025. Products with $10M+ in retail sales; selected high-growth items.",
  },
  rolls: {
    title: "Texas Roadhouse rolls reached 22.3% of the frozen dinner roll category",
    axes: "Share of frozen dinner roll sales, 2025 vs. 2026 quarters.",
    source: "Source: Marzetti FY26 Q4 and FY27 Q1 earnings presentations (Circana). 2025 shares are calculated from the reported share gains.",
  },
  energyunits: {
    title: "Three brands accounted for more than 100% of U.S. energy drink volume growth",
    axes: "Incremental units, year over year, millions. 13 weeks ending November 14, 2026.",
    source: "Source: stockthemes.ai analysis of Nielsen data in Monster Beverage's December 1, 2026 investor presentation. Estimated from reported unit sales and rounded year-over-year growth rates.",
  },
  energyshare: {
    title: "Monster and Red Bull's combined energy drink share has fallen from 76% to 62% since 2018",
    axes: "U.S. energy drink dollar share by brand, annual snapshots.",
    source: "Source: Nielsen data in Monster Beverage investor presentations (13 weeks ending near each year end; Nov 2025 and Nov 2026 for the latest two). Areas are interpolated between snapshots. Celsius is not broken out before 2019, nor Alani Nu and Ghost before 2022 or Bloom before 2025; they are in all other. Monster portfolio includes Bang only from 2025. Nielsen channel coverage widened in 2026 and changed earlier, so levels are not strictly comparable across years.",
  },
  cocoa: {
    title: "Candy prices have tracked cocoa with a lag of about 18 months, so cocoa's 2026 drop has not reached shelves",
    axes: "Cocoa price (actual and shifted forward 18 months) and candy CPI, indexed to January 2022 = 100.",
    source: "Source: FRED (global cocoa price; CPI for candy and chewing gum, not seasonally adjusted), through November 2026. October 2025 CPI is missing from the source. The 18-month lag is the best fit of year-over-year changes since 2016 (correlation about 0.5), consistent with Hershey's 3- to 24-month hedging window.",
  },
  margins: {
    title: "Hershey's North American confectionery margin expanded in every quarter of 2026",
    axes: "Segment income as a percent of net sales.",
    source: "Source: Hershey first-, second- and third-quarter 2026 earnings releases. Segment margin is a non-GAAP measure.",
  },
  viking: {
    title: "Viking has 31% more river cruise capacity left to sell for 2027",
    axes: "Viking River capacity sold and unsold at the same point in the booking cycle, indexed to 2026 capacity = 100.",
    source: "Source: Viking Q3 2025 and Q3 2026 6-Ks. Estimates are based on rounded reported figures.",
  },
  ev: {
    title: "EV lease maturities nearly double in 2027, then rise again in 2028",
    axes: "Estimated annual EV lease maturities, thousands of vehicles.",
    source: "Source: Cox Automotive Q4 2026 Forecast and 2027 Outlook (December 2026). Figures as reported: ~301K, ~589K, ~656K.",
  },
  returns: {
    title: "EVs are 15% of maturing leases but more than 30% of vehicles returned",
    axes: "Share of off-lease volume across OPENLANE's customers.",
    source: "Source: OPENLANE Q3 2026 earnings call, November 4, 2026. Management figures are approximate (\"15-ish percent\" and \"30-plus percent\"). EVs return at a higher rate because consumers pay off EV leases less often.",
  },
  pets: {
    title: "The pandemic pet boom is working its way through the age distribution",
    axes: "Average patients per U.S. veterinary practice, indexed to 2019 = 100.",
    source: "Source: Vetsource, \"Where are the pandemic puppies and kittens?\" (October 2026), Table 2; about 6,500 U.S. practices. Indexed from average patient counts per practice.",
  },
  idexx: {
    title: "Pets get considerably more expensive as they age",
    axes: "Annual veterinary diagnostic revenue per active patient, by age.",
    source: "Source: IDEXX Investor Day (August 2025), based on 2024 IDEXX Practice Intelligence data from about 7,500 U.S. practices. Revenue is per active patient, rounded to the nearest $5.",
  },
};

const OVERLAY_DATES: string[] = ["2022-11-30", "2022-12-07", "2022-12-14", "2022-12-21", "2022-12-28", "2023-01-04", "2023-01-11", "2023-01-18", "2023-01-25", "2023-02-01", "2023-02-08", "2023-02-15", "2023-02-22", "2023-03-01", "2023-03-08", "2023-03-15", "2023-03-22", "2023-03-29", "2023-04-05", "2023-04-12", "2023-04-19", "2023-04-26", "2023-05-03", "2023-05-10", "2023-05-17", "2023-05-24", "2023-05-31", "2023-06-07", "2023-06-14", "2023-06-21", "2023-06-28", "2023-07-05", "2023-07-12", "2023-07-19", "2023-07-26", "2023-08-02", "2023-08-09", "2023-08-16", "2023-08-23", "2023-08-30", "2023-09-06", "2023-09-13", "2023-09-20", "2023-09-27", "2023-10-04", "2023-10-11", "2023-10-18", "2023-10-25", "2023-11-01", "2023-11-08", "2023-11-15", "2023-11-22", "2023-11-29", "2023-12-06", "2023-12-13", "2023-12-20", "2023-12-27", "2024-01-03", "2024-01-10", "2024-01-17", "2024-01-24", "2024-01-31", "2024-02-07", "2024-02-14", "2024-02-21", "2024-02-28", "2024-03-06", "2024-03-13", "2024-03-20", "2024-03-27", "2024-04-03", "2024-04-10", "2024-04-17", "2024-04-24", "2024-05-01", "2024-05-08", "2024-05-15", "2024-05-22", "2024-05-29", "2024-06-05", "2024-06-12", "2024-06-19", "2024-06-26", "2024-07-03", "2024-07-10", "2024-07-17", "2024-07-24", "2024-07-31", "2024-08-07", "2024-08-14", "2024-08-21", "2024-08-28", "2024-09-04", "2024-09-11", "2024-09-18", "2024-09-25", "2024-10-02", "2024-10-09", "2024-10-16", "2024-10-23", "2024-10-30", "2024-11-06", "2024-11-13", "2024-11-20", "2024-11-27", "2024-12-04", "2024-12-11", "2024-12-18", "2024-12-25", "2025-01-01", "2025-01-08", "2025-01-15", "2025-01-22", "2025-01-29", "2025-02-05", "2025-02-12", "2025-02-19", "2025-02-26", "2025-03-05", "2025-03-12", "2025-03-19", "2025-03-26", "2025-04-02", "2025-04-09", "2025-04-16", "2025-04-23", "2025-04-30", "2025-05-07", "2025-05-14", "2025-05-21", "2025-05-28", "2025-06-04", "2025-06-11", "2025-06-18", "2025-06-25", "2025-07-02", "2025-07-09", "2025-07-16", "2025-07-23", "2025-07-30", "2025-08-06", "2025-08-13", "2025-08-20", "2025-08-27", "2025-09-03", "2025-09-10", "2025-09-17", "2025-09-24", "2025-10-01", "2025-10-08", "2025-10-15", "2025-10-22", "2025-10-29", "2025-11-05", "2025-11-12", "2025-11-19", "2025-11-26", "2025-12-03", "2025-12-10", "2025-12-17", "2025-12-24", "2025-12-31", "2026-01-07", "2026-01-14", "2026-01-21", "2026-01-28", "2026-02-04", "2026-02-11", "2026-02-18", "2026-02-25", "2026-03-04", "2026-03-11", "2026-03-18", "2026-03-25", "2026-04-01", "2026-04-08", "2026-04-15", "2026-04-22", "2026-04-29", "2026-05-06", "2026-05-13", "2026-05-20", "2026-05-27", "2026-06-03", "2026-06-10", "2026-06-17", "2026-06-24", "2026-07-01", "2026-07-08", "2026-07-15", "2026-07-22", "2026-07-29", "2026-08-05", "2026-08-12", "2026-08-19", "2026-08-26", "2026-09-02", "2026-09-09", "2026-09-16", "2026-09-23", "2026-09-30", "2026-10-07", "2026-10-14", "2026-10-21", "2026-10-28", "2026-10-30", "2026-11-18", "2026-11-30", "2026-12-04", "2026-12-17", "2026-12-18"];
const OVERLAY_DC: number[] = [100.0, 97.1, 98.2, 97.4, 97.4, 101.6, 103.8, 104.5, 107.4, 114.0, 114.0, 112.5, 108.3, 112.7, 111.9, 104.1, 103.8, 106.7, 104.5, 108.5, 110.3, 106.7, 110.0, 113.3, 119.2, 119.5, 121.9, 131.2, 134.2, 133.7, 132.9, 136.8, 138.4, 140.8, 142.2, 145.0, 150.2, 148.0, 150.6, 155.0, 151.8, 145.2, 146.2, 143.0, 139.8, 144.1, 137.3, 133.1, 139.8, 140.5, 145.8, 146.0, 143.7, 147.8, 155.3, 157.8, 162.5, 154.6, 157.8, 151.4, 147.8, 150.2, 155.4, 160.2, 160.9, 180.1, 184.8, 188.3, 190.8, 194.0, 193.6, 186.1, 176.8, 187.7, 189.4, 209.8, 222.3, 220.2, 222.5, 222.7, 223.4, 228.8, 227.6, 233.5, 235.9, 238.3, 228.2, 237.4, 220.5, 233.5, 248.6, 255.5, 242.6, 262.4, 277.4, 303.7, 311.7, 313.9, 322.0, 317.6, 318.5, 340.7, 351.9, 355.3, 373.1, 375.0, 360.4, 336.5, 344.9, 342.5, 361.6, 365.7, 401.9, 339.4, 359.1, 359.3, 365.8, 342.6, 333.4, 316.2, 325.3, 314.8, 305.1, 295.2, 290.7, 298.4, 318.4, 350.3, 373.5, 377.1, 380.3, 416.7, 425.1, 430.9, 435.9, 453.5, 450.7, 467.5, 483.6, 498.6, 520.3, 512.3, 498.0, 515.1, 502.3, 536.2, 553.5, 581.6, 593.4, 612.2, 617.1, 584.8, 649.7, 629.8, 598.4, 545.7, 570.9, 572.7, 590.0, 530.5, 562.3, 548.9, 581.3, 617.4, 643.9, 668.8, 628.7, 718.2, 699.2, 719.5, 695.4, 696.4, 690.9, 715.9, 695.3, 724.6, 759.5, 798.0, 778.7, 926.1, 910.1, 846.7, 888.5, 913.4, 829.1, 882.9, 883.0, 838.9, 792.0, 789.9, 803.7, 694.0, 806.7, 813.2, 783.9, 756.1, 716.3, 745.9, 719.0, 742.9, 719.3, 736.9, 663.8, 615.7, 613.8, 582.4, 545.9, 567.8, 557.7, 564.7, 573.9];
const OVERLAY_SPY: number[] = [100.0, 96.4, 98.0, 95.2, 92.8, 94.6, 97.5, 96.5, 98.7, 101.2, 101.2, 102.0, 98.2, 97.3, 98.3, 95.9, 97.0, 99.3, 100.8, 100.9, 102.4, 100.0, 100.9, 102.1, 102.7, 101.7, 103.4, 105.5, 108.1, 108.0, 108.3, 110.0, 110.7, 113.0, 113.1, 111.8, 110.7, 109.2, 110.0, 112.0, 110.8, 110.9, 109.3, 106.2, 105.8, 108.7, 107.2, 104.0, 105.3, 108.9, 112.0, 113.4, 113.3, 113.3, 117.2, 117.1, 119.2, 117.3, 119.2, 118.1, 121.4, 120.8, 124.6, 124.7, 124.4, 126.6, 127.5, 129.1, 130.6, 131.3, 130.3, 129.0, 125.6, 126.8, 125.6, 129.8, 132.9, 133.0, 132.0, 134.2, 135.8, 137.6, 137.3, 138.8, 141.3, 140.2, 136.3, 138.7, 130.6, 136.9, 141.1, 140.6, 138.7, 139.6, 141.3, 143.9, 143.6, 145.7, 147.0, 146.0, 146.5, 149.3, 150.8, 149.1, 151.2, 153.4, 153.4, 148.0, 152.4, 148.5, 149.4, 150.2, 153.7, 152.5, 153.1, 152.9, 155.3, 150.6, 147.7, 141.6, 143.7, 144.5, 143.5, 139.4, 133.6, 136.1, 140.9, 142.6, 149.3, 148.1, 149.4, 151.4, 152.8, 151.8, 154.7, 158.1, 159.1, 159.1, 161.7, 161.7, 161.3, 164.4, 162.6, 164.8, 164.1, 166.2, 168.0, 169.0, 170.9, 172.0, 170.0, 170.7, 175.7, 173.2, 174.7, 169.4, 173.7, 174.8, 175.7, 171.6, 177.0, 174.8, 176.8, 177.0, 175.7, 178.3, 175.9, 177.4, 175.9, 177.7, 175.6, 173.4, 169.6, 168.8, 168.4, 173.8, 179.9, 182.8, 182.9, 188.6, 190.8, 190.5, 192.9, 193.9, 186.5, 190.5, 189.0, 192.2, 192.1, 194.5, 192.6, 188.0, 198.4, 199.1, 198.2, 197.4, 197.2, 196.5, 193.8, 197.9, 196.5, 200.3, 198.3, 199.2, 199.0, 194.8, 188.2, 188.9, 187.6, 184.7, 187.5];
const OVERLAY_URBAN: number[] = [100.0, 94.5, 94.9, 88.8, 84.0, 89.8, 95.7, 97.9, 100.2, 107.6, 109.4, 112.4, 106.4, 105.3, 106.2, 99.7, 102.4, 105.8, 106.1, 106.4, 109.3, 106.2, 110.7, 112.9, 110.8, 108.8, 109.5, 115.3, 119.1, 116.3, 120.6, 122.4, 131.4, 135.4, 133.4, 132.0, 127.6, 122.0, 121.4, 123.8, 125.6, 121.7, 118.4, 115.0, 115.8, 118.1, 115.3, 112.0, 112.5, 116.9, 124.9, 125.1, 128.3, 132.3, 138.6, 138.0, 142.1, 135.5, 140.9, 137.6, 139.3, 139.7, 144.0, 151.2, 146.5, 155.8, 163.6, 167.9, 174.0, 173.1, 170.1, 165.7, 157.8, 161.2, 159.3, 166.0, 175.4, 174.5, 179.1, 187.9, 190.0, 188.0, 182.9, 182.1, 176.6, 180.6, 176.7, 181.9, 168.5, 180.7, 189.9, 193.1, 187.3, 190.4, 200.1, 208.8, 206.3, 213.4, 219.9, 220.0, 222.3, 233.5, 237.3, 236.2, 251.4, 256.7, 250.1, 238.4, 244.6, 235.4, 242.2, 244.8, 246.4, 259.2, 262.9, 263.9, 268.4, 246.7, 237.4, 224.1, 226.7, 233.1, 226.9, 220.2, 208.1, 214.4, 229.0, 238.8, 253.1, 246.4, 249.3, 254.4, 248.5, 239.5, 238.2, 248.8, 250.1, 244.4, 252.9, 246.3, 243.1, 240.3, 235.4, 237.0, 231.9, 230.3, 231.3, 236.4, 232.9, 232.0, 228.5, 227.4, 219.1, 209.3, 203.3, 199.6, 207.6, 212.1, 223.2, 219.0, 222.8, 215.8, 227.6, 223.0, 213.4, 208.1, 199.9, 188.5, 193.3, 194.9, 196.4, 196.5, 196.3, 189.5, 187.6, 191.8, 205.1, 212.2, 202.0, 203.8, 196.9, 203.9, 213.4, 204.3, 208.7, 213.2, 217.5, 221.5, 216.0, 218.0, 206.6, 213.7, 214.7, 211.2, 220.4, 218.2, 215.1, 203.2, 203.6, 201.9, 207.1, 209.8, 213.5, 217.2, 217.0, 220.5, 228.2, 225.1, 225.8, 212.3, 214.5];
const OVERLAY_YUPPIE: number[] = [100.0, 94.5, 95.0, 90.6, 87.9, 90.9, 95.3, 95.3, 98.5, 102.6, 105.1, 107.0, 102.7, 99.9, 100.4, 97.0, 99.5, 102.2, 102.1, 101.7, 104.3, 101.5, 103.2, 105.1, 104.1, 103.0, 103.2, 108.0, 111.2, 110.3, 113.5, 114.1, 115.7, 118.8, 116.9, 116.0, 112.7, 110.6, 111.2, 112.8, 113.1, 110.2, 107.8, 104.8, 104.2, 106.7, 104.7, 102.0, 101.8, 108.2, 112.6, 113.4, 115.9, 118.4, 123.0, 123.7, 126.9, 121.4, 125.8, 127.8, 130.6, 131.0, 136.9, 140.6, 137.3, 141.8, 143.9, 147.0, 150.6, 148.6, 146.2, 142.1, 139.9, 141.4, 141.3, 143.8, 147.0, 143.7, 145.4, 151.6, 153.4, 153.8, 151.5, 152.4, 151.5, 155.0, 151.7, 155.6, 148.9, 157.6, 163.0, 164.8, 160.6, 161.8, 167.0, 172.7, 170.6, 174.6, 176.1, 174.8, 176.1, 179.4, 179.5, 176.9, 183.8, 187.7, 185.4, 178.8, 184.5, 180.6, 185.0, 188.9, 191.8, 199.0, 198.1, 199.9, 200.0, 189.6, 185.0, 172.9, 175.8, 178.6, 175.7, 170.4, 163.8, 169.3, 176.7, 179.9, 192.6, 187.1, 189.7, 193.2, 188.3, 183.0, 187.2, 195.5, 196.7, 192.0, 195.0, 190.5, 191.8, 191.9, 189.0, 193.1, 192.5, 188.9, 190.2, 192.8, 189.3, 189.4, 188.5, 191.9, 191.6, 185.6, 185.7, 182.6, 188.8, 194.0, 196.8, 196.1, 201.8, 198.7, 204.5, 201.4, 196.0, 191.0, 188.2, 187.7, 191.2, 194.9, 193.8, 187.4, 187.9, 184.2, 183.6, 190.0, 199.0, 203.6, 194.7, 198.5, 187.0, 191.8, 198.1, 193.3, 194.0, 199.1, 198.6, 201.4, 197.4, 200.8, 193.6, 198.5, 198.2, 199.3, 203.5, 202.2, 199.0, 187.6, 188.5, 182.0, 181.6, 185.1, 192.3, 197.2, 197.7, 202.8, 207.0, 209.5, 206.7, 200.3, 201.1];
function chartColors() {
  const theme = useHostTheme();
  return theme.chart.sequence;
}

function HoverNote({
  text,
  x,
  y,
  width,
}: {
  text: string | null;
  x: number;
  y: number;
  width: number;
}) {
  const theme = useHostTheme();
  if (!text) return null;
  const parts = text.includes(" · ") ? text.split(" · ") : [text];
  let title = parts[0];
  let rows = parts.slice(1);
  if (rows.length === 0 && title.includes(": ")) {
    const splitAt = title.lastIndexOf(": ");
    rows = [title];
    title = title.slice(0, splitAt);
  }
  const tipW = 240;
  const left = x + tipW + 16 > width ? Math.max(8, x - tipW - 12) : x + 12;
  const top = Math.max(8, y - 8);
  return (
    <div
      style={{
        position: "absolute",
        top,
        left,
        zIndex: 10,
        pointerEvents: "none",
        minWidth: 180,
        maxWidth: 260,
        padding: "6px 8px",
        background: theme.bg.chrome,
        border: `1px solid ${theme.stroke.primary}`,
        borderRadius: theme.radius.lg,
        color: theme.text.primary,
        fontSize: 12,
        lineHeight: "16px",
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 2 }}>{title}</div>
      {rows.map((row) => {
        const split = row.lastIndexOf(": ");
        const name = split >= 0 ? row.slice(0, split) : row;
        const value = split >= 0 ? row.slice(split + 2) : "";
        return (
          <div key={row} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ color: theme.text.secondary }}>{name}</span>
            <span style={{ fontWeight: 600 }}>{value}</span>
          </div>
        );
      })}
    </div>
  );
}

function PlotShell({
  tip,
  onLeave,
  children,
}: {
  tip: string | null;
  onLeave: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ x: 24, y: 24, width: 640 });
  return (
    <div
      ref={ref}
      style={{ position: "relative" }}
      onMouseMove={(e: { clientX: number; clientY: number }) => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        setPos({ x: e.clientX - box.left, y: e.clientY - box.top, width: box.width });
      }}
      onMouseLeave={onLeave}
    >
      {children}
      <HoverNote text={tip} x={pos.x} y={pos.y} width={pos.width} />
    </div>
  );
}

function HoverLines({
  categories,
  series,
  yMin,
  yMax,
  ticks,
  suffix = "",
  prefix = "",
  labelEvery = 1,
  hoverFromIndex = false,
  endLabels = false,
  endNames = false,
  endPad,
  labelIndexes,
  times,
  dots = false,
  marks,
  formatEnd,
  showLegend = true,
  width = 640,
  height = 280,
  stackEndLabels = false,
}: {
  categories: string[];
  series: { name: string; data: (number | null)[]; dash?: string; connectGaps?: boolean; colorIndex?: number; color?: string }[];
  yMin: number;
  yMax: number;
  ticks: number[];
  suffix?: string;
  prefix?: string;
  labelEvery?: number;
  hoverFromIndex?: boolean;
  endLabels?: boolean;
  endNames?: boolean;
  endPad?: number;
  labelIndexes?: number[];
  times?: number[];
  dots?: boolean;
  marks?: { index: number; label: string; dy?: number; dx?: number; anchor?: "start" | "middle" | "end"; leader?: boolean }[];
  formatEnd?: (name: string, value: number) => string;
  showLegend?: boolean;
  width?: number;
  height?: number;
  stackEndLabels?: boolean;
}) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<number | null>(null);
  const colors = chartColors();
  const left = 44;
  const right = endLabels ? (endPad ?? (endNames ? 118 : 64)) : 16;
  const top = 12;
  const bottom = 36;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const n = Math.max(categories.length, 1);
  const xAt = (i: number) => {
    if (times && times.length === n && times[n - 1] !== times[0]) {
      return left + ((times[i] - times[0]) / (times[n - 1] - times[0])) * plotW;
    }
    return left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  };
  const yAt = (v: number) => top + ((yMax - v) / (yMax - yMin)) * plotH;
  const colorOf = (s: { colorIndex?: number; color?: string }, si: number) => s.color ?? colors[(s.colorIndex ?? si) % colors.length];
  const pathFor = (data: (number | null)[], connectGaps?: boolean) => {
    let d = "";
    let drawing = false;
    data.forEach((v, i) => {
      if (v == null || !Number.isFinite(v)) {
        if (!connectGaps) drawing = false;
        return;
      }
      d += `${drawing ? "L" : "M"}${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)} `;
      drawing = true;
    });
    return d.trim();
  };
  const hoverText =
    hover == null
      ? null
      : `${categories[hover]} · ${series
          .flatMap((s) => {
            const v = s.data[hover];
            if (v == null) return [];
            if (hoverFromIndex) {
              const pct = v - 100;
              const signed = `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
              return [`${s.name}: ${signed}`];
            }
            return [`${s.name}: ${prefix}${v}${suffix}`];
          })
          .join(" · ")}`;
  return (
    <Stack gap={6}>
      {showLegend ? (
        <Row gap={12} wrap>
          {series.map((s, i) => (
            <Text key={s.name} size="small" tone="secondary">
              <span style={{ color: colorOf(s, i) }}>{s.name}</span>
            </Text>
          ))}
        </Row>
      ) : null}
      <PlotShell tip={hoverText} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={yAt(tick)} y2={yAt(tick)} stroke={theme.stroke.tertiary} strokeWidth={tick === 0 ? 1.1 : 0.5} />
            <text x={left - 6} y={yAt(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={11}>
              {prefix}
              {tick}
              {suffix}
            </text>
          </g>
        ))}
        {categories.map((label, i) => {
          const show = labelIndexes ? labelIndexes.includes(i) : i % labelEvery === 0 || i === categories.length - 1;
          return show ? (
            <text key={label + i} x={xAt(i)} y={height - 10} textAnchor={i === 0 ? "start" : "middle"} fill={theme.text.tertiary} fontSize={10}>
              {label}
            </text>
          ) : null;
        })}
        {series.map((s, si) => (
          <path
            key={s.name}
            d={pathFor(s.data, s.connectGaps)}
            fill="none"
            stroke={colorOf(s, si)}
            strokeWidth={2}
            strokeDasharray={s.dash}
          />
        ))}
        {endLabels
          ? series.map((s, si) => {
              let i = s.data.length - 1;
              while (i > 0 && s.data[i] == null) i -= 1;
              const v = s.data[i];
              if (v == null) return null;
              return <circle key={`${s.name}-end`} cx={xAt(i)} cy={yAt(v)} r={3.5} fill={colorOf(s, si)} />;
            })
          : null}
        {endLabels
          ? (() => {
              const ends = series
                .map((s, si) => {
                  let i = s.data.length - 1;
                  while (i > 0 && s.data[i] == null) i -= 1;
                  const v = s.data[i];
                  if (v == null) return null;
                  const pct = hoverFromIndex ? v - 100 : v;
                  const valueLabel = hoverFromIndex
                    ? `${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%`
                    : `${prefix}${Number.isInteger(v) ? v : v.toFixed(suffix === "%" ? 1 : 2)}${suffix}`;
                  const label = formatEnd ? formatEnd(s.name, v) : endNames ? `${s.name} ${valueLabel}` : valueLabel;
                  return { name: s.name, y: yAt(v), label, valueLabel, color: colorOf(s, si) };
                })
                .filter((row): row is { name: string; y: number; label: string; valueLabel: string; color: string } => row != null)
                .sort((a, b) => a.y - b.y);
              const minGap = stackEndLabels ? 28 : 14;
              for (let i = 1; i < ends.length; i++) {
                if (ends[i].y - ends[i - 1].y < minGap) ends[i].y = ends[i - 1].y + minGap;
              }
              return ends.map((row) =>
                stackEndLabels ? (
                  <text key={row.name} x={width - right + 6} y={row.y - 2} fill={row.color} fontSize={11} fontWeight={600}>
                    <tspan x={width - right + 6} dy={0}>
                      {row.name}
                    </tspan>
                    <tspan x={width - right + 6} dy={13}>
                      {row.valueLabel}
                    </tspan>
                  </text>
                ) : (
                  <text key={row.name} x={width - right + 6} y={row.y + 4} fill={row.color} fontSize={11} fontWeight={600}>
                    {row.label}
                  </text>
                ),
              );
            })()
          : null}
        {dots
          ? series.map((s, si) =>
              s.data.map((v, i) =>
                v == null ? null : <circle key={`${s.name}-${i}`} cx={xAt(i)} cy={yAt(v)} r={2.6} fill={colorOf(s, si)} />,
              ),
            )
          : null}
        {marks?.map((mark) => {
          const v = series[0]?.data[mark.index];
          if (v == null) return null;
          const x = xAt(mark.index);
          const y = yAt(v);
          const lx = x + (mark.dx ?? 0);
          const ly = y + (mark.dy ?? -8);
          const anchor = mark.anchor ?? "middle";
          const lineX = anchor === "end" ? lx + 3 : anchor === "start" ? lx - 3 : lx;
          return (
            <g key={mark.label}>
              {mark.leader ? (
                <line x1={x} y1={y} x2={lineX} y2={ly - 3} stroke={theme.text.secondary} strokeWidth={1} />
              ) : null}
              <text x={lx} y={ly} textAnchor={anchor} fill={theme.text.primary} fontSize={11} fontWeight={600}>
                {mark.label}
              </text>
            </g>
          );
        })}
        {hover != null ? <line x1={xAt(hover)} x2={xAt(hover)} y1={top} y2={top + plotH} stroke={theme.stroke.secondary} strokeWidth={1} /> : null}
        {categories.map((_, i) => {
          const x = xAt(i);
          const prev = i === 0 ? left : (xAt(i - 1) + x) / 2;
          const next = i === n - 1 ? left + plotW : (x + xAt(i + 1)) / 2;
          return (
          <rect
            key={i}
            x={prev}
            y={top}
            width={Math.max(next - prev, 2)}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function HBars({
  rows,
  max,
  suffix = "",
  prefix = "",
  compact = false,
}: {
  rows: { label: string; value: number; display?: string; hi?: boolean }[];
  max: number;
  suffix?: string;
  prefix?: string;
  compact?: boolean;
}) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const width = compact ? 380 : 640;
  const left = compact ? 148 : 190;
  const right = compact ? 48 : 64;
  const rowH = 28;
  const top = 8;
  const plotW = width - left - right;
  const height = top + rows.length * rowH + 8;
  const colors = chartColors();
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {rows.map((row, i) => {
          const y = top + i * rowH;
          const w = (Math.max(row.value, 0) / max) * plotW;
          return (
            <g key={row.label} onMouseEnter={() => setHover(`${row.label}: ${row.display ?? `${prefix}${row.value}${suffix}`}`)} onMouseLeave={() => setHover(null)}>
              <text x={left - 8} y={y + 18} textAnchor="end" fill={theme.text.primary} fontSize={12}>
                {row.label}
              </text>
              <rect x={left} y={y + 6} width={Math.max(w, 1)} height={16} fill={row.hi === false ? colors[1] : colors[0]} opacity={hover && !hover.startsWith(row.label) ? 0.45 : 1} />
              <text x={left + w + 6} y={y + 18} fill={theme.text.primary} fontSize={12} fontWeight={600}>
                {row.display ?? `${prefix}${row.value}${suffix}`}
              </text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function GroupedHBars({
  rows,
  max,
  suffix = "%",
}: {
  rows: { label: string; a: number; b: number; aName: string; bName: string }[];
  max: number;
  suffix?: string;
}) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const width = 640;
  const left = 170;
  const right = 52;
  const rowH = 36;
  const top = 8;
  const plotW = width - left - right;
  const height = top + rows.length * rowH + 18;
  return (
    <Stack gap={6}>
      <Row gap={12}>
        <Text size="small" tone="secondary"><span style={{ color: colors[0] }}>{rows[0]?.aName}</span></Text>
        <Text size="small" tone="secondary"><span style={{ color: colors[1] }}>{rows[0]?.bName}</span></Text>
      </Row>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 4, 8, 12, 16].map((tick) => (
          <g key={tick}>
            <line x1={left + (tick / max) * plotW} x2={left + (tick / max) * plotW} y1={top} y2={top + rows.length * rowH} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
            <text x={left + (tick / max) * plotW} y={height - 2} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{tick}%</text>
          </g>
        ))}
        {rows.map((row, i) => {
          const y = top + i * rowH;
          const wa = (row.a / max) * plotW;
          const wb = (row.b / max) * plotW;
          return (
            <g
              key={row.label}
              onMouseEnter={() => setHover(`${row.label}: ${row.aName} ${row.a}${suffix}, ${row.bName} ${row.b}${suffix}`)}
              onMouseLeave={() => setHover(null)}
            >
              <text x={left - 8} y={y + 22} textAnchor="end" fill={theme.text.primary} fontSize={12}>
                {row.label}
              </text>
              <rect x={left} y={y + 4} width={Math.max(wa, 1)} height={12} fill={colors[0]} />
              <rect x={left} y={y + 18} width={Math.max(wb, 1)} height={12} fill={colors[1]} />
              <text x={left + wa + 4} y={y + 14} fill={theme.text.secondary} fontSize={10}>{row.a.toFixed(1)}{suffix}</text>
              <text x={left + wb + 4} y={y + 28} fill={theme.text.secondary} fontSize={10}>{row.b.toFixed(1)}{suffix}</text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function DenimChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const panels: { name: string; rows: { year: string; low: number; mid: number; high: number }[] }[] = [
    {
      name: "Nordstrom",
      rows: [
        { year: "2020", low: 0, mid: 0, high: 100 },
        { year: "2021", low: 1, mid: 4, high: 94 },
        { year: "2022", low: 1, mid: 4, high: 95 },
        { year: "2023", low: 0, mid: 6, high: 94 },
        { year: "2024", low: 4, mid: 10, high: 87 },
        { year: "2025", low: 5, mid: 14, high: 82 },
        { year: "2026", low: 16, mid: 17, high: 67 },
      ],
    },
    {
      name: "Zara",
      rows: [
        { year: "2019", low: 0, mid: 7, high: 93 },
        { year: "2020", low: 2, mid: 21, high: 77 },
        { year: "2021", low: 0, mid: 24, high: 76 },
        { year: "2022", low: 19, mid: 24, high: 57 },
        { year: "2023", low: 9, mid: 40, high: 51 },
        { year: "2024", low: 10, mid: 41, high: 48 },
        { year: "2025", low: 14, mid: 36, high: 50 },
        { year: "2026", low: 20, mid: 40, high: 40 },
      ],
    },
    {
      name: "ASOS",
      rows: [
        { year: "2019", low: 0, mid: 2, high: 98 },
        { year: "2020", low: 0, mid: 9, high: 91 },
        { year: "2021", low: 3, mid: 16, high: 81 },
        { year: "2022", low: 4, mid: 9, high: 87 },
        { year: "2023", low: 17, mid: 21, high: 62 },
        { year: "2024", low: 9, mid: 23, high: 68 },
        { year: "2025", low: 21, mid: 23, high: 56 },
        { year: "2026", low: 27, mid: 17, high: 56 },
      ],
    },
  ];
  const layers = [
    { key: "low" as const, name: "Low-rise" },
    { key: "mid" as const, name: "Mid-rise" },
    { key: "high" as const, name: "High-rise" },
  ];
  return (
    <Stack gap={10}>
      <Row gap={12}>
        {layers.map((layer, i) => (
          <Text key={layer.name} size="small" tone="secondary">
            <span style={{ color: colors[i] }}>{layer.name}</span>
          </Text>
        ))}
      </Row>
      {panels.map((panel) => {
        const width = 640;
        const height = 132;
        const left = 36;
        const top = 8;
        const bottom = 22;
        const plotH = height - top - bottom;
        const slot = (width - left - 8) / 8;
        const barW = slot * 0.62;
        const yAt = (pct: number) => top + plotH - (pct / 100) * plotH;
        const x0 = panel.rows.length === 8 ? 0 : 1;
        return (
          <Stack key={panel.name} gap={2}>
            <Row gap={8} align="center">
              <Text size="small" weight="semibold">{panel.name}</Text>
              {panel.name === "Zara" ? null : <Text size="small" tone="tertiary">Multi-brand</Text>}
            </Row>
            <PlotShell tip={hover} onLeave={() => setHover(null)}>
              <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={`${panel.name} jeans rise mix`}>
              {[0, 50, 100].map((tick) => (
                <g key={tick}>
                  <line x1={left} x2={width - 8} y1={yAt(tick)} y2={yAt(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.6} />
                  <text x={left - 6} y={yAt(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{tick}%</text>
                </g>
              ))}
              {panel.rows.map((row, i) => {
                const x = left + (i + x0) * slot + (slot - barW) / 2;
                let acc = 0;
                return (
                  <g
                    key={row.year}
                    onMouseEnter={() => setHover(`${panel.name} ${row.year}: low ${row.low}%, mid ${row.mid}%, high ${row.high}%`)}
                    onMouseLeave={() => setHover(null)}
                  >
                    {layers.map((layer, li) => {
                      const v = row[layer.key];
                      const y1 = yAt(acc + v);
                      const y0 = yAt(acc);
                      acc += v;
                      return (
                        <g key={layer.key}>
                          <rect x={x} y={y1} width={barW} height={Math.max(y0 - y1, 0)} fill={colors[li]} />
                          {v >= 14 ? (
                            <text x={x + barW / 2} y={(y0 + y1) / 2 + 3} textAnchor="middle" fill={theme.text.primary} fontSize={9} fontWeight={600}>
                              {v}%
                            </text>
                          ) : null}
                        </g>
                      );
                    })}
                    <text x={x + barW / 2} y={height - 6} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{row.year}</text>
                  </g>
                );
              })}
            </svg>
            </PlotShell>
          </Stack>
        );
      })}
    </Stack>
  );
}

function GoingOutChart() {
  const years = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
  return (
    <div className={styles.pairCharts}>
      <Stack gap={8}>
        <Text size="small" weight="semibold">Tops with going-out details</Text>
        <HoverLines
          categories={years}
          yMin={0}
          yMax={60}
          ticks={[0, 20, 40, 60]}
          suffix="%"
          dots
          endLabels
          width={380}
          height={260}
          formatEnd={(_name, value) => `${value.toFixed(0)}%`}
          series={[
            { name: "Nordstrom", data: [null, 12, 10, 4, 6, 8, 27, 25] },
            { name: "ASOS", data: [null, 15, 14, 18, null, 22, 22, 29] },
            { name: "Zara", data: [29, 17, 29, 30, 50, 34, 30, 33], dash: "5 4" },
          ]}
        />
      </Stack>
      <Stack gap={8}>
        <Text size="small" weight="semibold">Basic tops (tees, tanks, sweatshirts, sweaters)</Text>
        <HoverLines
          categories={years}
          yMin={0}
          yMax={60}
          ticks={[0, 20, 40, 60]}
          suffix="%"
          dots
          endLabels
          width={380}
          height={260}
          formatEnd={(_name, value) => `${value.toFixed(0)}%`}
          series={[
            { name: "Nordstrom", data: [null, 52, 52, 53, 57, 45, 38, 25] },
            { name: "ASOS", data: [null, 40, 39, 42, null, 42, 44, 32] },
          ]}
        />
      </Stack>
    </div>
  );
}

function PinterestChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const groups = [
    { name: "Searches", color: colors[0], items: [
      { term: "2010s fashion", pct: 125 },
      { term: "Fashionista outfits", pct: 80 },
      { term: "Kitten heels with tights", pct: 50 },
    ] },
    { name: "Saves", color: colors[1], items: [
      { term: "Fashion style blogger", pct: 150 },
      { term: "Beaded fringe skirt", pct: 90 },
      { term: "Fashion accessory stack", pct: 45 },
    ] },
    { name: "Outbound clicks", color: colors[2], items: [
      { term: "Chunky layered necklace", pct: 130 },
      { term: "Maxi slip skirt", pct: 130 },
      { term: "Mixed print outfit", pct: 105 },
    ] },
  ];
  const width = 640;
  const left = 190;
  const right = 58;
  const plotW = width - left - right;
  const max = 150;
  let y = 8;
  const blocks = groups.map((group) => {
    const start = y;
    y += 18;
    const rows = group.items.map((item) => {
      const rowY = y;
      y += 26;
      return { ...item, y: rowY };
    });
    y += 8;
    return { ...group, start, rows };
  });
  const height = y + 4;
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {blocks.map((group) => (
          <g key={group.name}>
            <text x={8} y={group.start + 12} fill={theme.text.secondary} fontSize={11} fontWeight={600}>{group.name.toUpperCase()}</text>
            {group.rows.map((row) => {
              const w = (row.pct / max) * plotW;
              return (
                <g key={row.term} onMouseEnter={() => setHover(`${group.name}: ${row.term} +${row.pct}%`)} onMouseLeave={() => setHover(null)}>
                  <text x={left - 8} y={row.y + 16} textAnchor="end" fill={theme.text.primary} fontSize={12}>{row.term}</text>
                  <rect x={left} y={row.y + 4} width={w} height={16} fill={group.color} />
                  <text x={left + w + 6} y={row.y + 16} fill={theme.text.primary} fontSize={12} fontWeight={600}>+{row.pct}%</text>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function GroceryChart({ compact = false }: { compact?: boolean }) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const panels = [
    { title: "Spend per transaction", inStore: 78.88, online: 113.58, inLabel: "$78.88 in-store", onLabel: "$113.58 online", max: 130 },
    { title: "Items per transaction", inStore: 26.6, online: 38.3, inLabel: "26.6 in-store", onLabel: "38.3 online", max: 46 },
  ];
  return (
    <Stack gap={10}>
      <Text size="small" weight="semibold">Basket size</Text>
      {panels.map((panel) => {
        const width = compact ? 380 : 640;
        const left = 8;
        const plotW = compact ? 248 : 520;
        return (
          <Stack key={panel.title} gap={4}>
            <Text size="small" weight="semibold">{panel.title}</Text>
            <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} 64`} width="100%" role="img">
              <g onMouseEnter={() => setHover(`${panel.title}: ${panel.inLabel}`)} onMouseLeave={() => setHover(null)}>
                <rect x={left} y={8} width={(panel.inStore / panel.max) * plotW} height={18} fill={colors[1]} />
                <text x={left + (panel.inStore / panel.max) * plotW + 6} y={21} fill={theme.text.primary} fontSize={12}>{panel.inLabel}</text>
              </g>
              <g onMouseEnter={() => setHover(`${panel.title}: ${panel.onLabel}, +44%`)} onMouseLeave={() => setHover(null)}>
                <rect x={left} y={34} width={(panel.online / panel.max) * plotW} height={18} fill={colors[0]} />
                <text x={left + 8} y={47} fill={theme.text.primary} fontSize={12} fontWeight={600}>+44%</text>
                <text x={left + (panel.online / panel.max) * plotW + 6} y={47} fill={theme.text.primary} fontSize={12}>{panel.onLabel}</text>
              </g>
            </svg>
            </PlotShell>
          </Stack>
        );
      })}
    </Stack>
  );
}

function ImpulseChart({ compact = false }: { compact?: boolean }) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const rows = [
    { name: "Grain-based desserts", v: -1.29 },
    { name: "Candy", v: -0.65 },
    { name: "Cold or frozen desserts", v: -0.52 },
  ];
  const width = compact ? 380 : 640;
  const left = compact ? 138 : 190;
  const right = compact ? 16 : 24;
  const min = -1.5;
  const max = 0;
  const plotW = width - left - right;
  const x = (v: number) => left + ((v - min) / (max - min)) * plotW;
  const zero = x(0);
  const rowH = 36;
  const height = rows.length * rowH + 28;
  const color = chartColors()[0];
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[-1.5, -1, -0.5, 0].map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} x2={x(tick)} y1={4} y2={rows.length * rowH} stroke={theme.stroke.tertiary} strokeWidth={tick === 0 ? 1.1 : 0.5} />
            <text x={x(tick)} y={height - 6} textAnchor="middle" fill={theme.text.tertiary} fontSize={11}>
              {tick === 0 ? "$0" : `-$${Math.abs(tick).toFixed(2)}`}
            </text>
          </g>
        ))}
        {rows.map((row, i) => {
          const y = i * rowH;
          const barX = x(row.v);
          return (
            <g key={row.name} onMouseEnter={() => setHover(`${row.name}: -$${Math.abs(row.v).toFixed(2)}`)} onMouseLeave={() => setHover(null)}>
              <text x={left - 8} y={y + 22} textAnchor="end" fill={theme.text.primary} fontSize={12}>{row.name}</text>
              <rect x={barX} y={y + 8} width={zero - barX} height={18} fill={color} />
              <text x={barX + 6} y={y + 21} fill={theme.text.primary} fontSize={12} fontWeight={600}>−${Math.abs(row.v).toFixed(2)}</text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function EnergyWaterfall() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const items = [
    { name: "Alani Nu", v: 63.7 },
    { name: "Bloom", v: 59.5 },
    { name: "Ghost", v: 26.8 },
    { name: "Red Bull", v: 19.1 },
    { name: "Monster portfolio", v: 0 },
    { name: "Celsius", v: -23.2 },
    { name: "All remaining brands", v: 0.2 },
  ];
  const total = 146.1;
  const colors = chartColors();
  const width = 640;
  const height = 300;
  const left = 36;
  const top = 22;
  const bottom = 52;
  const maxY = 200;
  const plotH = height - top - bottom;
  const y = (v: number) => top + (1 - v / maxY) * plotH;
  const slot = (width - left - 8) / (items.length + 1);
  const barW = slot * 0.62;
  let run = 0;
  const bars = items.map((item, i) => {
    const start = run;
    run += item.v;
    return { ...item, start, end: run, i };
  });
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 50, 100, 150, 200].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
            <text x={left - 6} y={y(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{tick}</text>
          </g>
        ))}
        {bars.map((bar) => {
          const x = left + bar.i * slot + (slot - barW) / 2;
          const topV = Math.max(bar.start, bar.end);
          const botV = Math.min(bar.start, bar.end);
          const fill = bar.v < 0 ? colors[3] : colors[0];
          const label = `${bar.v > 0 ? "+" : ""}${bar.v.toFixed(1)}`;
          return (
            <g key={bar.name} onMouseEnter={() => setHover(`${bar.name}: ${label} million units`)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={y(topV)} width={barW} height={Math.max(y(botV) - y(topV), bar.v === 0 ? 2 : 1)} fill={fill} />
              <text x={x + barW / 2} y={y(topV) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={10} fontWeight={600}>{label}</text>
              <text x={x + barW / 2} y={height - 28} textAnchor="middle" fill={theme.text.tertiary} fontSize={9}>{bar.name.split(" ")[0]}</text>
              <text x={x + barW / 2} y={height - 16} textAnchor="middle" fill={theme.text.tertiary} fontSize={9}>{bar.name.split(" ").slice(1).join(" ")}</text>
              {bar.i < bars.length - 1 ? (
                <line
                  x1={x + barW}
                  x2={left + (bar.i + 1) * slot + (slot - barW) / 2}
                  y1={y(bar.end)}
                  y2={y(bar.end)}
                  stroke={theme.stroke.secondary}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              ) : (
                <line
                  x1={x + barW}
                  x2={left + items.length * slot + (slot - barW) / 2}
                  y1={y(bar.end)}
                  y2={y(bar.end)}
                  stroke={theme.stroke.secondary}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
              )}
            </g>
          );
        })}
        <g onMouseEnter={() => setHover(`Total category: +${total.toFixed(1)} million units`)} onMouseLeave={() => setHover(null)}>
          <rect x={left + items.length * slot + (slot - barW) / 2} y={y(total)} width={barW} height={y(0) - y(total)} fill={colors[1]} />
          <text x={left + items.length * slot + slot / 2} y={y(total) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={10} fontWeight={600}>+{total.toFixed(1)}</text>
          <text x={left + items.length * slot + slot / 2} y={height - 28} textAnchor="middle" fill={theme.text.tertiary} fontSize={9}>Total</text>
          <text x={left + items.length * slot + slot / 2} y={height - 16} textAnchor="middle" fill={theme.text.tertiary} fontSize={9}>category</text>
        </g>
      </svg>
      </PlotShell>
    </Stack>
  );
}

function EnergyShareChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const snaps = [
    { t: 0, label: "Dec 2018", m: 42.1, rb: 34.0, cel: 0, ala: 0, gho: 0, blo: 0 },
    { t: 12, label: "Dec 2019", m: 40.2, rb: 33.1, cel: 0.5, ala: 0, gho: 0, blo: 0 },
    { t: 24, label: "Dec 2020", m: 38.6, rb: 35.5, cel: 0.7, ala: 0, gho: 0, blo: 0 },
    { t: 37, label: "Jan 2022", m: 36.6, rb: 36.1, cel: 2.1, ala: 1.0, gho: 0, blo: 0 },
    { t: 48, label: "Dec 2022", m: 36.4, rb: 35.1, cel: 4.2, ala: 1.7, gho: 1.7, blo: 0 },
    { t: 60, label: "Dec 2023", m: 35.0, rb: 33.4, cel: 8.8, ala: 2.5, gho: 2.6, blo: 0 },
    { t: 73, label: "Jan 2025", m: 35.0, rb: 34.7, cel: 8.8, ala: 4.0, gho: 2.7, blo: 0 },
    { t: 83, label: "Nov 2025", m: 34.3, rb: 32.6, cel: 9.2, ala: 6.1, gho: 2.9, blo: 1.4 },
    { t: 95, label: "Nov 2026", m: 30.8, rb: 30.7, cel: 8.1, ala: 9.3, gho: 4.0, blo: 4.4 },
  ];
  const keys = ["m", "rb", "cel", "ala", "gho", "blo"] as const;
  const names = ["Monster portfolio", "Red Bull", "Celsius", "Alani Nu", "Ghost", "Bloom"];
  const width = 640;
  const height = 320;
  const left = 36;
  const right = 150;
  const top = 12;
  const bottom = 28;
  const plotH = height - top - bottom;
  const x = (t: number) => left + (t / 95) * (width - left - right);
  const y = (v: number) => top + (1 - v / 100) * plotH;
  const cum = snaps.map((s) => {
    let acc = 0;
    const out = [0];
    keys.forEach((k) => {
      acc += s[k];
      out.push(acc);
    });
    out.push(100);
    return out;
  });
  const band = (b: number) => {
    const topPts = snaps.map((s, i) => `${x(s.t).toFixed(1)},${y(cum[i][b + 1]).toFixed(1)}`);
    const botPts = snaps.map((s, i) => `${x(s.t).toFixed(1)},${y(cum[i][b]).toFixed(1)}`).reverse();
    return `M${topPts.join(" L")} L${botPts.join(" L")} Z`;
  };
  const last = snaps[snaps.length - 1];
  const other = 100 - keys.reduce((sum, k) => sum + last[k], 0);
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
            <text x={left - 6} y={y(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{tick}%</text>
          </g>
        ))}
        <path d={band(6)} fill={theme.fill.tertiary} />
        {keys.map((k, b) => (
          <path key={k} d={band(b)} fill={colors[b % colors.length]} />
        ))}
        {[2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((yr) => (
          <text key={yr} x={x((yr - 2019) * 12)} y={height - 8} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{yr}</text>
        ))}
        {snaps.map((s) => (
          <rect
            key={s.label}
            x={x(s.t) - 6}
            y={top}
            width={12}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHover(`${s.label} · Monster: ${s.m}% · Red Bull: ${s.rb}% · Celsius: ${s.cel}% · Alani Nu: ${s.ala}% · Ghost: ${s.gho}% · Bloom: ${s.blo}%`)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
        {(() => {
          const bands = [
            { label: `All other ${other.toFixed(1)}%`, mid: (cum[cum.length - 1][6] + 100) / 2, color: theme.text.secondary },
            { label: `Bloom ${last.blo.toFixed(1)}%`, mid: (cum[cum.length - 1][5] + cum[cum.length - 1][6]) / 2, color: colors[5] },
            { label: `Ghost ${last.gho.toFixed(1)}%`, mid: (cum[cum.length - 1][4] + cum[cum.length - 1][5]) / 2, color: colors[4] },
            { label: `Alani Nu ${last.ala.toFixed(1)}%`, mid: (cum[cum.length - 1][3] + cum[cum.length - 1][4]) / 2, color: colors[3] },
            { label: `Celsius ${last.cel.toFixed(1)}%`, mid: (cum[cum.length - 1][2] + cum[cum.length - 1][3]) / 2, color: colors[2] },
            { label: `Red Bull ${last.rb.toFixed(1)}%`, mid: (cum[cum.length - 1][1] + cum[cum.length - 1][2]) / 2, color: colors[1] },
            { label: `Monster portfolio ${last.m.toFixed(1)}%`, mid: cum[cum.length - 1][1] / 2, color: colors[0] },
          ];
          const placed = bands.map((band) => ({ ...band, y: y(band.mid) }));
          for (let i = 1; i < placed.length; i++) {
            if (placed[i].y - placed[i - 1].y < 14) placed[i].y = placed[i - 1].y + 14;
          }
          return placed.map((band) => (
            <text key={band.label} x={width - right + 8} y={band.y + 4} fill={band.color} fontSize={11} fontWeight={600}>
              {band.label}
            </text>
          ));
        })()}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function monthLabels(startYear: number, startMonth: number, count: number) {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return Array.from({ length: count }, (_, i) => {
    const m = startMonth - 1 + i;
    return `${names[m % 12]} ${String(startYear + Math.floor(m / 12)).slice(2)}`;
  });
}

function CocoaChart() {
  const cocoa = [100.0, 103.4, 99.7, 99.6, 95.8, 94.2, 90.8, 92.0, 90.0, 90.9, 96.5, 99.5, 102.9, 104.8, 108.0, 114.4, 117.8, 126.6, 135.6, 139.2, 147.1, 149.6, 166.0, 172.4, 180.1, 228.6, 295.8, 399.8, 314.8, 339.6, 290.4, 275.3, 260.3, 266.8, 321.0, 422.0, 434.1, 396.9, 327.5, 329.6, 364.8, 340.5, 298.8, 308.2, 284.0, 241.3, 226.6, 235.7, 203.4, 145.4, 131.4, 137.5, 167.9, 178.1, 227.7, 242.8, 239.0, 232.7, 216.2];
  const lag = [85.2, 95.2, 99.6, 92.9, 95.6, 97.5, 97.0, 96.6, 100.2, 95.9, 97.6, 95.9, 94.4, 100.4, 103.5, 104.3, 97.5, 96.4, 100.0, 103.4, 99.7, 99.6, 95.8, 94.2, 90.8, 92.0, 90.0, 90.9, 96.5, 99.5, 102.9, 104.8, 108.0, 114.4, 117.8, 126.6, 135.6, 139.2, 147.1, 149.6, 166.0, 172.4, 180.1, 228.6, 295.8, 399.8, 314.8, 339.6, 290.4, 275.3, 260.3, 266.8, 321.0, 422.0, 434.1, 396.9, 327.5, 329.6, 364.8];
  const candy: (number | null)[] = [100.0, 101.2, 102.2, 101.3, 101.1, 101.8, 103.9, 105.9, 108.0, 108.9, 109.2, 110.3, 112.2, 112.0, 112.0, 112.4, 112.8, 115.2, 115.4, 115.8, 116.1, 115.3, 116.0, 116.4, 117.5, 118.4, 117.0, 116.9, 116.7, 116.6, 117.0, 117.4, 116.5, 118.3, 119.7, 120.7, 123.9, 123.2, 123.2, 124.2, 124.2, 126.0, 125.8, 127.0, 127.9, null, 131.9, 132.8, 133.1, 137.5, 136.2, 133.7, 135.8, 138.0, 137.9, 137.3, 137.7, 138.8, 138.5];
  return (
    <HoverLines
      categories={monthLabels(2022, 1, cocoa.length).map((label, i) => (i % 12 === 0 ? `20${label.slice(-2)}` : label))}
      yMin={0}
      yMax={450}
      ticks={[0, 100, 200, 300, 400]}
      labelIndexes={[0, 12, 24, 36, 48]}
      endLabels
      endPad={118}
      showLegend={false}
      formatEnd={(name, value) => `${name === "Cocoa, lagged 18 months" ? "Lagged cocoa" : name} ${Math.round(value)}`}
      series={[
        { name: "Cocoa", data: cocoa },
        { name: "Cocoa, lagged 18 months", data: lag, dash: "5 4" },
        { name: "Candy CPI", data: candy, connectGaps: true },
      ]}
    />
  );
}

function BeefChart() {
  const gap: (number | null)[] = [0.335, 0.362, 0.303, 0.258, 0.351, 0.464, 0.565, 0.538, 0.522, 0.547, 0.508, 0.516, 0.568, 0.523, 0.515, 0.492, 0.609, 0.635, 0.629, 0.853, 0.847, 0.667, 0.729, 0.613, 0.738, 0.696, 0.677, 0.761, 0.730, 0.761, 0.825, 0.859, 0.921, 0.893, 0.872, 0.749, 0.827, 0.852, 0.925, 0.894, 1.113, 1.388, 1.043, 0.901, 0.774, 0.718, 0.615, 0.658, 0.705, 0.748, 0.751, 0.690, 0.730, 1.004, 0.888, 0.932, 0.987, 1.130, 1.098, 0.879, 0.828, 0.815, 0.887, 0.820, 0.484, 0.321, 0.285, 0.231, 0.116, 0.166, 0.433, 0.452, 0.476, 0.413, 0.489, 0.385, 0.724, 0.835, 0.961, 0.897, 0.880, 1.004, 1.293, 1.128, 0.944, 1.027, 1.026, 1.175, 1.030, 1.426, 1.551, 1.625, 1.696, 1.551, 1.617, 1.501, 1.576, 1.546, 1.630, 1.621, 1.765, 1.881, 2.050, 2.106, 2.151, null, 2.390, 2.534, 2.587, 2.597, 2.529, 2.731, 2.574, 2.644, 2.732, 2.750, 2.589, 2.656, 2.740];
  return (
    <HoverLines
      categories={monthLabels(2017, 1, gap.length).map((label, i) => (i % 12 === 0 ? `'${label.slice(-2)}` : label))}
      yMin={0}
      yMax={3}
      ticks={[0, 1, 2, 3]}
      prefix="$"
      labelIndexes={[0, 12, 24, 36, 48, 60, 72, 84, 96, 108]}
      showLegend={false}
      marks={[
        { index: 0, label: "$0.34", dy: -10 },
        { index: 70, label: "$0.43", dx: 12, dy: -16, anchor: "middle", leader: true },
        { index: gap.length - 1, label: "$2.74", dy: -10 },
      ]}
      series={[{ name: "Ground beef minus chicken breast", data: gap }]}
    />
  );
}

const OVERLAY_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function overlayAxisLabel(date: string) {
  return `${OVERLAY_MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(2, 4)}`;
}

function OverlayChart() {
  const theme = useHostTheme();
  const labelIndexes = OVERLAY_DATES.flatMap((date, i) => {
    if (i === 0) return [i];
    const yearStart = date.slice(5, 7) === "01" && OVERLAY_DATES[i - 1].slice(0, 4) !== date.slice(0, 4);
    return yearStart && ["2024", "2025", "2026"].includes(date.slice(0, 4)) ? [i] : [];
  });
  return (
    <HoverLines
      categories={OVERLAY_DATES.map(overlayAxisLabel)}
      yMin={0}
      yMax={1000}
      ticks={[0, 250, 500, 750, 1000]}
      labelIndexes={labelIndexes}
      times={OVERLAY_DATES.map((date) => Date.parse(date))}
      hoverFromIndex
      endLabels
      series={[
        { name: "AI Data Center Buildout", data: OVERLAY_DC },
        { name: "Urban Educated", data: OVERLAY_URBAN },
        { name: "Modern Yuppie", data: OVERLAY_YUPPIE },
        { name: "SPY", data: OVERLAY_SPY, dash: "1 5", color: theme.text.tertiary },
      ]}
    />
  );
}

function ReturnsChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const cols = [
    { label: "Maturing leases", ev: 15, rest: 85, evLabel: "~15%", restLabel: "~85%" },
    { label: "Vehicles returned", ev: 30, rest: 70, evLabel: "30%+", restLabel: "<70%" },
  ];
  const width = 520;
  const height = 260;
  const top = 16;
  const bottom = 36;
  const left = 48;
  const plotH = height - top - bottom;
  const y = (v: number) => top + (1 - v / 100) * plotH;
  const barLabel = "#0b1220";
  return (
    <Stack gap={6}>
      <Row gap={12}>
        <Text size="small" tone="secondary"><span style={{ color: colors[0] }}>EV</span></Text>
        <Text size="small" tone="secondary"><span style={{ color: colors[1] }}>Non-EV</span></Text>
      </Row>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - 12} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.secondary} strokeWidth={0.7} />
            <text x={left - 8} y={y(tick) + 4} textAnchor="end" fill={theme.text.secondary} fontSize={11}>{tick}%</text>
          </g>
        ))}
        {cols.map((col, i) => {
          const x = 120 + i * 180;
          return (
            <g key={col.label} onMouseEnter={() => setHover(`${col.label}: EV ${col.evLabel}, non-EV ${col.restLabel}`)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={y(col.ev)} width={72} height={y(0) - y(col.ev)} fill={colors[0]} />
              <rect x={x} y={y(100)} width={72} height={y(col.ev) - y(100)} fill={colors[1]} />
              <text x={x + 36} y={(y(0) + y(col.ev)) / 2 + 4} textAnchor="middle" fill={barLabel} fontSize={13} fontWeight={700}>{col.evLabel}</text>
              <text x={x + 36} y={(y(col.ev) + y(100)) / 2 + 4} textAnchor="middle" fill={barLabel} fontSize={13} fontWeight={700}>{col.restLabel}</text>
              <text x={x + 36} y={height - 12} textAnchor="middle" fill={theme.text.secondary} fontSize={11}>{col.label}</text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function LabeledBars({
  rows,
  max,
  prefix = "",
  suffix = "",
}: {
  rows: { label: string; sub?: string; value: number }[];
  max: number;
  prefix?: string;
  suffix?: string;
}) {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const width = 640;
  const height = 260;
  const left = 36;
  const top = 18;
  const bottom = 42;
  const plotH = height - top - bottom;
  const slot = (width - left - 8) / rows.length;
  const barW = slot * 0.52;
  const y = (v: number) => top + (1 - v / max) * plotH;
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const tick = max * f;
          return (
            <g key={f}>
              <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
              <text x={left - 6} y={y(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{prefix}{Number.isInteger(tick) ? tick : tick.toFixed(0)}{suffix}</text>
            </g>
          );
        })}
        {rows.map((row, i) => {
          const x = left + i * slot + (slot - barW) / 2;
          return (
            <g key={row.label} onMouseEnter={() => setHover(`${row.label}: ${prefix}${row.value}${suffix}`)} onMouseLeave={() => setHover(null)}>
              <rect x={x} y={y(row.value)} width={barW} height={y(0) - y(row.value)} fill={rows.some((item) => item.label === "Geriatric") && row.label !== "Geriatric" ? colors[1] : colors[0]} />
              <text x={x + barW / 2} y={y(row.value) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={12} fontWeight={600}>{prefix}{row.value}{suffix}</text>
              <text x={x + barW / 2} y={height - 22} textAnchor="middle" fill={theme.text.secondary} fontSize={11}>{row.label}</text>
              {row.sub ? <text x={x + barW / 2} y={height - 8} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{row.sub}</text> : null}
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function MarginsChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const groups = [
    { q: "Q1", y25: 30.3, y26: 31.8, bps: "+150 bps" },
    { q: "Q2", y25: 24.2, y26: 32.5, bps: "+830 bps" },
    { q: "Q3", y25: 21.8, y26: 35.8, bps: "+1,400 bps" },
  ];
  const width = 560;
  const height = 250;
  const left = 36;
  const top = 18;
  const bottom = 42;
  const plotH = height - top - bottom;
  const y = (v: number) => top + (1 - v / 40) * plotH;
  return (
    <Stack gap={6}>
      <Row gap={12}>
        <Text size="small" tone="secondary"><span style={{ color: colors[1] }}>2025</span></Text>
        <Text size="small" tone="secondary"><span style={{ color: colors[0] }}>2026</span></Text>
      </Row>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
          {[0, 10, 20, 30, 40].map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
              <text x={left - 6} y={y(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{tick}%</text>
            </g>
          ))}
          {groups.map((g, i) => {
            const base = 90 + i * 150;
            return (
              <g key={g.q} onMouseEnter={() => setHover(`${g.q}: 2025 ${g.y25}%, 2026 ${g.y26}%`)} onMouseLeave={() => setHover(null)}>
                <rect x={base} y={y(g.y25)} width={42} height={y(0) - y(g.y25)} fill={colors[1]} />
                <rect x={base + 50} y={y(g.y26)} width={42} height={y(0) - y(g.y26)} fill={colors[0]} />
                <text x={base + 21} y={y(g.y25) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={11} fontWeight={600}>{g.y25}%</text>
                <text x={base + 71} y={y(g.y26) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={11} fontWeight={600}>{g.y26}%</text>
                <text x={base + 46} y={height - 22} textAnchor="middle" fill={theme.text.secondary} fontSize={11}>{g.q}</text>
                <text x={base + 46} y={height - 8} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{g.bps}</text>
              </g>
            );
          })}
        </svg>
      </PlotShell>
    </Stack>
  );
}

function VikingChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const cols = [
    { label: "2026 season", sub: "as of Nov 2, 2025", total: 100, sold: 62, unsold: 38, pct: "62% sold" },
    { label: "2027 season", sub: "as of Nov 8, 2026", total: 113, sold: 63.3, unsold: 49.7, pct: "56% sold" },
  ];
  const width = 520;
  const height = 280;
  const top = 28;
  const bottom = 48;
  const left = 44;
  const plotH = height - top - bottom;
  const y = (v: number) => top + (1 - v / 120) * plotH;
  const barLabel = "#0b1220";
  return (
    <Stack gap={6}>
      <Row gap={14}>
        <Text size="small" tone="secondary"><span style={{ color: colors[0] }}>Sold</span></Text>
        <Text size="small" tone="secondary"><span style={{ color: colors[3] ?? colors[1] }}>Unsold</span></Text>
      </Row>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
          {[0, 25, 50, 75, 100].map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width - 12} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.secondary} strokeWidth={0.7} />
              <text x={left - 8} y={y(tick) + 4} textAnchor="end" fill={theme.text.secondary} fontSize={11}>{tick}</text>
            </g>
          ))}
          {cols.map((col, i) => {
            const x = 130 + i * 200;
            return (
              <g key={col.label} onMouseEnter={() => setHover(`${col.label}: sold ${col.sold}, unsold ${col.unsold}`)} onMouseLeave={() => setHover(null)}>
                <text x={x + 48} y={y(col.total) - 8} textAnchor="middle" fill={theme.text.primary} fontSize={12} fontWeight={600}>Capacity {col.total}</text>
                <rect x={x} y={y(col.total)} width={96} height={y(col.sold) - y(col.total)} fill={colors[3] ?? colors[1]} />
                <rect x={x} y={y(col.sold)} width={96} height={y(0) - y(col.sold)} fill={colors[0]} />
                <text x={x + 48} y={(y(col.total) + y(col.sold)) / 2 + 4} textAnchor="middle" fill={barLabel} fontSize={13} fontWeight={700}>Unsold {col.unsold}</text>
                <text x={x + 48} y={(y(col.sold) + y(0)) / 2} textAnchor="middle" fill={barLabel} fontSize={13} fontWeight={700}>Sold {col.sold}</text>
                <text x={x + 48} y={(y(col.sold) + y(0)) / 2 + 16} textAnchor="middle" fill={barLabel} fontSize={12} fontWeight={600}>{col.pct}</text>
                <text x={x + 48} y={height - 24} textAnchor="middle" fill={theme.text.secondary} fontSize={11}>{col.label}</text>
                <text x={x + 48} y={height - 10} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{col.sub}</text>
              </g>
            );
          })}
        </svg>
      </PlotShell>
    </Stack>
  );
}

function RollsChart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const colors = chartColors();
  const groups = [
    { label: "13 weeks ending June", prior: 15.5, current: 19.2, note: "+370 bps YoY" },
    { label: "13 weeks ending September", prior: 19.6, current: 22.3, note: "+270 bps YoY" },
  ];
  const width = 560;
  const height = 250;
  const left = 36;
  const top = 16;
  const bottom = 48;
  const plotH = height - top - bottom;
  const y = (v: number) => top + (1 - v / 25) * plotH;
  return (
    <Stack gap={6}>
      <Row gap={12}>
        <Text size="small" tone="secondary"><span style={{ color: colors[1] }}>2025</span></Text>
        <Text size="small" tone="secondary"><span style={{ color: colors[0] }}>2026</span></Text>
      </Row>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img">
        {[0, 5, 10, 15, 20, 25].map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - 8} y1={y(tick)} y2={y(tick)} stroke={theme.stroke.tertiary} strokeWidth={0.5} />
            <text x={left - 6} y={y(tick) + 4} textAnchor="end" fill={theme.text.tertiary} fontSize={10}>{tick}%</text>
          </g>
        ))}
        {groups.map((g, i) => {
          const base = 110 + i * 220;
          return (
            <g key={g.label} onMouseEnter={() => setHover(`${g.label}: 2025 ${g.prior}%, 2026 ${g.current}%`)} onMouseLeave={() => setHover(null)}>
              <rect x={base} y={y(g.prior)} width={48} height={y(0) - y(g.prior)} fill={colors[1]} />
              <rect x={base + 56} y={y(g.current)} width={48} height={y(0) - y(g.current)} fill={colors[0]} />
              <text x={base + 24} y={y(g.prior) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={11} fontWeight={600}>{g.prior}%</text>
              <text x={base + 80} y={y(g.current) - 6} textAnchor="middle" fill={theme.text.primary} fontSize={11} fontWeight={600}>{g.current}%</text>
              <text x={base + 52} y={height - 26} textAnchor="middle" fill={theme.text.secondary} fontSize={11}>{g.label}</text>
              <text x={base + 52} y={height - 12} textAnchor="middle" fill={theme.text.tertiary} fontSize={10}>{g.note}</text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function renderChart(id: string, compact = false) {
  if (id === "spending") {
    return (
      <HoverLines
        categories={DATA.spending.categories}
        yMin={0}
        yMax={6}
        ticks={[0, 2, 4, 6]}
        suffix="%"
        labelIndexes={compact ? [0, 12, 22] : [0, 6, 12, 18, 22]}
        endLabels
        endNames
        endPad={compact ? 112 : undefined}
        width={compact ? 380 : 640}
        height={compact ? 260 : 280}
        showLegend={false}
        formatEnd={(name, value) => `${name} ${value.toFixed(1)}%`}
        series={[
          { name: "Lower", data: DATA.spending.lower },
          { name: "Middle", data: DATA.spending.middle },
          { name: "Higher", data: DATA.spending.higher },
        ]}
      />
    );
  }
  if (id === "wages") {
    return (
      <HoverLines
        categories={DATA.wages.categories}
        yMin={0}
        yMax={6}
        ticks={[0, 2, 4, 6]}
        suffix="%"
        labelIndexes={compact ? [0, 12, 22] : [0, 6, 12, 18, 22]}
        endLabels
        endNames
        endPad={compact ? 112 : undefined}
        width={compact ? 380 : 640}
        height={compact ? 260 : 280}
        showLegend={false}
        formatEnd={(name, value) => `${name} ${value.toFixed(1)}%`}
        series={[
          { name: "Lower", data: DATA.wages.lower },
          { name: "Middle", data: DATA.wages.middle },
          { name: "Higher", data: DATA.wages.higher },
        ]}
      />
    );
  }
  if (id === "canaries") {
    return (
      <HoverLines
        categories={DATA.canaries.categories}
        yMin={-5}
        yMax={15}
        ticks={[-5, 0, 5, 10, 15]}
        suffix="%"
        labelEvery={12}
        endLabels
        endNames
        stackEndLabels
        endPad={118}
        showLegend={false}
        series={[
          { name: "Most exposed", data: DATA.canaries.most },
          { name: "Least exposed", data: DATA.canaries.least },
        ]}
      />
    );
  }
  if (id === "categories") {
    return (
      <GroupedHBars
        max={18}
        rows={[
          { label: "Non-store retailers", a: 17.4, b: 8.4, aName: "Lower income", bName: "Higher income" },
          { label: "Lodging", a: 5.7, b: 2.4, aName: "Lower income", bName: "Higher income" },
          { label: "Miscellaneous stores", a: 9.2, b: 6.8, aName: "Lower income", bName: "Higher income" },
          { label: "Restaurants", a: 4.3, b: 2.5, aName: "Lower income", bName: "Higher income" },
          { label: "Durables", a: 2.1, b: 0.7, aName: "Lower income", bName: "Higher income" },
          { label: "Clothing", a: 4.0, b: 4.6, aName: "Lower income", bName: "Higher income" },
          { label: "General merchandise", a: 6.3, b: 7.0, aName: "Lower income", bName: "Higher income" },
          { label: "Airlines", a: 6.8, b: 10.4, aName: "Lower income", bName: "Higher income" },
        ]}
      />
    );
  }
  if (id === "overlay") return <OverlayChart />;
  if (id === "denim") return <DenimChart />;
  if (id === "goingout") return <GoingOutChart />;
  if (id === "shoes") {
    return (
      <HoverLines
        categories={["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"]}
        yMin={0}
        yMax={80}
        ticks={[0, 20, 40, 60, 80]}
        suffix="%"
        dots
        endLabels
        formatEnd={(_name, value) => `${value.toFixed(0)}%`}
        series={[
          { name: "ASOS", data: [33, 30, 27, 19, 16, 21, 43, 50], colorIndex: 1 },
          { name: "Zara", data: [43, 25, 31, 52, 45, 40, 58, 66], dash: "5 4", colorIndex: 2 },
        ]}
      />
    );
  }
  if (id === "pinterest") return <PinterestChart />;
  if (id === "realreal") {
    return (
      <HBars
        max={40}
        suffix="%"
        compact={compact}
        rows={[
          { label: "Trusts & estates units", value: 35, display: "+35%", hi: true },
          { label: "Gross merchandise value", value: 23, display: "+23%", hi: false },
          { label: "Revenue", value: 19, display: "+19%", hi: false },
          { label: "Orders", value: 15, display: "+15%", hi: false },
          { label: "Active buyers (TTM)", value: 13, display: "+13%", hi: false },
        ]}
      />
    );
  }
  if (id === "durables") {
    const labelIndexes = DATA.durablesCats.flatMap((label, i) => (label.endsWith("Q1") && Number(label.slice(0, 4)) % 5 === 0 ? [i] : []));
    return (
      <HoverLines
        categories={DATA.durablesCats.map((label) => `'${label.slice(2, 4)}`)}
        yMin={0}
        yMax={4}
        ticks={[0, 1, 2, 3, 4]}
        prefix="$"
        suffix="T"
        labelIndexes={labelIndexes}
        endLabels
        stackEndLabels={compact}
        endPad={compact ? 112 : 156}
        showLegend={false}
        width={compact ? 380 : 640}
        height={compact ? 280 : 280}
        formatEnd={(name, value) => `${name} $${value.toFixed(2)}T`}
        series={DATA.durables.map((s) => ({ name: s.name, data: s.values }))}
      />
    );
  }
  if (id === "glp1") return <Glp1Chart />;
  if (id === "grocery") return <GroceryChart compact={compact} />;
  if (id === "impulse") return <ImpulseChart compact={compact} />;
  if (id === "beef") return <BeefChart />;
  if (id === "frozen") {
    return (
      <HBars
        max={200}
        suffix="%"
        rows={[
          { label: "Chicken fingers", value: 187 },
          { label: "Crispy chicken", value: 107 },
          { label: "Pork dumplings", value: 50 },
          { label: "Bulgogi chicken", value: 41 },
          { label: "Chicken dumplings", value: 28 },
          { label: "Nachos", value: 24 },
          { label: "Curry chicken", value: 22 },
          { label: "Vegetable dumplings", value: 20 },
          { label: "Naan", value: 17 },
        ]}
      />
    );
  }
  if (id === "rolls") return <RollsChart />;
  if (id === "energyunits") return <EnergyWaterfall />;
  if (id === "energyshare") return <EnergyShareChart />;
  if (id === "cocoa") return <CocoaChart />;
  if (id === "margins") return <MarginsChart />;
  if (id === "viking") return <VikingChart />;
  if (id === "ev") {
    return (
      <LabeledBars
        max={800}
        suffix="K"
        rows={[
          { label: "2026E", value: 301 },
          { label: "2027E", value: 589 },
          { label: "2028E", value: 656 },
        ]}
      />
    );
  }
  if (id === "returns") return <ReturnsChart />;
  if (id === "pets") {
    return (
      <HoverLines
        categories={["2019", "2020", "2021", "2022", "2023", "2024", "2025"]}
        yMin={80}
        yMax={130}
        ticks={[80, 90, 100, 110, 120, 130]}
        endLabels
        endPad={132}
        showLegend={false}
        formatEnd={(name, value) => `${name} ${value.toFixed(1)}`}
        series={[
          { name: "Ages 1-7", data: [100, 102.9, 109.6, 117.6, 120.0, 120.3, 118.5] },
          { name: "Ages 8+", data: [100, 101.6, 97.4, 98.7, 97.9, 97.2, 96.8] },
          { name: "Puppies & kittens", data: [100, 115.2, 126.2, 123.3, 114.0, 102.2, 91.9], colorIndex: 3 },
        ]}
      />
    );
  }
  if (id === "idexx") {
    return (
      <LabeledBars
        max={200}
        prefix="$"
        rows={[
          { label: "Puppies & kittens", sub: "under 1", value: 55 },
          { label: "Young", sub: "1-3 years", value: 80 },
          { label: "Adult", sub: "3-7 years", value: 100 },
          { label: "Senior", sub: "7-11 years", value: 150 },
          { label: "Geriatric", sub: "11+ years", value: 190 },
        ]}
      />
    );
  }
  return null;
}

function Glp1Chart() {
  const theme = useHostTheme();
  const [hover, setHover] = useState<string | null>(null);
  const rows: { name: string; value: number | null; label: string }[] = [
    { name: "Wearables & health tech", value: 15.2, label: "+15.2" },
    { name: "Apparel", value: 6.4, label: "+6.4" },
    { name: "Candy", value: 5.7, label: "+5.7" },
    { name: "Frozen desserts", value: 5.3, label: "+5.3" },
    { name: "Restaurants", value: null, label: "within 0.5" },
    { name: "Retail food & beverage", value: -1.9, label: "−1.9" },
  ];
  const width = 640;
  const left = 168;
  const right = 78;
  const rowH = 32;
  const top = 8;
  const min = -4;
  const max = 18;
  const plotW = width - left - right;
  const x = (v: number) => left + ((v - min) / (max - min)) * plotW;
  const zero = x(0);
  const height = top + rows.length * rowH + 22;
  const pos = theme.chart.sequence[0];
  const neg = theme.chart.sequence[1];
  return (
    <Stack gap={6}>
      <PlotShell tip={hover} onLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label="Year-two change in the GLP-1 household spending index">
        {[-4, 0, 5, 10, 15].map((tick) => (
          <g key={tick}>
            <line
              x1={x(tick)}
              x2={x(tick)}
              y1={top}
              y2={top + rows.length * rowH}
              stroke={theme.stroke.tertiary}
              strokeWidth={tick === 0 ? 1.2 : 0.5}
            />
            <text x={x(tick)} y={top + rows.length * rowH + 16} textAnchor="middle" fill={theme.text.tertiary} fontSize={11}>
              {tick > 0 ? `+${tick}` : String(tick)}
            </text>
          </g>
        ))}
        {rows.map((row, i) => {
          const y = top + i * rowH;
          const value = row.value;
          const barW = value == null ? 0 : Math.abs(x(value) - zero);
          const barX = value == null ? zero : value >= 0 ? zero : x(value);
          const labelX = value == null || value >= 0 ? (value == null ? zero + 8 : barX + barW + 6) : barX - 6;
          return (
            <g
              key={row.name}
              onMouseEnter={() => setHover(`${row.name}: ${row.label} index points`)}
              onMouseLeave={() => setHover(null)}
            >
              <text x={left - 10} y={y + rowH / 2 + 4} textAnchor="end" fill={theme.text.primary} fontSize={12}>
                {row.name}
              </text>
              {value == null ? (
                <line x1={zero} x2={zero} y1={y + 8} y2={y + rowH - 8} stroke={theme.text.secondary} strokeWidth={2} />
              ) : (
                <rect
                  x={barX}
                  y={y + 7}
                  width={Math.max(barW, 2)}
                  height={rowH - 14}
                  fill={value < 0 ? neg : pos}
                  opacity={hover && !hover.startsWith(row.name) ? 0.45 : 1}
                />
              )}
              <text
                x={labelX}
                y={y + rowH / 2 + 4}
                textAnchor={value != null && value < 0 ? "end" : "start"}
                fill={theme.text.primary}
                fontSize={12}
                fontWeight={600}
              >
                {row.label}
              </text>
            </g>
          );
        })}
      </svg>
      </PlotShell>
    </Stack>
  );
}

function ChartBlock({ id, compact = false }: { id: string; compact?: boolean }) {
  const theme = useHostTheme();
  if (id === "smash") {
    return (
      <Stack gap={6}>
        <img src="/articles/smash-mouth.jpg" alt="Smash Mouth album cover" width={220} height={218} />
      </Stack>
    );
  }
  if (id === "spending_wages") {
    return (
      <Stack gap={8} style={{ padding: 12, background: theme.fill.tertiary, position: "relative" }}>
        <Row gap={8} align="center">
          <img src="/brand/logo-icon-custom.png" alt="" width={28} height={18} />
          <Text weight="semibold">Lower-income households now lead spending and wage growth</Text>
        </Row>
        <Text size="small" tone="secondary">
          Year-over-year growth by income group, Jan 2025 to Nov 2026.
        </Text>
        <div className={styles.pairCharts}>
          <Stack gap={4}>
            <Text weight="semibold">Card spending per household</Text>
            {renderChart("spending", true)}
          </Stack>
          <Stack gap={4}>
            <Text weight="semibold">After-tax wages and salaries</Text>
            {renderChart("wages", true)}
          </Stack>
        </div>
        <Text size="small" tone="tertiary">
          Source: Bank of America Institute, Consumer Checkpoint, Dec 2026. Seasonally adjusted three-month averages; wages from consumer deposit data; income groups are thirds of households.
        </Text>
      </Stack>
    );
  }
  const meta = CHART_META[id];
  if (!meta) return null;
  return (
    <Stack gap={6} style={{ padding: 12, background: theme.fill.tertiary, position: "relative" }}>
      <Row gap={8} align="center">
        <img src="/brand/logo-icon-custom.png" alt="" width={28} height={18} />
        <Text weight="semibold">{meta.title}</Text>
      </Row>
      <Text size="small" tone="secondary">
        {meta.axes}
      </Text>
      {renderChart(id, compact)}
      <Text size="small" tone="tertiary">
        {meta.source}
      </Text>
    </Stack>
  );
}


export { ChartBlock };
