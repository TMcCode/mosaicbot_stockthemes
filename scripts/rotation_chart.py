#!/usr/bin/env python3
"""Weekly "The Rotation" chart for the Sunday note (PNG).

Layout: quadrant map of every theme (x = 3M return vs SPY, y = 1M return vs SPY)
with arrows for the highlighted movers, plus the weekly tally and a notable-moves
list. Uses the same classification as rotation_report.py.

  python3 scripts/rotation_chart.py                                  # auto-pick 3 movers
  python3 scripts/rotation_chart.py --highlight surveillance-satellites,korea-japan-auto,orphan-drug
"""

from __future__ import annotations

import argparse
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.image as mpimg
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, Rectangle
from matplotlib.ticker import FuncFormatter

from rotation_report import MIN_CONSTITUENTS, QUADRANTS, build, pick_changes, tally

ROOT = Path(__file__).resolve().parent.parent
LOGO = ROOT / "public" / "brand" / "logo-full-dark-tight.png"

BG = "#040506"
PANEL = "#0e1013"
GRID = "#262a31"
TEXT = "#f2f1f6"
MUTED = "#8c8f99"
COLORS = {
    "Emerging Leadership": "#34c77b",
    "Established Leadership": "#4f7df3",
    "Losing Steam": "#ff9f43",
    "Persistent Weakness": "#e63946",
}
# Which side of the SPY line each quadrant sits on: (long > 0, recent > 0)
QUAD_SIDE = {name: key for key, (name, _) in QUADRANTS.items()}
# Axis span covers this percentile range of all themes; outliers are pinned to the edge.
SPAN_PCTL = (2, 98)

plt.rcParams.update({"font.family": ["Helvetica Neue", "Helvetica", "Arial", "DejaVu Sans"]})


def short_name(name: str) -> str:
    return name.split(":", 1)[1].strip() if ":" in name else name


def find_highlights(themes: list[dict], needles: list[str]) -> list[dict]:
    out = []
    for n in needles:
        hits = [t for t in themes if n.lower() in t["slug"]]
        if not hits:
            raise SystemExit(f"--highlight: no theme slug contains {n!r}")
        if len(hits) > 1:
            exact = [t for t in hits if t["slug"] == n.lower()]
            if len(exact) != 1:
                raise SystemExit(f"--highlight: {n!r} matches {len(hits)} themes: {[t['slug'] for t in hits][:6]}")
            hits = exact
        out.append(hits[0])
    return out


def axis_span(themes: list[dict], highlights: list[dict], axis: str) -> tuple[float, float]:
    vals = sorted(t[f"{axis}_rel_now"] for t in themes)
    lo = vals[int(len(vals) * SPAN_PCTL[0] / 100)]
    hi = vals[int(len(vals) * SPAN_PCTL[1] / 100) - 1]
    for t in highlights:
        lo = min(lo, t[f"{axis}_rel_now"], t[f"{axis}_rel_prev"])
        hi = max(hi, t[f"{axis}_rel_now"], t[f"{axis}_rel_prev"])
    lo, hi = min(lo, -1.0), max(hi, 1.0)
    pad = (hi - lo) * 0.06
    return lo - pad, hi + pad


def draw_quadrants(ax, themes: list[dict], highlights: list[dict]) -> None:
    (x_lo, x_hi), (y_lo, y_hi) = axis_span(themes, highlights, "long"), axis_span(themes, highlights, "recent")

    def clamp(v: float, lo: float, hi: float) -> float:
        return min(max(v, lo), hi)

    ax.set_facecolor(PANEL)
    for name, (strong_long, strong_recent) in QUAD_SIDE.items():
        x0, x1 = (0, x_hi) if strong_long else (x_lo, 0)
        y0, y1 = (0, y_hi) if strong_recent else (y_lo, 0)
        ax.add_patch(Rectangle((x0, y0), x1 - x0, y1 - y0, color=COLORS[name], alpha=0.07, lw=0, zorder=0))
    ax.axhline(0, color=GRID, lw=1, zorder=1)
    ax.axvline(0, color=GRID, lw=1, zorder=1)

    for name in COLORS:
        pts = [t for t in themes if t["quad_now"][0] == name]
        ax.scatter([clamp(t["long_rel_now"], x_lo, x_hi) for t in pts],
                   [clamp(t["recent_rel_now"], y_lo, y_hi) for t in pts],
                   s=5, color=COLORS[name], alpha=0.28, lw=0, zorder=2)

    corners = {
        "Emerging Leadership": (0.015, 0.985, "left", "top"),
        "Established Leadership": (0.985, 0.985, "right", "top"),
        "Losing Steam": (0.985, 0.015, "right", "bottom"),
        "Persistent Weakness": (0.015, 0.015, "left", "bottom"),
    }
    for name, (x, y, ha, va) in corners.items():
        ax.text(x, y, name.upper(), ha=ha, va=va, color=COLORS[name], fontsize=8.5, fontweight="bold", zorder=3,
                transform=ax.transAxes,
                bbox={"boxstyle": "round,pad=0.3", "facecolor": PANEL, "edgecolor": "none", "alpha": 0.85})

    for i, t in enumerate(highlights, 1):
        x0, y0 = t["long_rel_prev"], t["recent_rel_prev"]
        x1, y1 = t["long_rel_now"], t["recent_rel_now"]
        c = COLORS[t["quad_now"][0]]
        ax.add_patch(FancyArrowPatch((x0, y0), (x1, y1), arrowstyle="-|>", mutation_scale=14,
                                     color=c, lw=1.8, zorder=6, shrinkA=4, shrinkB=6))
        ax.scatter([x0], [y0], s=30, facecolor=PANEL, edgecolor=c, lw=1.4, zorder=7)
        ax.scatter([x1], [y1], s=150, color=c, edgecolor=BG, lw=1.5, zorder=8)
        ax.text(x1, y1, str(i), ha="center", va="center", color=BG, fontsize=8, fontweight="bold", zorder=9)

    ax.set_xlim(x_lo, x_hi)
    ax.set_ylim(y_lo, y_hi)
    signed_pct = FuncFormatter(lambda v, _: f"{v:+.0f}%" if round(v) else "S&P")
    ax.xaxis.set_major_formatter(signed_pct)
    ax.yaxis.set_major_formatter(signed_pct)
    ax.tick_params(colors=MUTED, labelsize=8, length=0)
    ax.set_xlabel("3-month return vs. S&P 500", color=MUTED, fontsize=9, labelpad=6)
    ax.set_ylabel("1-month return vs. S&P 500", color=MUTED, fontsize=9, labelpad=6)
    for s in ax.spines.values():
        s.set_color(GRID)


def draw_side(ax, highlights: list[dict], counts: dict) -> None:
    ax.axis("off")
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)

    ax.text(0, 0.985, "THIS WEEK'S TALLY", color=MUTED, fontsize=8.5, fontweight="bold", va="top")
    ax.text(0.68, 0.985, "NOW", color=MUTED, fontsize=8, fontweight="bold", va="top", ha="right")
    ax.text(0.84, 0.985, "LAST WK", color=MUTED, fontsize=8, fontweight="bold", va="top", ha="right")
    ax.text(1.0, 0.985, "CHG", color=MUTED, fontsize=8, fontweight="bold", va="top", ha="right")
    y = 0.92
    for name in COLORS:
        now, prev = counts[name]
        ax.scatter([0.012], [y], s=55, color=COLORS[name])
        ax.text(0.04, y, name, color=TEXT, fontsize=10, va="center")
        ax.text(0.68, y, f"{now:,}", color=TEXT, fontsize=10, va="center", ha="right", fontweight="bold")
        ax.text(0.84, y, f"{prev:,}", color=MUTED, fontsize=10, va="center", ha="right")
        d = now - prev
        ax.text(1.0, y, f"{d:+d}", color=COLORS[name] if d else MUTED, fontsize=10, va="center", ha="right")
        y -= 0.062

    y -= 0.03
    ax.plot([0, 1], [y, y], color=GRID, lw=1)
    y -= 0.045
    ax.text(0, y, "NOTABLE MOVES", color=MUTED, fontsize=8.5, fontweight="bold", va="top")
    y -= 0.07
    for i, t in enumerate(highlights, 1):
        c_prev, c_now = COLORS[t["quad_prev"][0]], COLORS[t["quad_now"][0]]
        ax.scatter([0.02], [y], s=150, color=c_now)
        ax.text(0.02, y, str(i), color=BG, fontsize=8, fontweight="bold", ha="center", va="center")
        ax.text(0.06, y, short_name(t["name"]), color=TEXT, fontsize=10.5, fontweight="bold", va="center")
        y -= 0.048
        ax.scatter([0.075], [y], s=28, color=c_prev)
        ax.text(0.1, y, "→", color=MUTED, fontsize=9, va="center")
        ax.scatter([0.155], [y], s=28, color=c_now)
        ax.text(0.18, y, f"{t['quad_prev'][0]} to {t['quad_now'][0]}", color=MUTED, fontsize=8.5, va="center")
        y -= 0.045
        b = t.get("breadth") or {}
        stats = f"1M {t['recent_now']:+.1f}%   ·   3M {t['long_now']:+.1f}%"
        if b:
            stats += f"   ·   {round(b['pct_up_1m'] * b['n'] / 100)} of {b['n']} names up"
        ax.text(0.06, y, stats, color=TEXT, fontsize=8.5, va="center", alpha=0.85)
        y -= 0.085


def render(out: Path | None, highlight: list[str] | None, top: int, min_constituents: int) -> Path:
    themes, as_of = build(min_constituents)
    out = out or ROOT / ".cache" / "rotation" / f"rotation_{as_of}.png"
    counts = tally(themes)
    highlights = find_highlights(themes, highlight) if highlight else pick_changes(themes, top)[0]

    fig = plt.figure(figsize=(12, 7), dpi=200, facecolor=BG)
    ax_q = fig.add_axes([0.065, 0.13, 0.47, 0.70])
    ax_s = fig.add_axes([0.585, 0.13, 0.385, 0.70])

    fig.text(0.065, 0.935, "The Rotation", color=TEXT, fontsize=22, fontweight="bold", va="center")
    as_of_label = date.fromisoformat(as_of).strftime("%b %-d, %Y")
    fig.text(0.065, 0.885, f"Theme leadership map  ·  week ending {as_of_label}  ·  {len(themes):,} themes",
             color=MUTED, fontsize=10, va="center")
    if LOGO.exists():
        logo = mpimg.imread(LOGO)
        h = 0.05
        w = h * logo.shape[1] / logo.shape[0] * (7 / 12)
        ax_logo = fig.add_axes([0.97 - w, 0.91, w, h])
        ax_logo.imshow(logo)
        ax_logo.axis("off")

    draw_quadrants(ax_q, themes, highlights)
    draw_side(ax_s, highlights, counts)

    fig.text(0.065, 0.045,
             "Each dot is a theme's 3-month and 1-month return minus the S&P 500's. Strong = beat the S&P. "
             "Arrows show the move from last week; extreme outliers are pinned to the edge.",
             color=MUTED, fontsize=7.5, va="center")

    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, facecolor=BG)
    plt.close(fig)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--highlight", help="comma-separated slug substrings to feature (default: auto top movers)")
    ap.add_argument("--top", type=int, default=3, help="auto-pick count when --highlight is omitted")
    ap.add_argument("--min-constituents", type=int, default=MIN_CONSTITUENTS)
    ap.add_argument("--out", type=Path, help="PNG path (default: .cache/rotation/rotation_<as_of>.png)")
    args = ap.parse_args()

    needles = [s.strip() for s in args.highlight.split(",") if s.strip()] if args.highlight else None
    print(render(args.out, needles, args.top, args.min_constituents))


if __name__ == "__main__":
    main()
