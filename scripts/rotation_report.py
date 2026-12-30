#!/usr/bin/env python3
"""The Rotation: weekly theme leadership classification for the Sunday note.

Reads the baked public JSON in .cache/stockthemes-public (run sync-build-cache first).

Axes (theme return minus SPY return over the same dates):
  - long:   3-month relative return (63 trading days)
  - recent: 1-month relative return (21 trading days)
"Strong" = beat SPY on that horizon, so the four counts move independently.

Quadrants:
  Emerging Leadership     weak long,   strong recent
  Established Leadership  strong long, strong recent
  Losing Steam            strong long, weak recent
  Persistent Weakness     weak long,   weak recent

A "change" is a theme whose quadrant today differs from its quadrant one week
(5 trading days) ago, and which now sits decisively in the new quadrant
(at least DECISIVE_PP past the SPY line on the axis that flipped).

Breadth uses current constituent returns: share of names up over 1M, share
beating SPY over 1M, and the top name's share of the theme's 1M move.
"""

from __future__ import annotations

import argparse
import json
from bisect import bisect_right
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache" / "stockthemes-public"

LONG_DAYS = 63
RECENT_DAYS = 21
WEEK_DAYS = 5
MIN_CONSTITUENTS = 5
DECISIVE_PP = {"long": 2.0, "recent": 1.0}

QUADRANTS = {
    (False, True): ("Emerging Leadership", "🟢"),
    (True, True): ("Established Leadership", "🔵"),
    (True, False): ("Losing Steam", "🟠"),
    (False, False): ("Persistent Weakness", "🔴"),
}


def load(name: str):
    return json.loads((CACHE / name).read_text())


def ret(values: list[float], end: int, days: int) -> float | None:
    start = end - days
    if start < 0 or values[start] in (None, 0) or values[end] is None:
        return None
    return (values[end] / values[start] - 1.0) * 100.0


def spy_ret(spy: dict[str, float], spy_dates: list[str], start_date: str, end_date: str) -> float | None:
    def at(d: str) -> float | None:
        i = bisect_right(spy_dates, d) - 1
        return spy[spy_dates[i]] if i >= 0 else None

    a, b = at(start_date), at(end_date)
    if not a or not b:
        return None
    return (b / a - 1.0) * 100.0


def pct_ranks(xs: dict[str, float]) -> dict[str, float]:
    ordered = sorted(xs, key=lambda k: xs[k])
    n = len(ordered)
    return {k: 100.0 * i / (n - 1) for i, k in enumerate(ordered)} if n > 1 else {k: 50.0 for k in ordered}


def quadrant(long_rel: float, recent_rel: float) -> tuple[str, str]:
    return QUADRANTS[(long_rel > 0.0, recent_rel > 0.0)]


def breadth(constituents: list[dict], spy_1m: float | None) -> dict:
    rows = []
    for c in constituents:
        m = ((c.get("price_returns") or {}).get("metrics")) or {}
        r = m.get("1M")
        if r is None:
            continue
        rows.append((c.get("ticker"), float(c.get("weight") or 0.0), float(r)))
    if not rows:
        return {}
    up = sum(1 for _, _, r in rows if r > 0)
    beat = sum(1 for _, _, r in rows if spy_1m is not None and r > spy_1m)
    total_w = sum(w for _, w, _ in rows) or float(len(rows))
    contrib = [(t, (w or total_w / len(rows)) * r / total_w) for t, w, r in rows]
    move = sum(x for _, x in contrib)
    same_sign = [(t, x) for t, x in contrib if (x > 0) == (move > 0)]
    top_t, top_x = max(same_sign, key=lambda tx: abs(tx[1])) if same_sign else (None, 0.0)
    gross = sum(abs(x) for _, x in same_sign) or 1.0
    best = sorted(rows, key=lambda r: r[2], reverse=True)
    return {
        "n": len(rows),
        "pct_up_1m": 100.0 * up / len(rows),
        "pct_beat_spy_1m": 100.0 * beat / len(rows) if spy_1m is not None else None,
        "top_name": top_t,
        "top_share_of_move": 100.0 * abs(top_x) / gross,
        "leaders": [(t, r) for t, _, r in best[:3]],
        "laggards": [(t, r) for t, _, r in best[-2:]],
    }


def build(min_constituents: int) -> tuple[list[dict], str]:
    compare = load("compare_themes.v0.json")
    spy_perf = load("spy_snapshot.v0.json")["performance"]
    spy = dict(zip(spy_perf["dates"], spy_perf["values"]))
    spy_dates = sorted(spy)

    themes: list[dict] = []
    as_of = ""
    for row in compare["rows"]:
        path = CACHE / "themes" / f"{row['slug']}.json"
        if not path.exists():
            continue
        t = json.loads(path.read_text())
        cons = t.get("constituents") or []
        perf = ((t.get("chart_1y") or {}).get("performance")) or {}
        dates, values = perf.get("dates") or [], perf.get("values") or []
        if len(cons) < min_constituents or len(values) < LONG_DAYS + WEEK_DAYS + 1:
            continue
        rec = {"slug": row["slug"], "name": row["name"], "group": row.get("group_name") or row.get("group_slug")}
        for label, end in (("now", len(values) - 1), ("prev", len(values) - 1 - WEEK_DAYS)):
            for axis, days in (("long", LONG_DAYS), ("recent", RECENT_DAYS)):
                r = ret(values, end, days)
                s = spy_ret(spy, spy_dates, dates[end - days], dates[end])
                rec[f"{axis}_{label}"] = r
                rec[f"{axis}_rel_{label}"] = None if r is None or s is None else r - s
        if any(rec[k] is None for k in rec if k.endswith(("_now", "_prev"))):
            continue
        as_of = max(as_of, dates[-1])
        rec["_constituents"] = cons
        themes.append(rec)

    for label in ("now", "prev"):
        for axis in ("long", "recent"):
            ranks = pct_ranks({t["slug"]: t[f"{axis}_rel_{label}"] for t in themes})
            for t in themes:
                t[f"{axis}_pct_{label}"] = ranks[t["slug"]]

    spy_1m = spy_perf and load("spy_snapshot.v0.json")["metrics"].get("1M")
    for t in themes:
        t["quad_now"] = quadrant(t["long_rel_now"], t["recent_rel_now"])
        t["quad_prev"] = quadrant(t["long_rel_prev"], t["recent_rel_prev"])
        t["breadth"] = breadth(t.pop("_constituents"), spy_1m)
    return themes, as_of


def decisive(t: dict) -> bool:
    for axis, pp in DECISIVE_PP.items():
        now, prev = t[f"{axis}_rel_now"], t[f"{axis}_rel_prev"]
        if (now > 0) != (prev > 0) and abs(now) < pp:
            return False
    return True


def interest(t: dict) -> float:
    move = abs(t["long_pct_now"] - t["long_pct_prev"]) + abs(t["recent_pct_now"] - t["recent_pct_prev"])
    b = t["breadth"]
    up = b.get("pct_up_1m", 50.0)
    confirm = up if t["recent_rel_now"] > 0 else 100.0 - up
    return move * (0.5 + confirm / 100.0)


def pick_changes(themes: list[dict], limit: int) -> tuple[list[dict], int]:
    """Decisive quadrant changes, ranked by interest, at most one per group."""
    changes = [t for t in themes if t["quad_now"] != t["quad_prev"] and decisive(t)]
    changes.sort(key=interest, reverse=True)
    picked, groups = [], set()
    for t in changes:
        if t["group"] in groups:
            continue
        picked.append(t)
        groups.add(t["group"])
        if len(picked) >= limit:
            break
    return picked, len(changes)


def tally(themes: list[dict]) -> dict[str, tuple[int, int]]:
    counts = {name: [0, 0] for name, _ in QUADRANTS.values()}
    for t in themes:
        counts[t["quad_now"][0]][0] += 1
        counts[t["quad_prev"][0]][1] += 1
    return {k: (v[0], v[1]) for k, v in counts.items()}


def fmt(x: float | None) -> str:
    return "n/a" if x is None else f"{x:+.1f}%"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--top", type=int, default=3)
    ap.add_argument("--min-constituents", type=int, default=MIN_CONSTITUENTS)
    ap.add_argument("--json", type=Path, help="also write full results here")
    args = ap.parse_args()

    themes, as_of = build(args.min_constituents)
    counts = tally(themes)

    print(f"The Rotation — data through {as_of} · {len(themes)} themes (≥{args.min_constituents} names)\n")
    for name, emoji in QUADRANTS.values():
        now, prev = counts[name]
        print(f"  {emoji} {name:<24} {now:>4}  (last week {prev})")

    picked, n_changes = pick_changes(themes, args.top * 4)

    print(f"\n{n_changes} decisive quadrant changes this week. Top candidates (one per group):\n")
    for t in picked:
        b = t["breadth"]
        print(f"{t['quad_prev'][1]} → {t['quad_now'][1]}  {t['name']}")
        print(f"    {t['quad_prev'][0]} → {t['quad_now'][0]}")
        print(
            f"    3M {fmt(t['long_now'])} (vs SPY {fmt(t['long_rel_now'])}, pct {t['long_pct_prev']:.0f}→{t['long_pct_now']:.0f})"
            f" · 1M {fmt(t['recent_now'])} (vs SPY {fmt(t['recent_rel_now'])}, pct {t['recent_pct_prev']:.0f}→{t['recent_pct_now']:.0f})"
        )
        if b:
            lead = ", ".join(f"{tk} {r:+.0f}%" for tk, r in b["leaders"])
            lag = ", ".join(f"{tk} {r:+.0f}%" for tk, r in b["laggards"])
            print(
                f"    breadth: {b['pct_up_1m']:.0f}% of {b['n']} up 1M, {b['pct_beat_spy_1m']:.0f}% beat SPY;"
                f" top name {b['top_name']} = {b['top_share_of_move']:.0f}% of move"
            )
            print(f"    leaders: {lead} · laggards: {lag}")
        print()

    if args.json:
        args.json.write_text(json.dumps({"as_of": as_of, "themes": themes}, indent=1, default=str))


if __name__ == "__main__":
    main()
