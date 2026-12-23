"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";

import catalog from "@/data/articles/index.json";
import article from "@/data/articles/outlook-2027.json";
import themeMap from "@/data/articles/outlook-2027-themes.json";

import { ChartBlock } from "./OutlookCharts";
import styles from "./outlookArticle.module.css";

type Block = { type: "para"; text: string; afterThemes?: boolean } | { type: "chart"; id: string };
type Section = { title: string; blocks: Block[] };
type ThemeSlot = { name: string; slug: string; blurb: string; ready: boolean };

const SECTION_GROUPS: { parent: string; children: string[] }[] = [
  {
    parent: "Who will have the next dollar to spend?",
    children: ["The Great Consumer Convergence", "Uprooting the E-mail Job Economy"],
  },
  {
    parent: "Where will the next dollar go?",
    children: [
      "The Inevitable Return of the Going Out Top",
      "A Shoe for Every Occasion",
      "More is More",
      "Who Gets Grandma’s Chanel?",
    ],
  },
  {
    parent: "The Battle for the American Appetite",
    children: [
      "The Premiumization of Calories",
      "The Death of the Impulse Purchase",
      "Pick Another Protein? Sheeitt We May Have To",
      "We Have DoorDash at Home",
      "The Battle for the Gas Station Fridge",
      "Chocolate Rains, Margin Gains",
    ],
  },
  {
    parent: "The Unintended Consequences of Yesterday’s Purchases",
    children: [
      "Too Many Boats on the Danube?",
      "Somebody Has to Sell All These Teslas",
      "America’s Four-Legged Baby Boomers",
    ],
  },
];

const CHILD_PARENT: Record<string, string> = {};
const PARENT_CHILDREN: Record<string, string[]> = {};
const THEME_SECTION_NUMBER: Record<string, number> = {};
for (const group of SECTION_GROUPS) {
  PARENT_CHILDREN[group.parent] = group.children;
  for (const child of group.children) {
    CHILD_PARENT[child] = group.parent;
    THEME_SECTION_NUMBER[child] = Object.keys(THEME_SECTION_NUMBER).length + 1;
  }
}

function sectionNavLabel(title: string) {
  const n = THEME_SECTION_NUMBER[title];
  return n ? `${n}. ${title}` : title;
}

const COMPANIES: { name: string; ticker: string }[] = [
  { name: "Bath & Body Works", ticker: "BBWI" },
  { name: "American Eagle", ticker: "AEO" },
  { name: "Steve Madden", ticker: "SHOO" },
  { name: "Abercrombie & Fitch", ticker: "ANF" },
  { name: "Designer Brands", ticker: "DBI" },
  { name: "The RealReal", ticker: "REAL" },
  { name: "TheRealReal", ticker: "REAL" },
  { name: "Auction Technology Group", ticker: "ATG.LSE" },
  { name: "Austion Technology Group", ticker: "ATG.LSE" },
  { name: "Pilgrim's Pride", ticker: "PPC" },
  { name: "Pilgrim’s Pride", ticker: "PPC" },
  { name: "Monster Beverage", ticker: "MNST" },
  { name: "The Marzetti Company", ticker: "MZTI" },
  { name: "Magnum Ice Cream Company", ticker: "MICC" },
  { name: "Sweetgreen", ticker: "SG" },
  { name: "Instacart", ticker: "CART" },
  { name: "Lululemon", ticker: "LULU" },
  { name: "Reformation", ticker: "REF" },
  { name: "Aritzia", ticker: "ATZ.TO" },
  { name: "Greggs", ticker: "GRG.LSE" },
  { name: "Inditex", ticker: "ITX.MC" },
  { name: "Revolve", ticker: "RVLV" },
  { name: "Abercrombie", ticker: "ANF" },
  { name: "Caleres", ticker: "CAL" },
  { name: "Walmart", ticker: "WMT" },
  { name: "Costco", ticker: "COST" },
  { name: "Levi's", ticker: "LEVI" },
  { name: "Levi’s", ticker: "LEVI" },
  { name: "Crocs", ticker: "CROX" },
  { name: "Crox", ticker: "CROX" },
  { name: "Pandora", ticker: "PNDORA.CO" },
  { name: "PepsiCo", ticker: "PEP" },
  { name: "McDonald's", ticker: "MCD" },
  { name: "McDonald’s", ticker: "MCD" },
  { name: "Marzetti", ticker: "MZTI" },
  { name: "Celsius", ticker: "CELH" },
  { name: "Hershey", ticker: "HSY" },
  { name: "Viking", ticker: "VIK" },
  { name: "OPENLANE", ticker: "OPLN" },
  { name: "IDEXX", ticker: "IDXX" },
  { name: "Chewy", ticker: "CHWY" },
  { name: "Cava", ticker: "CAVA" },
  { name: "DoorDash", ticker: "DASH" },
  { name: "Doordash", ticker: "DASH" },
  { name: "Duolingo", ticker: "DUOL" },
  { name: "Spotify", ticker: "SPOT" },
  { name: "New York Times", ticker: "NYT" },
  { name: "Tesla", ticker: "TSLA" },
  { name: "TJ Maxx", ticker: "TJX" },
  { name: "Zara", ticker: "ITX.MC" },
  { name: "Asos", ticker: "ASC.LSE" },
  { name: "Coach", ticker: "TPR" },
];

const CALL_MARKS: { side: "long" | "short"; phrase: string }[] = [
  {
    side: "long",
    phrase:
      "I like MICC as a somewhat unconventional GLP-1 trade heading into 2027. The food industry has spent decades figuring out how to sell Americans more calories for less money. The next decade should reward those who figure out how to do the opposite.",
  },
  {
    side: "long",
    phrase:
      "That somebody could be OPENLANE (OPLN), which operates a digital wholesale vehicle auction marketplace. On its November earnings call, management noted that while EVs accounted for ~15% of maturing leases across its customers, they represented more than 30% of vehicles being returned. Even more interesting, dealerships themselves are less inclined to purchase these vehicles, meaning a disproportionate share ultimately finds its way into OPENLANE’s higher-rev auction channels.",
  },
  {
    side: "long",
    phrase:
      "I like Chewy (CHWY, -17% YTD) to express this theme. Chewy has spent years building recurring relationships with American pet owners through food delivery, with Autoship customers now accounting for 85% of sales. The opportunity over the next several years is to monetize the aging of that existing customer base through prescription meds, therapeutic diets and veterinary services. Its acquisition of vet clinic operation Modern Animal further positions Chewy to capture a greater share of the pet healthcare wallet. Chewy does not need America to take in more dogs – it just needs to sell more to the same aging dogs.",
  },
  {
    side: "long",
    phrase:
      "With Bath & Body Works (BBWI: 0.4x P/S NTM), American Eagle (AEO: 0.5x P/S NTM) and Steve Madden (SHOO: 0.8x P/S NTM) trading at significant historical discounts, I think there’s room for upside if consumers start replacing some of the purchases they’ve been deferring over the last several years.",
  },
  {
    side: "short",
    phrase:
      "If we do start to see mass job reduction, I’m adding a short Modern Yuppie basket to my watchlist – particularly New York Times, Duolingo, Spotify and Doordash, who have all benefited greatly from the rise of the email job economy.",
  },
  {
    side: "long",
    phrase:
      "We created the [Consumer Behavior ’27: The Return of Dressing Up](/themes/consumer-behavior-27-the-return-of-dressing-up) page to track the theme. I particularly like Inditex (ITX.MC: parent of Zara, Massimo Dutti), Revolve (RVLV), Abercrombie & Fitch (ANF) all of which have opportunities to capture spending across multiple pieces of the same outfit.",
  },
  {
    side: "long",
    phrase:
      "The best way to play the accelerated shoe cycle would be via Caleres (CAL: owner of Famous Footwear), Designer Brands (DBI: owner of DSW) and TJ Maxx (TJX).",
  },
  {
    side: "long",
    phrase:
      "I like Coach (TPR), Pandora A/S (PNDORA.CO) and Crox (CROX) as major beneficiaries of this trend. All three have figured out how to turn a relatively infrequent purchase into a series of smaller, recurring ones.",
  },
  {
    side: "long",
    phrase:
      "To play this theme, I’m looking at London-listed Austion Technology Group (ATG.LSE, 12x P/E NTM), which owns EstatesSales.NET, LiveAuctioneers and vintage furniture marketplace Chairish.",
  },
  {
    side: "short",
    phrase:
      "I’d be particularly cautious about PepsiCo (PEP: 16.4x P/E NTM), which has the unfortunate distinction of selling both the bag of Doritos and the cold Pepsi you had no intention of buying when you walked into the store.",
  },
  {
    side: "long",
    phrase:
      "So who benefits when Americans are willing to eat more chicken and there’s too much of it? [Chicken buyers](/themes/restaurant-inputs-26-chicken-buyers) like McDonald’s (MCD).",
  },
  {
    side: "long",
    phrase: "my favorite way to play this trend is via The Marzetti Company (MZTI, -32% YTD).",
  },
  {
    side: "short",
    phrase:
      "While the American appetite for caffeine appears practically insatiable, the amount of refrigerated shelf space at a gas station is finite. I’d consider Monster Beverage (MNST, 35x P/E NTM) a potential short here.",
  },
  {
    side: "long",
    phrase:
      "I like Hershey (HSY, 18x P/E NTM) in ’27. At its March investor day, management outlined a framework for 15-20% adj. EPS growth next year.",
  },
  {
    side: "short",
    phrase:
      "With shares up 32% over the last year and consensus expectations of [38% EPS growth](https://stockanalysis.com/stocks/vik/forecast/), I’m adding Viking (VIK: 25.5x P/E NTM) as a short candidate. Americans can continue flocking to Europe next summer and Viking can still find itself with too many boats.",
  },
];

function stockHref(ticker: string) {
  return "/stocks/" + encodeURIComponent(ticker);
}

function linkPlain(text: string) {
  const hits: { start: number; end: number; label: string; href: string }[] = [];
  const tickerRe = /\(([A-Z][A-Z0-9.]{0,8})(?=[:),])/g;
  let m: RegExpExecArray | null;
  while ((m = tickerRe.exec(text))) {
    hits.push({
      start: m.index + 1,
      end: m.index + 1 + m[1].length,
      label: m[1],
      href: stockHref(m[1]),
    });
  }
  for (const c of COMPANIES) {
    let from = 0;
    while (from < text.length) {
      const i = text.indexOf(c.name, from);
      if (i < 0) break;
      const end = i + c.name.length;
      if (!hits.some((h) => i < h.end && end > h.start)) {
        hits.push({ start: i, end, label: c.name, href: stockHref(c.ticker) });
      }
      from = end;
    }
  }
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  let out = "";
  let cursor = 0;
  for (const h of hits) {
    if (h.start < cursor) continue;
    out += text.slice(cursor, h.start);
    out += "[" + h.label + "](" + h.href + ")";
    cursor = h.end;
  }
  out += text.slice(cursor);
  return out;
}

function linkify(text: string) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part) => (part.startsWith("[") ? part : linkPlain(part))).join("");
}

function findCall(text: string) {
  for (const mark of CALL_MARKS) {
    const start = text.indexOf(mark.phrase);
    if (start >= 0) return { start, end: start + mark.phrase.length, side: mark.side };
  }
  return null;
}

function isShortTheme(name: string) {
  return /\bShort\b/.test(name);
}

function linkedNodes(text: string, color?: string, bold?: boolean) {
  const linked = linkify(text);
  const nodes: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(linked))) {
    if (match.index > last) nodes.push(linked.slice(last, match.index));
    const href = match[2];
    const internal = href.startsWith("/");
    nodes.push(
      internal ? (
        <Link key={key++} href={href} style={color ? { color, fontWeight: bold ? 700 : undefined } : undefined}>
          {match[1]}
        </Link>
      ) : (
        <a
          key={key++}
          href={href}
          target="_blank"
          rel="noreferrer"
          style={color ? { color, fontWeight: bold ? 700 : undefined } : undefined}
        >
          {match[1]}
        </a>
      ),
    );
    last = match.index + match[0].length;
  }
  if (last < linked.length) nodes.push(linked.slice(last));
  return nodes;
}

function RichText({ text }: { text: string }) {
  const call = findCall(text);
  if (!call) return <p className={styles.para}>{linkedNodes(text)}</p>;
  const color = call.side === "long" ? "#3fa266" : "#fc6b83";
  return (
    <p className={styles.para}>
      {linkedNodes(text.slice(0, call.start))}
      <strong style={{ color }}>{linkedNodes(text.slice(call.start, call.end), color, true)}</strong>
      {linkedNodes(text.slice(call.end))}
    </p>
  );
}

function sectionHasShort(section: Section) {
  return section.blocks.some((b) => b.type === "para" && findCall(b.text)?.side === "short");
}

function sectionThemes(title: string) {
  return (themeMap as Record<string, ThemeSlot[]>)[title] ?? [];
}

function themeReady(theme: ThemeSlot) {
  return Boolean(theme.ready && theme.slug);
}

function ThemeCards({ title }: { title: string }) {
  const slots = sectionThemes(title);
  if (!slots.length) return null;
  return (
    <div className={styles.themeRows}>
      {slots.map((theme) => (
        <p key={theme.name} className={styles.themeRow}>
          {themeReady(theme) ? (
            <Link href={`/themes/${theme.slug}`}>{theme.name}</Link>
          ) : (
            <strong>{theme.name}</strong>
          )}
          {isShortTheme(theme.name) ? <span className={styles.shortChip}>Short</span> : null}
          {" — "}
          {theme.blurb}
          {themeReady(theme) ? null : <span className={styles.comingSoon}> Coming soon.</span>}
        </p>
      ))}
    </div>
  );
}

function ArticleSection({
  section,
  sections,
  closed,
  onToggle,
  refs,
  nested,
}: {
  section: Section;
  sections: Section[];
  closed: Record<string, boolean>;
  onToggle: (title: string) => void;
  refs: { current: Record<string, HTMLDivElement | null> };
  nested?: boolean;
}) {
  const open = !closed[section.title];
  const children = (PARENT_CHILDREN[section.title] || [])
    .map((title) => sections.find((s) => s.title === title))
    .filter((s): s is Section => Boolean(s));
  return (
    <div
      className={styles.section}
      data-nested={nested ? "true" : "false"}
      ref={(el) => {
        refs.current[section.title] = el;
      }}
    >
      {nested ? null : <hr className={styles.rule} />}
      <button type="button" className={styles.head} aria-expanded={open} onClick={() => onToggle(section.title)}>
        <svg className={styles.chevron} viewBox="0 0 12 12" aria-hidden="true" style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)" }}>
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <h2>{sectionNavLabel(section.title)}</h2>
        {sectionHasShort(section) ? <span className={styles.shortChip}>Short</span> : null}
      </button>
      {open ? (
        <>
          {section.blocks.map((block, i) => {
            if (block.type === "para") return block.afterThemes ? null : <RichText key={i} text={block.text} />;
            const next = section.blocks[i + 1];
            const prev = section.blocks[i - 1];
            const pairWith = block.id === "realreal" ? "durables" : block.id === "grocery" ? "impulse" : null;
            if (pairWith && next?.type === "chart" && next.id === pairWith) {
              return (
                <div key={`${block.id}-${i}`} className={styles.pairCharts}>
                  <ChartBlock id={block.id} compact />
                  <ChartBlock id={pairWith} compact />
                </div>
              );
            }
            if (
              (block.id === "durables" && prev?.type === "chart" && prev.id === "realreal") ||
              (block.id === "impulse" && prev?.type === "chart" && prev.id === "grocery")
            ) {
              return null;
            }
            return <ChartBlock key={block.id + String(i)} id={block.id} />;
          })}
          <ThemeCards title={section.title} />
          {section.blocks.map((block, i) =>
            block.type === "para" && block.afterThemes ? <RichText key={`after-${i}`} text={block.text} /> : null,
          )}
          {children.map((child) => (
            <ArticleSection
              key={child.title}
              section={child}
              sections={sections}
              closed={closed}
              onToggle={onToggle}
              refs={refs}
              nested
            />
          ))}
        </>
      ) : null}
    </div>
  );
}

export function OutlookArticle() {
  const sections = article.sections as Section[];
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [active, setActive] = useState(sections[0]?.title ?? "Intro");
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const topLevel = useMemo(() => sections.filter((s) => !CHILD_PARENT[s.title]), [sections]);

  function toggleSection(title: string) {
    setClosed((prev) => {
      const nextOpen = Boolean(prev[title]);
      const next = { ...prev, [title]: !nextOpen ? true : false };
      if (!nextOpen) {
        for (const child of PARENT_CHILDREN[title] || []) next[child] = true;
      } else {
        for (const child of PARENT_CHILDREN[title] || []) next[child] = false;
      }
      return next;
    });
  }

  function jump(title: string) {
    setActive(title);
    const parent = CHILD_PARENT[title];
    setClosed((prev) => {
      const next = { ...prev, [title]: false };
      if (parent) next[parent] = false;
      return next;
    });
    requestAnimationFrame(() => refs.current[title]?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <div className={styles.article}>
      <div className={styles.jumpWrap}>
        <select className={styles.jump} value={active} onChange={(e) => jump(e.target.value)} aria-label="Jump to section">
          {sections.map((s) => (
            <option key={s.title} value={s.title}>
              {sectionNavLabel(s.title)}
            </option>
          ))}
        </select>
      </div>
      <nav className={styles.rail} aria-label="Article sections">
        <strong>Sections</strong>
        {sections.map((s) => (
          <button key={s.title} type="button" data-active={active === s.title ? "true" : "false"} data-child={CHILD_PARENT[s.title] ? "true" : "false"} onClick={() => jump(s.title)}>
            {sectionNavLabel(s.title)}
          </button>
        ))}
      </nav>
      <div className={styles.body}>
        <header className={styles.hero}>
          <img
            className={styles.heroImage}
            src={catalog.articles[0].image}
            alt="The Great American Trade-Off: 15 Consumer Themes for 2027"
            width={1024}
            height={535}
          />
          <div className={styles.heroTitle}>
            <h1>The Great American Trade-Off: 15 Consumer Themes for 2027</h1>
            <a
              className={styles.download}
              href="/articles/2027-outlook.pdf"
              download="Stockthemes.ai The Great American Trade-Off 15 Consumer Themes for 27.pdf"
              aria-label="Download PDF"
              title="Download PDF"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <path
                  fill="currentColor"
                  d="M8 1.5a.75.75 0 0 1 .75.75v6.19l2.22-2.22a.75.75 0 1 1 1.06 1.06l-3.5 3.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 0 1 1.06-1.06l2.22 2.22V2.25A.75.75 0 0 1 8 1.5ZM2.5 11a.75.75 0 0 1 .75.75v1.5h9.5v-1.5a.75.75 0 0 1 1.5 0v2.25a.75.75 0 0 1-.75.75h-11a.75.75 0 0 1-.75-.75V11.75A.75.75 0 0 1 2.5 11Z"
                />
              </svg>
            </a>
          </div>
        </header>
        {topLevel.map((section) => (
          <ArticleSection
            key={section.title}
            section={section}
            sections={sections}
            closed={closed}
            onToggle={toggleSection}
            refs={refs}
          />
        ))}
      </div>
    </div>
  );
}
