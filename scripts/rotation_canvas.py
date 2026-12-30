#!/usr/bin/env python3
"""Write the weekly "The Rotation" Cursor canvas (same data as rotation_chart.py).

  python3 scripts/rotation_canvas.py \
      --highlight surveillance-satellites,korea-japan-auto-oems,orphan-drug \
      --title "Leadership thinned as 188 themes slipped to Losing Steam"

Writes <canvas-dir>/the-rotation-<as_of>.canvas.tsx. The canvas dir defaults to
$ROTATION_CANVAS_DIR or the mosaicbot_themedata Cursor project canvases folder.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
from collections import Counter
from datetime import date
from pathlib import Path

from rotation_chart import axis_span, find_highlights, short_name
from rotation_report import MIN_CONSTITUENTS, build, pick_changes, tally

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "scripts" / "templates" / "rotation.canvas.tsx.tmpl"
ICON = ROOT / "public" / "brand" / "logo-icon-custom.png"
DEFAULT_CANVAS_DIR = Path.home() / ".cursor" / "projects" / "Users-tmclynn-Documents-mosaicbot-themedata" / "canvases"

ORDER = ["Emerging Leadership", "Established Leadership", "Losing Steam", "Persistent Weakness"]


def default_title(themes: list[dict]) -> str:
    moves = Counter((t["quad_prev"][0], t["quad_now"][0]) for t in themes if t["quad_prev"] != t["quad_now"])
    (src, dst), n = moves.most_common(1)[0]
    return f"{n} themes moved from {src} to {dst} this week"


def payload(themes: list[dict], as_of: str, highlights: list[dict], title: str | None) -> dict:
    counts = tally(themes)
    x_lo, x_hi = axis_span(themes, highlights, "long")
    y_lo, y_hi = axis_span(themes, highlights, "recent")
    q = {name: i for i, name in enumerate(ORDER)}

    def clamp(v: float, lo: float, hi: float) -> float:
        return round(min(max(v, lo), hi), 1)

    as_of_label = date.fromisoformat(as_of).strftime("%B %-d, %Y")
    moves = []
    for i, t in enumerate(highlights, 1):
        b = t.get("breadth") or {}
        moves.append({
            "n": i,
            "name": short_name(t["name"]),
            "slug": t["slug"],
            "from": q[t["quad_prev"][0]],
            "to": q[t["quad_now"][0]],
            "x0": round(t["long_rel_prev"], 1),
            "y0": round(t["recent_rel_prev"], 1),
            "x1": round(t["long_rel_now"], 1),
            "y1": round(t["recent_rel_now"], 1),
            "m1": round(t["recent_now"], 1),
            "m3": round(t["long_now"], 1),
            "up": round(b.get("pct_up_1m", 0) * b.get("n", 0) / 100),
            "total": b.get("n", 0),
        })
    return {
        "asOf": as_of,
        "asOfLabel": as_of_label,
        "nThemes": len(themes),
        "title": title or default_title(themes),
        "subtitle": (
            f"Every StockThemes theme placed by its 3-month and 1-month return relative to the S&P 500 "
            f"through {as_of_label}. Numbered arrows trace this week's notable moves."
        ),
        "tally": [{"now": counts[n][0], "prev": counts[n][1]} for n in ORDER],
        "span": {"x": [round(x_lo, 1), round(x_hi, 1)], "y": [round(y_lo, 1), round(y_hi, 1)]},
        "points": [
            [clamp(t["long_rel_now"], x_lo, x_hi), clamp(t["recent_rel_now"], y_lo, y_hi), q[t["quad_now"][0]]]
            for t in themes
        ],
        "moves": moves,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--highlight", help="comma-separated slug substrings to feature (default: auto top movers)")
    ap.add_argument("--top", type=int, default=3)
    ap.add_argument("--title", help="headline (default: the week's most common quadrant move)")
    ap.add_argument("--min-constituents", type=int, default=MIN_CONSTITUENTS)
    ap.add_argument("--canvas-dir", type=Path,
                    default=Path(os.environ.get("ROTATION_CANVAS_DIR", DEFAULT_CANVAS_DIR)))
    args = ap.parse_args()

    themes, as_of = build(args.min_constituents)
    needles = [s.strip() for s in args.highlight.split(",") if s.strip()] if args.highlight else None
    highlights = find_highlights(themes, needles) if needles else pick_changes(themes, args.top)[0]

    data = payload(themes, as_of, highlights, args.title)
    icon = "data:image/png;base64," + base64.b64encode(ICON.read_bytes()).decode()
    src = TEMPLATE.read_text().replace("__ICON__", icon).replace("__DATA__", json.dumps(data, separators=(",", ":")))

    out = args.canvas_dir / f"the-rotation-{as_of}.canvas.tsx"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(src)
    print(out)


if __name__ == "__main__":
    main()
