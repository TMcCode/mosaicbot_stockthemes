#!/usr/bin/env python3
"""
Build a stockthemes Snapshot tear sheet for one theme slug.

Usage:
  python tear-sheets/build.py --slug business-services-26-ai-governance-trust-compliance
  python tear-sheets/build.py --slug <slug> --out tear-sheets/out/my.html
  python tear-sheets/build.py --slug <slug> --offline   # use cached _data only

Opens best via Next proxy (live returns):
  http://localhost:3000/tear-sheets/<out-file>
"""

from __future__ import annotations

import argparse
import base64
import html
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from typing import Any, Optional

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "_data"
CDN = "https://storage.stockthemes.ai"
SITE = "https://stockthemes.ai"
UA = {"User-Agent": "stockthemes-tear-sheet-builder/1.0"}


def theme_url(slug: str) -> str:
    return f"{SITE}/themes/{urllib.parse.quote(slug, safe='')}"


def stock_url(ticker: str) -> str:
    return f"{SITE}/stocks/{urllib.parse.quote(str(ticker or '').strip(), safe='')}"


def a_href(url: str, label: str, *, cls: str = "ext") -> str:
    u = (url or "").strip()
    if not u:
        return esc(label)
    return (
        f'<a class="{esc(cls)}" href="{esc(u)}" target="_blank" rel="noopener noreferrer">'
        f"{esc(label)}</a>"
    )

# Icon-only mark (no wordmark text). Embedded so HTML works outside tear-sheets/.
_logo_data_uri_cache: str | None = None


def logo_data_uri() -> str:
    """Self-contained icon SVG (filled 4-petal mark, no text)."""
    global _logo_data_uri_cache
    if _logo_data_uri_cache is not None:
        return _logo_data_uri_cache
    path = ROOT / "logo-icon.svg"
    if path.is_file():
        raw = path.read_bytes()
        _logo_data_uri_cache = "data:image/svg+xml;base64," + base64.b64encode(raw).decode("ascii")
    else:
        _logo_data_uri_cache = ""
    return _logo_data_uri_cache

PERF_ORDER = [
    ("1D", "1D"),
    ("10D", "10D"),
    ("IranWar", "Iran War"),
    ("YTD", "YTD"),
    ("Period", "1Y"),
    ("2Y", "2Y"),
    ("5Y", "5Y"),
    ("10Y", "10Y"),  # only rendered when present in metrics
]

HOLD_CAP = 20  # 2-col layout comfortably fits ~16–20 detailed blurbs


def fmt_live_asof(iso: str | None) -> str:
    if not iso:
        return "…"
    try:
        d = datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return str(iso)
    local = d.astimezone(ZoneInfo("America/New_York"))
    # 12-hour ET, no leading zero on hour
    h = local.strftime("%I").lstrip("0") or "12"
    return f"{local.strftime('%Y-%m-%d')} {h}:{local.strftime('%M %p')} ET"

KEYWORD_CAPS = {"policy": 6, "product": 6, "event": 4, "intent": 5}


# ---------------------------------------------------------------------------
# Fetch / IO
# ---------------------------------------------------------------------------


def cache_candidates(path: str) -> list[Path]:
    """Primary cache path plus legacy aliases used by earlier hand caches."""
    primary = path.strip("/").replace("/", "__")
    alts: list[str] = [primary]
    if primary.startswith("stockcontext__themes__"):
        alts.append("sc__" + primary[len("stockcontext__") :])
    # unique preserve order
    seen: set[str] = set()
    out: list[Path] = []
    for name in alts:
        if name in seen:
            continue
        seen.add(name)
        out.append(DATA / name)
    return out


def fetch_json(path: str, *, offline: bool) -> dict[str, Any]:
    DATA.mkdir(parents=True, exist_ok=True)
    candidates = cache_candidates(path)
    dest = candidates[0]
    if offline:
        for c in candidates:
            if c.exists():
                return json.loads(c.read_text())
        raise FileNotFoundError(f"offline missing cache: {dest}")
    url = f"{CDN}/{path.lstrip('/')}"
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            raw = r.read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"GET {url} -> {e.code}") from e
    dest.write_bytes(raw)
    return json.loads(raw)


# Theme sidecars moved off public CDN → private Tier B (site reads via /cdn-app).
# Tear sheets must not treat a stale public cache as source of truth.
TIER_B_THEME_KEYS = frozenset(
    {
        "notes",
        "chart",
        "price_returns",
        "factor_profile",
        "factor_attribution",
        "quality_risk",
        "revenue",
    }
)


def fetch_tier_b_theme_json(slug: str, public_path: str) -> dict[str, Any] | None:
    """Load ``mosaic-themes/stockthemes_app/themes/<slug>.…`` when R2 is available."""
    if not _ensure_mosaic_import():
        return None
    try:
        from storage_compat import storage  # type: ignore
    except Exception:
        return None
    # public_path like themes/<slug>.notes.v0.json → stockthemes_app/themes/<slug>.notes.v0.json
    leaf = public_path.strip("/").split("/", 1)[-1]
    key = f"stockthemes_app/themes/{leaf}"
    try:
        client = storage.Client()
        bucket = client.bucket(os.environ.get("MOSAIC_THEMES_BUCKET") or "mosaic-themes")
        blob = bucket.blob(key)
        if not blob.exists():
            return None
        raw = blob.download_as_bytes()
        data = json.loads(raw)
        # Keep tear-sheets/_data warm for offline HTML rebuilds.
        dest = cache_candidates(public_path)[0]
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw)
        return data
    except Exception as e:
        print(f"warn Tier B miss {key}: {e}", file=sys.stderr)
        return None


def load_bundle(slug: str, *, offline: bool) -> dict[str, Any]:
    paths = {
        "theme": f"themes/{slug}.json",
        "price_returns": f"themes/{slug}.price_returns.v0.json",
        "chart": f"themes/{slug}.chart.v0.json",
        "factor_profile": f"themes/{slug}.factor_profile.v0.json",
        "factor_attribution": f"themes/{slug}.factor_attribution.v0.json",
        "quality_risk": f"themes/{slug}.quality_risk.v0.json",
        "revenue": f"themes/{slug}.revenue.v0.json",
        "notes": f"themes/{slug}.notes.v0.json",
        "spy": "spy_snapshot.v0.json",
        "sc_meta": f"stockcontext/themes/{slug}/meta.v0.json",
        "sc_overview": f"stockcontext/themes/{slug}/tables/overview.v0.json",
        "sc_catalysts": f"stockcontext/themes/{slug}/tables/upcoming-catalysts.v0.json",
        "sc_news_index": f"stockcontext/themes/{slug}/news/index.v0.json",
        "rank_10d_file": "rank_10d.v0.json",
    }
    out: dict[str, Any] = {"slug": slug}
    missing: list[str] = []
    optional = {
        "sc_meta",
        "sc_overview",
        "sc_catalysts",
        "sc_news_index",
        "factor_attribution",
        "notes",
        "rank_10d_file",
    }
    online_retry = {"sc_catalysts", "sc_news_index", "rank_10d_file"}
    for key, path in paths.items():
        # Prefer private Tier B for theme sidecars (public CDN copies were removed).
        if key in TIER_B_THEME_KEYS:
            tier = fetch_tier_b_theme_json(slug, path)
            if isinstance(tier, dict) and tier:
                out[key] = tier
                continue
        try:
            out[key] = fetch_json(path, offline=offline)
        except Exception as e:
            if key in optional:
                # Offline cache miss: one retry online for left-column marketing fills.
                if key in online_retry and offline:
                    try:
                        out[key] = fetch_json(path, offline=False)
                        continue
                    except Exception as e2:
                        e = e2
                out[key] = None
                missing.append(f"{key}: {e}")
            else:
                # Chart / price_returns often 404 on CDN — allow cache or R2 refresh.
                if key in {"chart", "price_returns", "spy"}:
                    try:
                        out[key] = fetch_json(path, offline=True)
                        missing.append(f"{key}: CDN/TierB miss, using cache ({e})")
                        continue
                    except Exception:
                        out[key] = {} if key != "spy" else {"metrics": {}, "performance": {}}
                        missing.append(f"{key}: {e}")
                        continue
                raise
    if missing:
        print("warn optional missing:", "; ".join(missing), file=sys.stderr)
    refresh_bundle_live(out)
    return out


def _mosaic_root() -> Path | None:
    here = Path(__file__).resolve()
    # tear-sheets/build.py → …/mosaicbot_stockthemes → Documents/MosaicBotMain_Local_Dev
    for base in (here.parents[2], Path.home() / "Documents"):
        cand = base / "MosaicBotMain_Local_Dev"
        if cand.is_dir():
            return cand
    # Already running inside MosaicBot (admin dashboard).
    try:
        import storage_compat  # noqa: F401

        return Path(storage_compat.__file__).resolve().parent
    except Exception:
        return None


def _ensure_mosaic_import() -> bool:
    """Make storage_compat + R2 env available (CLI from stockthemes or admin import)."""
    try:
        import storage_compat  # noqa: F401

        ok = True
    except Exception:
        ok = False
    root = _mosaic_root()
    if root is not None:
        if str(root) not in sys.path:
            sys.path.insert(0, str(root))
        env_path = root / ".env"
        if not env_path.is_file() and root.name != "MosaicBotMain_Local_Dev":
            # storage_compat lives at repo root; .env is there too when imported from admin.
            pass
        if env_path.is_file():
            for line in env_path.read_text(encoding="utf-8").splitlines():
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, _, v = s.partition("=")
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k and k not in os.environ:
                    os.environ[k] = v
    if not ok:
        try:
            import storage_compat  # noqa: F401

            ok = True
        except Exception:
            ok = False
    return ok


def refresh_bundle_live(bundle: dict[str, Any]) -> dict[str, Any]:
    """Fill ranks + refresh stale chart/returns from CDN/R2 when available.

    Always runs from ``load_bundle`` (CLI and admin). Returns a small status dict
    so callers can surface what refreshed.
    """
    status: dict[str, Any] = {
        "rank_10d": False,
        "chart_as_of": None,
        "constituents_enriched": 0,
        "errors": [],
    }
    slug = str(bundle.get("slug") or "")
    # 10D universe/group ranks (public sidecar).
    rank_file = bundle.get("rank_10d_file")
    if isinstance(rank_file, dict):
        themes = rank_file.get("themes") or {}
        row = themes.get(slug) if isinstance(themes, dict) else None
        if isinstance(row, dict):
            bundle["rank_10d"] = row
            theme = bundle.get("theme")
            if isinstance(theme, dict):
                theme["rank_10d"] = row
            status["rank_10d"] = True

    if not _ensure_mosaic_import():
        status["errors"].append("storage_compat / R2 env unavailable — chart & returns not refreshed")
        bundle["_refresh"] = status
        return status
    try:
        refresh_chart_and_spy_from_r2(bundle)
        chart = bundle.get("chart") or {}
        dates = ((chart.get("performance") or {}).get("dates")) or []
        if dates:
            status["chart_as_of"] = dates[-1]
    except Exception as e:
        msg = f"chart refresh: {e}"
        print(f"warn {msg}", file=sys.stderr)
        status["errors"].append(msg)
    try:
        nw = enrich_weights_and_notes_from_sym_theme(bundle)
        status["sym_theme_notes"] = int((nw or {}).get("notes") or 0)
        status["sym_theme_weights"] = int((nw or {}).get("weights") or 0)
    except Exception as e:
        msg = f"sym_theme enrich: {e}"
        print(f"warn {msg}", file=sys.stderr)
        status["errors"].append(msg)
    try:
        n = enrich_all_constituent_returns_from_parquet(bundle)
        status["constituents_enriched"] = int(n or 0)
    except Exception as e:
        msg = f"returns enrich: {e}"
        print(f"warn {msg}", file=sys.stderr)
        status["errors"].append(msg)
    bundle["_refresh"] = status
    return status


def enrich_weights_and_notes_from_sym_theme(bundle: dict[str, Any]) -> dict[str, int]:
    """
    Public ``*.notes.v0.json`` / weight sidecars lag the sheet. Pull live
    ``ThemeWgt`` + ``ticker_note`` from mosaic-themes ``sym_theme_df.parquet``.
    """
    import io

    import pandas as pd
    from storage_compat import storage  # type: ignore

    theme = bundle.get("theme") if isinstance(bundle.get("theme"), dict) else {}
    name = str(theme.get("name") or "").strip()
    if not name:
        return {"notes": 0, "weights": 0}

    client = storage.Client()
    bucket = client.bucket(os.environ.get("MOSAIC_THEMES_BUCKET") or "mosaic-themes")
    df = pd.read_parquet(io.BytesIO(bucket.blob("sym_theme_df.parquet").download_as_bytes()))
    tcol = "theme" if "theme" in df.columns else ("Theme" if "Theme" in df.columns else None)
    tick_col = "ticker" if "ticker" in df.columns else ("Ticker" if "Ticker" in df.columns else None)
    if not tcol or not tick_col:
        return {"notes": 0, "weights": 0}
    sub = df[df[tcol].astype(str).str.strip() == name]
    if sub.empty:
        # soft match
        sub = df[df[tcol].astype(str).str.strip().str.lower() == name.lower()]
    if sub.empty:
        print(f"warn sym_theme: no rows for {name}", file=sys.stderr)
        return {"notes": 0, "weights": 0}

    note_by: dict[str, str] = {}
    wgt_by: dict[str, float] = {}
    for _, row in sub.iterrows():
        t = str(row.get(tick_col) or "").strip().upper()
        if not t:
            continue
        note = str(row.get("ticker_note") or "").strip()
        if note:
            note_by[t] = note
        raw_w = row.get("ThemeWgt")
        if raw_w is None or (isinstance(raw_w, float) and pd.isna(raw_w)):
            continue
        try:
            w = float(raw_w)
        except (TypeError, ValueError):
            continue
        if math.isfinite(w):
            # ThemeWgt is already percent points (sums ~100).
            wgt_by[t] = w

    # Stamp weights onto theme constituents (preferred by merge_constituent_weights).
    cons = theme.get("constituents")
    weights_n = 0
    if isinstance(cons, list):
        for c in cons:
            if not isinstance(c, dict):
                continue
            t = str(c.get("ticker") or "").strip().upper()
            if t in wgt_by:
                c["weight"] = wgt_by[t]
                c["weight_pct"] = wgt_by[t]
                weights_n += 1

    # Merge notes sidecar (CDN often missing newer names like ANT/INOD).
    notes_doc = bundle.get("notes") if isinstance(bundle.get("notes"), dict) else {}
    notes_doc = dict(notes_doc)
    existing = {
        str(c.get("ticker") or "").strip().upper(): dict(c)
        for c in (notes_doc.get("constituents") or [])
        if isinstance(c, dict) and c.get("ticker")
    }
    notes_n = 0
    for t, note in note_by.items():
        prev = existing.get(t) or {"ticker": t}
        if str(prev.get("ticker_note") or "").strip() != note:
            notes_n += 1
        prev["ticker_note"] = note
        existing[t] = prev
    notes_doc["constituents"] = list(existing.values())
    notes_doc["slug"] = bundle.get("slug")
    notes_doc["name"] = name
    bundle["notes"] = notes_doc
    bundle["theme"] = theme
    print(
        f"sym_theme enrich: {weights_n} weights, {len(note_by)} notes ({notes_n} changed)",
        file=sys.stderr,
    )
    return {"notes": len(note_by), "weights": weights_n}


def refresh_chart_and_spy_from_r2(bundle: dict[str, Any]) -> None:
    """Rebuild 1Y theme+SPY chart paths from mosaic chart matrix (CDN sidecars often missing)."""
    import io

    import pandas as pd
    from storage_compat import storage  # type: ignore

    theme = bundle.get("theme") or {}
    name = str(theme.get("name") or "").strip()
    if not name:
        return
    client = storage.Client()
    bucket = client.bucket(os.environ.get("MOSAIC_THEMES_BUCKET") or "mosaic-themes")
    chart_blob = "daily_values_1y_manual_theme_weights_theme_chart_latest.parquet"
    fallback = "daily_values_1y_average_theme_chart_latest.parquet"
    raw = None
    for key in (chart_blob, fallback):
        blob = bucket.blob(key)
        if blob.exists():
            raw = blob.download_as_bytes()
            break
    if raw is None:
        print("warn chart refresh: no matrix parquet", file=sys.stderr)
        return
    df = pd.read_parquet(io.BytesIO(raw))
    if name not in df.columns:
        print(f"warn chart refresh: theme not in matrix: {name}", file=sys.stderr)
        return
    spy_col = "SPY (Benchmark)" if "SPY (Benchmark)" in df.columns else None
    series = df[name].dropna()
    if series.empty:
        return
    # Keep ~1Y window already in matrix; subsample later in SVG builder.
    dates = [d.strftime("%Y-%m-%d") if hasattr(d, "strftime") else str(d)[:10] for d in series.index]
    vals = [float(x) for x in series.tolist()]
    chart = bundle.get("chart") if isinstance(bundle.get("chart"), dict) else {}
    chart = dict(chart)
    chart["performance"] = {
        "dates": dates,
        "values": vals,
        "aggregation": "manual_theme_weights",
        "source": chart_blob,
    }
    chart["as_of"] = f"{dates[-1]}T00:00:00Z"
    chart["name"] = name
    chart["slug"] = bundle.get("slug")
    bundle["chart"] = chart
    # Persist cache for offline rebuilds.
    cache_path = DATA / f"themes__{bundle.get('slug')}.chart.v0.json"
    cache_path.write_text(json.dumps(chart))

    spy = bundle.get("spy") if isinstance(bundle.get("spy"), dict) else {}
    spy = dict(spy)
    if spy_col:
        spy_s = df[spy_col].reindex(series.index).dropna()
        # Align on theme dates with forward-fill already handled by SVG; store overlapping.
        spy_dates = [d.strftime("%Y-%m-%d") if hasattr(d, "strftime") else str(d)[:10] for d in spy_s.index]
        spy_vals = [float(x) for x in spy_s.tolist()]
        spy["performance"] = {"dates": spy_dates, "values": spy_vals, "source": chart_blob}
    # Refresh SPY horizon metrics from ticker_performance when present.
    try:
        tp_raw = bucket.blob("ticker_performance_latest.parquet").download_as_bytes()
        tp = pd.read_parquet(io.BytesIO(tp_raw))
        row = tp[tp["Ticker"].astype(str).str.upper() == "SPY"]
        if len(row):
            r = row.iloc[0]
            metrics = dict(spy.get("metrics") or {})
            for col in ("1D", "10D", "1M", "3M", "MTD", "YTD", "Period", "2Y", "5Y", "IranWar", "LibDay"):
                if col in tp.columns and pd.notna(r[col]):
                    metrics[col] = float(r[col])
            spy["metrics"] = metrics
            spy["as_of"] = dates[-1] + "T00:00:00Z"
    except Exception as e:
        print(f"warn spy metrics refresh: {e}", file=sys.stderr)
    bundle["spy"] = spy
    (DATA / "spy_snapshot.v0.json").write_text(json.dumps(spy))
    print(f"refreshed chart through {dates[-1]}", file=sys.stderr)


def enrich_all_constituent_returns_from_parquet(bundle: dict[str, Any]) -> int:
    """Stamp live ticker horizons onto every theme constituent (fills ANT/INOD empties)."""
    import io

    import pandas as pd
    from storage_compat import storage  # type: ignore

    theme = bundle.get("theme") or {}
    theme_cons = [c for c in (theme.get("constituents") or []) if isinstance(c, dict)]
    pr = bundle.get("price_returns") if isinstance(bundle.get("price_returns"), dict) else {}
    pr = dict(pr)
    cons = [dict(c) for c in (pr.get("constituents") or []) if isinstance(c, dict)]
    by_t = {str(c.get("ticker") or "").strip().upper(): c for c in cons if c.get("ticker")}
    for tc in theme_cons:
        t = str(tc.get("ticker") or "").strip().upper()
        if t and t not in by_t:
            by_t[t] = {
                "ticker": t,
                "price_returns": {
                    "metrics": {},
                    "columns": [],
                    "source": "ticker_performance_latest",
                },
            }
            cons.append(by_t[t])

    client = storage.Client()
    bucket = client.bucket(os.environ.get("MOSAIC_THEMES_BUCKET") or "mosaic-themes")
    tp = pd.read_parquet(
        io.BytesIO(bucket.blob("ticker_performance_latest.parquet").download_as_bytes())
    )
    horizons = ["1D", "10D", "1M", "3M", "MTD", "YTD", "Period", "2Y", "5Y", "IranWar", "LibDay"]
    filled = 0
    for t, c in by_t.items():
        row = tp[tp["Ticker"].astype(str).str.upper() == t]
        if row.empty:
            continue
        r = row.iloc[0]
        block = c.get("price_returns")
        if not isinstance(block, dict):
            block = {"metrics": {}, "columns": [], "source": "ticker_performance_latest"}
            c["price_returns"] = block
        metrics = block.get("metrics")
        if not isinstance(metrics, dict):
            metrics = {}
            block["metrics"] = metrics
        cols = block.get("columns")
        if not isinstance(cols, list):
            cols = []
            block["columns"] = cols
        for h in horizons:
            if h not in tp.columns or pd.isna(r[h]):
                continue
            try:
                metrics[h] = float(r[h])
            except (TypeError, ValueError):
                continue
            if h not in cols:
                cols.append(h)
        filled += 1
    pr["constituents"] = cons
    if filled:
        pr["ticker_performance_as_of"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        print(f"enriched returns for {filled} constituents", file=sys.stderr)
    bundle["price_returns"] = pr
    slug = bundle.get("slug")
    if slug:
        (DATA / f"themes__{slug}.price_returns.v0.json").write_text(json.dumps(pr))
    return filled


# ---------------------------------------------------------------------------
# Formatters
# ---------------------------------------------------------------------------


def esc(s: Any) -> str:
    return html.escape("" if s is None else str(s), quote=True)


def pct(v: Any, digits: int = 1) -> str:
    if v is None:
        return "—"
    try:
        n = float(v)
    except (TypeError, ValueError):
        return "—"
    if not math.isfinite(n):
        return "—"
    return f"{n:+.{digits}f}%"


def pct_cls(v: Any) -> str:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return "flat"
    if not math.isfinite(n) or abs(n) < 0.05:
        return "flat"
    return "up" if n > 0 else "down"


def num(v: Any, digits: int = 1) -> str:
    if v is None:
        return "—"
    try:
        n = float(v)
    except (TypeError, ValueError):
        return "—"
    if not math.isfinite(n):
        return "—"
    if abs(n - round(n)) < 1e-9 and digits <= 1:
        return str(int(round(n)))
    return f"{n:.{digits}f}"


def weight_to_pct(raw: Any) -> Optional[float]:
    """Theme weights are usually fractions (0.105 → 10.5); accept either."""
    if raw is None:
        return None
    try:
        n = float(raw)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(n):
        return None
    return n * 100.0 if abs(n) <= 1.5 else n


def merge_constituent_weights(bundle: dict[str, Any]) -> list[dict[str, Any]]:
    """
    Public theme JSON often omits ``weight``. Pull from quality_risk / revenue /
    stockcontext meta and stamp ``weight_pct`` for sort + display.
    """
    theme = bundle.get("theme") or {}
    rows = [dict(c) for c in (theme.get("constituents") or []) if isinstance(c, dict)]
    by_ticker: dict[str, float] = {}

    def ingest(items: Any, *, key: str = "weight") -> None:
        if not isinstance(items, list):
            return
        for item in items:
            if not isinstance(item, dict):
                continue
            t = str(item.get("ticker") or item.get("symbol") or "").strip().upper()
            if not t or t in by_ticker:
                continue
            pct = weight_to_pct(item.get(key))
            if pct is None and key != "portfolio_weight":
                pct = weight_to_pct(item.get("portfolio_weight"))
            if pct is not None:
                by_ticker[t] = pct

    ingest((bundle.get("quality_risk") or {}).get("constituents"))
    ingest((bundle.get("revenue") or {}).get("constituents"))
    ingest((bundle.get("sc_meta") or {}).get("constituents"), key="portfolio_weight")

    for row in rows:
        t = str(row.get("ticker") or "").strip().upper()
        pct = weight_to_pct(row.get("weight"))
        if pct is None:
            pct = by_ticker.get(t)
        if pct is not None:
            row["weight_pct"] = pct
    rows.sort(key=lambda c: float(c.get("weight_pct") or 0), reverse=True)
    return rows


def group_title(group_slug: str | None) -> str:
    if not group_slug:
        return "Theme"
    return group_slug.replace("-", " ").replace("_", " ").title()


def display_ticker(ticker: str) -> str:
    t = ticker or ""
    for suf in (".LSE", ".SW", ".PA", ".DE", ".TO", ".HK", ".AX"):
        if t.endswith(suf):
            return t[: -len(suf)]
    return t


def short_factor_label(label: str) -> str:
    s = (label or "").strip()
    s = re.sub(r"\s+Exposure$", "", s)
    s = re.sub(r"\s+Narrative$", "", s)
    replacements = {
        "Market Beta": "Market Beta",
        "AI / Innovation Narrative": "AI / Innovation",
        "AI / Innovation": "AI / Innovation",
        "Retail Speculation": "Retail Speculation",
        "Momentum": "Momentum",
        "Small-Cap": "Small-Cap",
        "Crypto Sensitivity": "Crypto Sensitivity",
    }
    return replacements.get(s, s)


def maybe_json(v: Any) -> Any:
    if isinstance(v, (dict, list)):
        return v
    if isinstance(v, str) and v.strip().startswith(("{", "[")):
        try:
            return json.loads(v)
        except json.JSONDecodeError:
            return v
    return v


def bullets(text: Any) -> list[str]:
    if text is None:
        return []
    if isinstance(text, list):
        return [str(x).strip(" •\t") for x in text if str(x).strip()]
    s = str(text)
    out = []
    for line in s.splitlines():
        line = line.strip()
        if not line:
            continue
        line = re.sub(r"^[•\-\*]\s*", "", line).strip()
        if line:
            out.append(line)
    return out


# ---------------------------------------------------------------------------
# Section builders
# ---------------------------------------------------------------------------


def parse_dataset_block(raw: str) -> dict[str, str] | None:
    if not raw or not str(raw).strip():
        return None
    lines = [ln.rstrip() for ln in str(raw).splitlines() if ln.strip()]
    if not lines:
        return None
    title = re.sub(r"^\d+\.\s*", "", lines[0]).strip()
    # shorten common long titles
    title = re.sub(r"\s*\(Global\)\s*$", "", title)
    title = title.replace("AI/ML Job Postings Index", "AI/ML job postings")
    title = title.replace("EU AI Act Implementation Tracker", "EU AI Act tracker")
    title = title.replace("Enterprise AI Software Adoption Rates", "Enterprise AI adoption")
    title = title.replace("AI-Related Cybersecurity Incident Reports", "AI cyber incidents")
    title = title.replace("AI Governance / Trust / Compliance M&A and Funding Activity", "Governance M&A / funding")

    typ = ""
    prov = ""
    cadence = ""
    why = ""
    for ln in lines[1:]:
        t = ln.strip()
        if t.lower().startswith("type:"):
            rest = t.split(":", 1)[1].strip()
            if "·" in rest or "Provider:" in rest:
                # Type: X · Provider: Y
                m = re.match(r"(.+?)\s*[·|]\s*Provider:\s*(.+)$", rest, re.I)
                if m:
                    typ = m.group(1).strip()
                    prov = m.group(2).strip().replace(" / ", " · ")
                else:
                    typ = rest
            else:
                typ = rest
        elif t.lower().startswith("provider:"):
            prov = t.split(":", 1)[1].strip().replace(" / ", " · ")
        elif t.lower().startswith("cadence:"):
            cadence = t.split(":", 1)[1].strip()
        elif t.lower().startswith("why it matters:"):
            why = t.split(":", 1)[1].strip()
        elif why and not t.lower().startswith("suggested") and not t.lower().startswith("confidence"):
            why = (why + " " + t).strip()
    # truncate type/prov for sheet
    if len(prov) > 72:
        prov = prov[:69].rstrip() + "…"
    if len(cadence) > 40:
        cadence = cadence[:37].rstrip() + "…"
    return {"name": title, "type": typ, "prov": prov, "cadence": cadence, "why": why}


def overview_row(bundle: dict[str, Any]) -> dict[str, Any]:
    ov = bundle.get("sc_overview") or {}
    rows = ov.get("rows") or []
    return rows[0] if rows else {}


def assess_writeup(bundle: dict[str, Any]) -> dict[str, Any]:
    """Checklist for full v6 writeup panels (thesis / datasets / keywords / watch)."""
    theme = bundle.get("theme") or {}
    thesis_block = theme.get("theme_thesis") or {}
    thesis = str(thesis_block.get("thesis") or "").strip()
    bull = [b for b in (thesis_block.get("bull_case") or []) if str(b).strip()]
    bear = [b for b in (thesis_block.get("bear_case") or []) if str(b).strip()]
    row = overview_row(bundle)
    datasets = [parse_dataset_block(row.get(f"TopDataset{i}") or "") for i in range(1, 6)]
    datasets = [d for d in datasets if d]
    keywords = build_keywords(row)
    watch = build_watch(row)
    missing: list[str] = []
    if not thesis:
        missing.append("thesis")
    if not bull:
        missing.append("bull_case")
    if not bear:
        missing.append("bear_case")
    if not datasets:
        missing.append("datasets")
    if not keywords:
        missing.append("keywords")
    if not watch:
        missing.append("where_to_watch")
    return {
        "complete": not missing,
        "missing": missing,
        "counts": {
            "datasets": len(datasets),
            "keywords": len(keywords),
            "watch": len(watch),
            "bull": len(bull),
            "bear": len(bear),
        },
        "theme_name": theme.get("name") or bundle.get("slug"),
    }


def apply_writeup_patch(
    bundle: dict[str, Any],
    *,
    overview_row_data: dict[str, Any] | None = None,
    thesis: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Inject freshly generated writeup into a CDN bundle (local LLM fill path)."""
    if overview_row_data:
        ov = dict(bundle.get("sc_overview") or {})
        ov["rows"] = [overview_row_data]
        bundle["sc_overview"] = ov
    if thesis:
        theme = dict(bundle.get("theme") or {})
        theme["theme_thesis"] = thesis
        bundle["theme"] = theme
    return bundle


def build_keywords(row: dict[str, Any]) -> list[str]:
    sk = maybe_json(row.get("SearchKeywordsNow")) or {}
    policy = list(sk.get("policy_terms") or []) or bullets(row.get("SearchKeywordsPolicyRegulatory"))
    product = list(sk.get("product_terms") or []) or bullets(row.get("SearchKeywordsBrandProduct"))
    events = list(sk.get("event_phrases") or []) or bullets(row.get("SearchKeywordsEventPhrases"))
    gt = maybe_json(row.get("GoogleTrendKeywordsNow")) or {}
    intent = list(gt.get("product_intent_terms") or []) + list(gt.get("macro_policy_terms") or [])
    if not intent:
        intent = bullets(row.get("GoogleTrendProductCategoryIntent"))
    picks: list[str] = []
    for bucket, cap in (
        (policy, KEYWORD_CAPS["policy"]),
        (product, KEYWORD_CAPS["product"]),
        (events, KEYWORD_CAPS["event"]),
        (intent, KEYWORD_CAPS["intent"]),
    ):
        for t in bucket[:cap]:
            t = str(t).strip()
            if t and t not in picks:
                picks.append(t)
    return picks


def build_watch(row: dict[str, Any]) -> list[str]:
    forums = maybe_json(row.get("ForumWatchlist")) or []
    pubs = maybe_json(row.get("IndustryPublications")) or []
    out: list[str] = []
    if isinstance(forums, list):
        for f in forums:
            if isinstance(f, dict):
                src = (f.get("source") or "").strip()
                if src:
                    out.append(src)
    if isinstance(pubs, list):
        for p in pubs[:6]:
            if isinstance(p, dict):
                name = (p.get("name") or "").strip()
                if name and name not in out:
                    out.append(name)
            elif isinstance(p, str) and p.strip():
                out.append(p.strip())
    return out[:12]


def clip_blurb(text: str, *, max_len: int = 220) -> str:
    raw = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(raw) <= max_len:
        return raw
    cut = raw[:max_len].rsplit(" ", 1)[0].rstrip(".,;:")
    return (cut or raw[:max_len]) + "…"


def pick_top_catalysts(bundle: dict[str, Any], *, n: int = 3) -> list[dict[str, str]]:
    """Theme-first upcoming catalysts for the marketing left column."""
    rows = ((bundle.get("sc_catalysts") or {}).get("rows")) or []
    scored: list[tuple[float, dict[str, str]]] = []
    for raw in rows:
        if not isinstance(raw, dict):
            continue
        title = str(raw.get("Catalyst") or "").strip()
        if not title:
            continue
        scope = str(raw.get("TickerOrThemeSpecific") or "").strip().lower()
        # Prefer theme-level; skip noisy single-ticker ops (fiber deals, etc.) when we have theme ones.
        theme_boost = 200.0 if scope == "theme" else 0.0
        try:
            score = float(raw.get("ThemeScore") or raw.get("BaseScore") or 0)
        except (TypeError, ValueError):
            score = 0.0
        try:
            mentions = float(raw.get("MentionCount") or 0)
        except (TypeError, ValueError):
            mentions = 0.0
        timing = str(raw.get("EstimatedTiming") or "").strip() or "TBD"
        why = str(raw.get("WhyItMatters") or "").strip()
        tickers = str(raw.get("ContributingTickers") or raw.get("Ticker") or "").strip()
        scored.append(
            (
                theme_boost + score + mentions,
                {
                    "title": title,
                    "timing": timing,
                    "why": why,
                    "tickers": tickers,
                    "scope": scope or "theme",
                },
            )
        )
    scored.sort(key=lambda t: t[0], reverse=True)
    out: list[dict[str, str]] = []
    seen: set[str] = set()

    def take(predicate) -> None:
        for _sc, item in scored:
            if len(out) >= n:
                return
            if not predicate(item):
                continue
            key = item["title"][:72].lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(item)

    take(lambda item: item["scope"] == "theme")
    take(lambda _item: True)
    return out


def pick_recent_news(
    bundle: dict[str, Any], *, n: int = 2, max_age_days: int = 60
) -> list[dict[str, str]]:
    """Fresh theme headlines for the left column under catalysts (≤ max_age_days)."""
    latest = ((bundle.get("sc_news_index") or {}).get("latest")) or []
    if not isinstance(latest, list):
        return []
    today = datetime.now(timezone.utc).date()
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for raw in latest:
        if len(out) >= n:
            break
        if not isinstance(raw, dict):
            continue
        title = str(raw.get("title") or "").strip()
        if not title:
            continue
        date_s = str(raw.get("date") or "").strip()[:10]
        try:
            d = datetime.strptime(date_s, "%Y-%m-%d").date()
        except ValueError:
            continue
        if (today - d).days > max_age_days or d > today:
            continue
        key = title[:80].lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(
            {
                "title": title,
                "date": date_s,
                "source": str(raw.get("source") or "").strip(),
                "url": str(raw.get("url") or "").strip(),
            }
        )
    return out


def _constituent_metric(c: dict[str, Any], metric: str) -> Optional[float]:
    m = ((c.get("price_returns") or {}).get("metrics") or {})
    if not isinstance(m, dict):
        return None
    v = m.get(metric)
    if v is None:
        return None
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return n if math.isfinite(n) else None


def enrich_constituent_metric_from_parquet(bundle: dict[str, Any], metric: str = "3M") -> None:
    """
    Theme ``price_returns`` sidecars on CDN are often slim / stale. When ``metric``
    is missing on constituents, fill from mosaic-themes ``ticker_performance_latest``
    if sibling MosaicBot + R2 env are available.
    """
    pr = bundle.get("price_returns")
    if not isinstance(pr, dict):
        return
    cons = pr.get("constituents")
    if not isinstance(cons, list) or not cons:
        return
    if any(_constituent_metric(c, metric) is not None for c in cons if isinstance(c, dict)):
        return

    mosaic = Path(__file__).resolve().parents[2] / "MosaicBotMain_Local_Dev"
    if not mosaic.is_dir():
        mosaic = Path.home() / "Documents" / "MosaicBotMain_Local_Dev"
    if mosaic.is_dir() and str(mosaic) not in sys.path:
        sys.path.insert(0, str(mosaic))
    try:
        import io

        import pandas as pd
        from storage_compat import storage  # type: ignore
    except Exception as e:
        print(f"warn movers enrich skip: {e}", file=sys.stderr)
        return

    tickers = {
        str(c.get("ticker") or "").strip().upper()
        for c in cons
        if isinstance(c, dict) and c.get("ticker")
    }
    if not tickers:
        return
    try:
        client = storage.Client()
        bucket = os.environ.get("MOSAIC_THEMES_BUCKET") or "mosaic-themes"
        raw = client.bucket(bucket).blob("ticker_performance_latest.parquet").download_as_bytes()
        df = pd.read_parquet(io.BytesIO(raw))
    except Exception as e:
        print(f"warn movers enrich parquet: {e}", file=sys.stderr)
        return
    if "Ticker" not in df.columns or metric not in df.columns:
        print(f"warn movers enrich: missing columns Ticker/{metric}", file=sys.stderr)
        return
    by = {
        str(r["Ticker"]).strip().upper(): r[metric]
        for _, r in df[["Ticker", metric]].iterrows()
        if str(r["Ticker"]).strip().upper() in tickers
    }
    filled = 0
    for c in cons:
        if not isinstance(c, dict):
            continue
        t = str(c.get("ticker") or "").strip().upper()
        if t not in by or by[t] is None or (isinstance(by[t], float) and pd.isna(by[t])):
            continue
        try:
            val = float(by[t])
        except (TypeError, ValueError):
            continue
        if not math.isfinite(val):
            continue
        block = c.get("price_returns")
        if not isinstance(block, dict):
            block = {"metrics": {}, "columns": [], "source": "ticker_performance_latest"}
            c["price_returns"] = block
        metrics = block.get("metrics")
        if not isinstance(metrics, dict):
            metrics = {}
            block["metrics"] = metrics
        metrics[metric] = val
        cols = block.get("columns")
        if isinstance(cols, list) and metric not in cols:
            cols.append(metric)
        filled += 1
    if filled:
        print(f"enriched {filled} constituents with {metric} from parquet", file=sys.stderr)


def pick_theme_movers(
    bundle: dict[str, Any], *, metric: str = "3M", n: int = 3
) -> tuple[str, list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Top / bottom constituent movers for the mid column.
    Prefers ``metric`` (3M); falls back to 1M if that horizon is missing.
    Returns (horizon_label, ups, downs).
    """
    enrich_constituent_metric_from_parquet(bundle, metric)
    cons = ((bundle.get("price_returns") or {}).get("constituents")) or []
    horizon = metric
    rows: list[tuple[float, str]] = []
    for c in cons:
        if not isinstance(c, dict):
            continue
        t = str(c.get("ticker") or "").strip()
        if not t:
            continue
        v = _constituent_metric(c, horizon)
        if v is None:
            continue
        rows.append((v, t))
    if len(rows) < max(2, n) and horizon != "1M":
        horizon = "1M"
        rows = []
        for c in cons:
            if not isinstance(c, dict):
                continue
            t = str(c.get("ticker") or "").strip()
            if not t:
                continue
            v = _constituent_metric(c, horizon)
            if v is None:
                continue
            rows.append((v, t))
    rows.sort(key=lambda x: x[0], reverse=True)
    ups = [{"ticker": t, "ret": v} for v, t in rows[:n]]
    downs = [{"ticker": t, "ret": v} for v, t in sorted(rows, key=lambda x: x[0])[:n]]
    return horizon, ups, downs


def build_chart_svg(bundle: dict[str, Any]) -> str:
    chart = bundle["chart"]
    spy = bundle["spy"]
    pr = bundle["price_returns"]
    theme_perf = chart.get("performance") or {}
    spy_perf = spy.get("performance") or {}
    t_dates = list(theme_perf.get("dates") or [])
    t_vals = [float(x) for x in (theme_perf.get("values") or [])]
    s_dates = list(spy_perf.get("dates") or [])
    s_vals = [float(x) for x in (spy_perf.get("values") or [])]
    if len(t_dates) < 10 or len(t_vals) != len(t_dates):
        return '<svg class="chart" viewBox="0 0 560 124" xmlns="http://www.w3.org/2000/svg"></svg>'

    # Align on theme dates; map SPY by date
    spy_map = {d: v for d, v in zip(s_dates, s_vals)}
    # 1Y window by calendar
    end = t_dates[-1]
    try:
        end_dt = datetime.strptime(end[:10], "%Y-%m-%d")
        start_dt = end_dt.replace(year=end_dt.year - 1)
        start = start_dt.strftime("%Y-%m-%d")
    except ValueError:
        start = t_dates[max(0, len(t_dates) - 252)]

    pairs = []
    for d, v in zip(t_dates, t_vals):
        if d < start:
            continue
        if d in spy_map:
            pairs.append((d, v, spy_map[d]))
        else:
            # forward-fill last spy
            pairs.append((d, v, pairs[-1][2] if pairs else v))

    if len(pairs) < 5:
        pairs = [(d, v, spy_map.get(d, v)) for d, v in zip(t_dates[-252:], t_vals[-252:])]

    # Live 1D splice on last point (theme + spy)
    tm = ((pr.get("compare_returns") or {}).get("metrics") or {})
    sm = spy.get("metrics") or {}
    live_1d = tm.get("1D")
    spy_1d = sm.get("1D")
    if live_1d is not None and len(pairs) >= 2:
        # use prior session as base if last date is "today" in series
        prev_t = pairs[-2][1]
        pairs[-1] = (pairs[-1][0], prev_t * (1 + float(live_1d) / 100.0), pairs[-1][2])
    if spy_1d is not None and len(pairs) >= 2:
        prev_s = pairs[-2][2]
        pairs[-1] = (pairs[-1][0], pairs[-1][1], prev_s * (1 + float(spy_1d) / 100.0))

    # subsample ~90 points
    n = len(pairs)
    target = 91
    if n > target:
        step = (n - 1) / (target - 1)
        idxs = [int(round(i * step)) for i in range(target)]
        idxs[-1] = n - 1
        pairs = [pairs[i] for i in idxs]

    ys = [p[1] for p in pairs] + [p[2] for p in pairs]
    ymin, ymax = min(ys), max(ys)
    pad = (ymax - ymin) * 0.08 or 1.0
    ymin -= pad
    ymax += pad

    # Taller viewBox (more plot room) — scale uniformly; do not stretch text.
    w, h, left, right, top, bot = 560, 124, 2.0, 558.0, 3.0, 108.0

    def xy(i: int, val: float) -> tuple[float, float]:
        x = left + (right - left) * (i / (len(pairs) - 1))
        t = (val - ymin) / (ymax - ymin) if ymax != ymin else 0.5
        y = bot - (bot - top) * t
        return x, y

    theme_pts = [xy(i, p[1]) for i, p in enumerate(pairs)]
    spy_pts = [xy(i, p[2]) for i, p in enumerate(pairs)]

    def path(pts: list[tuple[float, float]]) -> str:
        return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)

    area = (
        f"M{theme_pts[0][0]:.1f},{bot:.1f} L"
        + " L".join(f"{x:.1f},{y:.1f}" for x, y in theme_pts)
        + f" L{theme_pts[-1][0]:.1f},{bot:.1f} Z"
    )
    d0, d1 = pairs[0][0][:10], pairs[-1][0][:10]
    return f'''<svg class="chart" viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg">
            <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#26fcd6" stop-opacity="0.28"/><stop offset="100%" stop-color="#26fcd6" stop-opacity="0"/></linearGradient></defs>
            <path d="{area}" fill="url(#g)"/>
            <path d="{path(spy_pts)}" fill="none" stroke="rgba(234,242,240,0.35)" stroke-width="1.4"/>
            <path d="{path(theme_pts)}" fill="none" stroke="#26fcd6" stroke-width="2.1" stroke-linejoin="round"/>
            <text x="2" y="121" fill="#8a9a94" font-size="8" font-family="IBM Plex Sans, sans-serif">{esc(d0)}</text>
            <text x="558" y="121" fill="#8a9a94" font-size="8" font-family="IBM Plex Sans, sans-serif" text-anchor="end">{esc(d1)}</text>
          </svg>'''


def factor_read(bundle: dict[str, Any]) -> list[tuple[str, str]]:
    fp = bundle["factor_profile"]
    qr = bundle["quality_risk"]
    fa = bundle.get("factor_attribution") or {}
    pos = fp.get("factors_positive") or []
    neg = fp.get("factors_negative") or []
    r2 = fp.get("model_r2")
    conf = fp.get("confidence")
    beta = ((qr.get("summary") or {}).get("risk") or {}).get("beta")
    sector = fp.get("dominant_sector") or {}

    pos_labels = [short_factor_label(p.get("label", "")) for p in pos[:3]]
    neg_labels = [short_factor_label(n.get("label", "")) for n in neg[:3]]
    distinctive = [x for x in pos_labels if "Market Beta" not in x]
    lead = distinctive[0] if distinctive else (pos_labels[0] if pos_labels else "—")
    also = distinctive[1:]
    also_bit = f" (also {esc(', '.join(also))})" if also else ""
    lag = ", ".join(f"<b>{esc(x)}</b>" for x in neg_labels) if neg_labels else "—"

    if any("AI" in x for x in distinctive) and any(
        k in x for x in neg_labels for k in ("Crypto", "Momentum", "Small-Cap")
    ):
        tail = " — AI-narrative tilt without trend/crypto beta."
    else:
        tail = "."
    read = f"Distinctive tilt to <b>{esc(lead)}</b>{also_bit}. Lags {lag}{tail}"

    model = (
        f"Explains <b>{esc(num((r2 or 0) * 100, 0))}%</b> of moves (R²) · conf "
        f"<b>{esc(num((conf or 0) * 100, 0))}%</b> · beta <b>{esc(num(beta, 1))}</b>"
    )
    sid = str(sector.get("id") or "").replace("SECTOR_", "")
    if sector.get("label") and sid:
        sector_line = (
            f"Strongest sector factor: <b>{esc(sector.get('label'))} ({esc(sid)})</b>"
            f" · #{esc(sector.get('rank'))}/{esc(sector.get('total'))}"
        )
    else:
        sector_line = f"Strongest sector factor: <b>{esc(sector.get('label') or '—')}</b>"

    coh = ((fa.get("cohesion") or {}).get("1Y") or {}) if isinstance(fa.get("cohesion"), dict) else {}
    med = coh.get("median_correlation")
    gr = coh.get("global_rank")
    gt = coh.get("global_theme_count")
    cohesion = (
        f"1Y name corr <b>{esc(num(med, 2))}</b>"
        + (f" · #{esc(gr)}/{esc(gt)} themes" if gr is not None else "")
    )

    return [
        ("Model fit", model),
        ("Sector", sector_line),
        ("Read", read),
        ("Cohesion", cohesion),
    ]


# ---------------------------------------------------------------------------
# HTML assembly
# ---------------------------------------------------------------------------


STYLES = r"""
  :root {
    --fg:#e8f0ed; --muted:#8a9a94; --line:rgba(38,252,214,.12);
    --mint:#26fcd6; --mint-dim:rgba(38,252,214,.12);
    --up:#3dde9a; --down:#ff6b7a;
    --sheet-w:1720px; --sheet-h:900px; --hold-cols:1;
  }
  * { box-sizing:border-box; margin:0; padding:0; }
  html, body { background:#0b0b0b; color:var(--fg); font-family:"IBM Plex Sans",system-ui,sans-serif; }
  body {
    min-height:100vh; margin:0; padding:16px; background:#070a0c;
    display:flex; justify-content:center; align-items:flex-start;
    overflow:auto;
  }
  .sheet {
    width:var(--sheet-w); height:var(--sheet-h); overflow:hidden; flex-shrink:0;
    transform-origin:top center;
    padding:10px 8px 8px; display:grid; grid-template-rows:auto auto minmax(0,1fr) auto; gap:6px;
    background: radial-gradient(860px 340px at 8% -12%, rgba(42,207,200,.14), transparent 55%),
      radial-gradient(700px 300px at 100% 0%, rgba(106,125,255,.10), transparent 50%), #070a0c;
    border:1px solid var(--line);
  }
  .top { display:grid; grid-template-columns:auto 1fr auto; align-items:center; gap:10px; }
  .brand { display:flex; align-items:center; gap:8px; }
  .brand img { width:26px; height:26px; object-fit:contain; display:block; flex-shrink:0; }
  .brand-name { font-family:"Space Grotesk",sans-serif; font-weight:600; font-size:11px; letter-spacing:.05em; text-transform:uppercase; color:var(--mint); }
  .brand-sub { font-size:10px; color:var(--muted); }
  h1 { font-family:"Space Grotesk",sans-serif; font-weight:700; font-size:26px; line-height:1.05; letter-spacing:-.02em; }
  a.ext { color:inherit; text-decoration:none; }
  a.ext:hover { color:var(--mint); text-decoration:underline; text-underline-offset:2px; }
  h1 a.ext:hover { text-decoration:none; }
  .brand a.ext:hover { color:var(--mint); }
  .subhead { font-size:10px; color:var(--muted); margin-top:2px; }
  .pills { display:flex; gap:5px; flex-wrap:wrap; justify-content:flex-end; }
  .pill { border:1px solid var(--line); background:rgba(255,255,255,.03); padding:3px 7px; font-size:10px; color:var(--muted); white-space:nowrap; }
  .pill strong { color:var(--fg); }
  .pill.live { border-color:rgba(61,222,154,.35); color:#9dceb8; }
  .pill.live strong { color:var(--up); }
  .perf { display:grid; grid-template-columns:repeat(var(--perf-cols, 7), 1fr); gap:4px; }
  .perf-card { background:var(--mint-dim); border:1px solid var(--line); padding:3px 7px 4px; line-height:1.15; }
  .perf-card .lbl { font-size:8px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); }
  .perf-card .val { font-family:"Space Grotesk",sans-serif; font-size:16px; font-weight:600; line-height:1.1; margin-top:1px; }
  .perf-card .sub { font-size:8px; color:var(--muted); margin-top:1px; }
  .up { color:var(--up); } .down { color:var(--down); } .flat { color:var(--fg); }
  .body { display:grid; grid-template-columns:0.9fr 0.68fr 1.42fr; gap:5px; min-height:0; overflow:hidden; }
  .body.skinny { grid-template-columns:0.95fr 0.75fr 1.3fr; }
  .col { display:flex; flex-direction:column; gap:5px; min-height:0; height:100%; }
  .panel { background:rgba(10,14,18,.78); border:1px solid var(--line); padding:6px 7px; min-height:0; }
  .panel.grow { flex:1 1 auto; display:flex; flex-direction:column; overflow:hidden; min-height:148px; }
  .panel-fixed { flex:0 0 auto; overflow:hidden; }
  .panel h2 { font-family:"Space Grotesk",sans-serif; font-size:10px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; color:var(--mint); margin-bottom:6px; }
  .thesis { font-size:12px; line-height:1.32; color:#d5e2dc; white-space:normal; overflow:visible; }
  .cases { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:5px; }
  .case { font-size:10px; line-height:1.3; color:#d5e2dc; border-left:2px solid var(--line); padding-left:7px; white-space:normal; overflow:visible; }
  .case.bull { border-color:rgba(61,222,154,.55); } .case.bear { border-color:rgba(255,107,122,.55); }
  .case strong { display:block; color:var(--fg); font-size:9px; letter-spacing:.05em; text-transform:uppercase; margin-bottom:2px; }
  .ds-list { display:flex; flex-direction:column; gap:3px; }
  .ds { border-top:1px solid var(--line); padding-top:4px; } .ds:first-child { border-top:0; padding-top:0; }
  .ds-top { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
  .ds-name { font-size:11px; font-weight:600; } .ds-type { font-size:9px; color:var(--muted); white-space:nowrap; }
  .ds-why { font-size:9.5px; line-height:1.22; color:#c5d4ce; margin-top:1px; }
  .ds-meta { font-size:8.5px; line-height:1.2; color:#9eb0a8; margin-top:1px; }
  .ds-meta .ds-k { color:var(--mint); font-weight:600; letter-spacing:.04em; text-transform:uppercase; font-size:7.5px; margin-right:2px; }
  .ds-meta .ds-sep { margin:0 5px; color:var(--muted); }
  .cat-list { display:flex; flex-direction:column; gap:5px; }
  .cat-item { border-top:1px solid var(--line); padding-top:5px; }
  .cat-item:first-child { border-top:0; padding-top:0; }
  .cat-top { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
  .cat-title { font-size:11px; font-weight:600; line-height:1.25; color:var(--fg); }
  .cat-when { font-size:9px; color:var(--mint); white-space:nowrap; font-weight:600; letter-spacing:.03em; text-transform:uppercase; }
  .cat-why { font-size:9.5px; line-height:1.28; color:#c5d4ce; margin-top:2px; }
  .cat-tickers { font-size:8.5px; color:var(--muted); margin-top:2px; }
  .news-list { display:flex; flex-direction:column; gap:5px; min-height:0; }
  .news-item { border-top:1px solid var(--line); padding-top:5px; }
  .news-item:first-child { border-top:0; padding-top:0; }
  .news-top { display:flex; justify-content:space-between; gap:8px; align-items:baseline; }
  .news-title, a.news-title { font-size:11px; font-weight:600; line-height:1.25; color:var(--fg); }
  .news-date { font-size:9px; color:var(--mint); white-space:nowrap; font-weight:600; letter-spacing:.03em; }
  .news-src { font-size:8.5px; color:var(--muted); margin-top:2px; }
  .movers { display:grid; grid-template-columns:1fr 1fr; gap:6px; min-height:0; }
  .movers-col h3 { font-size:8.5px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin-bottom:3px; }
  .mover { display:flex; justify-content:space-between; gap:6px; align-items:baseline;
    border:1px solid var(--line); background:rgba(255,255,255,.02); padding:4px 6px; margin-bottom:3px; font-size:11px; }
  .mover:last-child { margin-bottom:0; }
  .mover .sym { font-weight:600; letter-spacing:.02em; }
  .mover .ret { font-family:"Space Grotesk",sans-serif; font-weight:600; font-size:13px; }
  .watch { margin-top:6px; padding-top:6px; border-top:1px solid var(--line); }
  .watch h3 { font-size:9px; letter-spacing:.06em; text-transform:uppercase; color:var(--muted); margin-bottom:5px; }
  .watch .cats { margin-top:0; }
  .stats { display:grid; grid-template-columns:1fr 1fr; gap:5px; }
  .rev-stats.rev-3 { grid-template-columns: 1fr 1fr 1fr; gap:4px; margin-bottom:4px; }
  .rev-stats.rev-3:last-of-type { margin-bottom:0; }
  .stat { border:1px solid var(--line); background:rgba(255,255,255,.02); padding:4px 6px; }
  .sl { font-size:7.5px; text-transform:uppercase; letter-spacing:.04em; color:var(--muted); line-height:1.15; }
  .sv { font-family:"Space Grotesk",sans-serif; font-weight:600; font-size:14px; }
  .cats { display:flex; flex-wrap:wrap; gap:5px 6px; margin-top:5px; align-content:flex-start; }
  .panel-fixed > .cats { margin-top:0; }
  .cat { display:inline-flex; align-items:center; font-size:8.5px; line-height:1.2; color:#b7c9c1; border:1px solid var(--line); padding:3px 6px; background:rgba(38,252,214,.04); white-space:nowrap; }
  .chart-head { display:flex; justify-content:space-between; align-items:baseline; }
  .legend { display:flex; gap:8px; font-size:9px; color:var(--muted); }
  .legend i { display:inline-block; width:11px; height:2px; vertical-align:middle; margin-right:3px; }
  .legend .t i { background:var(--mint); } .legend .s i { background:rgba(234,242,240,.35); }
  svg.chart { width:100%; height:auto; aspect-ratio:560 / 124; display:block; margin-top:2px; }
  .setup-line { font-size:10.5px; line-height:1.3; color:#d5e2dc; margin-bottom:5px; }
  .setup-chips { display:flex; flex-wrap:wrap; gap:4px; }
  .setup-chip {
    border:1px solid var(--line); background:rgba(255,255,255,.02);
    padding:3px 6px; font-size:9.5px; color:#c5d4ce; line-height:1.2;
  }
  .setup-chip strong { color:var(--fg); font-weight:600; }
  .panel.grow.keywords { min-height:0; overflow:hidden; }
  .keywords .cats { margin-top:0; gap:4px 5px; align-content:flex-start; }
  .fac.pos, .fac.neg { padding:3px 5px; margin-bottom:2px; }
  .fac-read { margin-top:5px; display:flex; flex-direction:column; gap:3px; }
  .fac-read-line { display:grid; grid-template-columns:58px 1fr; column-gap:6px; align-items:start; font-size:9px; line-height:1.28; color:#b7c9c1; }
  .fac-read-line b { color:var(--fg); font-weight:600; }
  .fac-k { color:var(--mint); font-size:8px; font-weight:600; letter-spacing:.05em; text-transform:uppercase; padding-top:1px; }
  .fac-v { min-width:0; }
  .facs { display:grid; grid-template-columns:1fr 1fr; gap:5px; }
  .fac-col h3 { font-size:8.5px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); margin-bottom:3px; }
  .fac { display:flex; justify-content:space-between; gap:4px; padding:4px 6px; margin-bottom:3px; border:1px solid var(--line); font-size:10px; background:rgba(255,255,255,.02); }
  .fac.pos { border-left:2px solid var(--up); } .fac.neg { border-left:2px solid var(--down); }
  .rk { color:var(--muted); font-size:9px; white-space:nowrap; }
  .holds-head { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:4px; flex-shrink:0; }
  .holds-head h2 { margin:0; } .holds-head span { font-size:9px; color:var(--muted); }
  .holds {
    display:grid; grid-template-columns:repeat(var(--hold-cols), 1fr);
    column-gap:12px; row-gap:0; flex:1 1 auto; align-content:start;
    grid-auto-rows:auto; min-height:0; overflow:hidden; height:100%;
  }
  .h {
    display:flex; gap:7px; align-items:flex-start; min-width:0;
    border-top:1px solid var(--line); padding:5px 0 4px;
  }
  .h img { width:20px; height:20px; border-radius:3px; background:#fff; object-fit:contain; flex-shrink:0; margin-top:2px; }
  .h-main { min-width:0; flex:1; display:flex; flex-direction:column; min-height:0; }
  .h-top { display:flex; align-items:baseline; gap:6px; flex-shrink:0; }
  .sym { font-family:"Space Grotesk",sans-serif; font-weight:700; font-size:15px; letter-spacing:-0.01em; }
  .tier { font-size:8px; color:var(--mint); border:1px solid rgba(38,252,214,.35); padding:0 3px; position:relative; top:-1px; }
  .wgt { margin-left:auto; font-family:"Space Grotesk",sans-serif; font-weight:600; font-size:12px; }
  .ytd { font-size:11px; min-width:44px; text-align:right; font-weight:500; }
  .note {
    margin-top:2px; font-size:10.5px; line-height:1.3; color:#9aada5;
    white-space:normal; overflow:visible; min-height:0;
    overflow-wrap:break-word; word-break:normal;
  }
  .h-rest {
    grid-column:1 / -1; flex-shrink:0; min-height:0;
    border-top:1px solid var(--line); padding:6px 0 2px;
    display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;
    font-size:10.5px; line-height:1.35; color:#b7c9c1;
  }
  .h-rest-label { color:var(--mint); font-weight:600; letter-spacing:.04em; text-transform:uppercase; font-size:9px; }
  .h-rest-ticks { min-width:0; flex:1; color:#c5d4ce; }
  .h-rest-meta { margin-left:auto; color:var(--muted); font-size:9.5px; white-space:nowrap; }
  .foot { display:flex; justify-content:space-between; gap:10px; padding-top:5px; border-top:1px solid var(--line); font-size:9px; color:var(--muted); background:#070a0c; position:relative; z-index:2; flex-shrink:0; }
  @media print {
    @page { size:1720px 900px; margin:0; }
    html, body { width:1720px; height:900px; background:#000; }
    body { padding:0; display:block; } .sheet { border:none; }
  }
""".strip()


def live_script(slug: str) -> str:
    return f"""
<script>
(function () {{
  var SLUG = {json.dumps(slug)};
  var POLL_MS = 60000;
  var METRICS = ["1D", "10D", "IranWar", "YTD", "Period", "2Y", "5Y", "10Y"];

  function bases() {{
    var out = [];
    var loc = window.location;
    if (loc.protocol === "http:" || loc.protocol === "https:") {{
      if (/^(localhost|127\\.0\\.0\\.1)$/.test(loc.hostname)) {{
        out.push(loc.origin + "/stockthemes-data");
      }}
    }}
    out.push("http://localhost:3000/stockthemes-data");
    out.push("http://127.0.0.1:3000/stockthemes-data");
    out.push("https://storage.stockthemes.ai");
    return out.filter(function (b, i, a) {{ return a.indexOf(b) === i; }});
  }}

  function fmtPct(v) {{
    if (v == null || !isFinite(Number(v))) return "—";
    var n = Number(v);
    return (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
  }}
  function cls(v) {{
    var n = Number(v);
    if (!isFinite(n) || Math.abs(n) < 0.05) return "flat";
    return n > 0 ? "up" : "down";
  }}
  function fmtEt(iso) {{
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    var parts = new Intl.DateTimeFormat("en-US", {{
      timeZone: "America/New_York",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "numeric", minute: "2-digit", hour12: true
    }}).formatToParts(d);
    var pick = function (t) {{
      return (parts.find(function (p) {{ return p.type === t; }}) || {{}}).value || "";
    }};
    return pick("year") + "-" + pick("month") + "-" + pick("day") + " " +
      pick("hour") + ":" + pick("minute") + " " + pick("dayPeriod") + " ET";
  }}

  async function getJson(url) {{
    var res = await fetch(url, {{ cache: "no-store" }});
    if (!res.ok) throw new Error(url + " " + res.status);
    return res.json();
  }}

  async function loadPair() {{
    var lastErr;
    var list = bases();
    for (var i = 0; i < list.length; i++) {{
      var base = list[i].replace(/\\/$/, "");
      try {{
        var theme = await getJson(base + "/themes/" + SLUG + ".price_returns.v0.json");
        var spy = await getJson(base + "/spy_snapshot.v0.json");
        return {{ theme: theme, spy: spy, base: base }};
      }} catch (e) {{ lastErr = e; }}
    }}
    throw lastErr || new Error("live fetch failed");
  }}

  function apply(payload) {{
    var tm = (payload.theme.compare_returns && payload.theme.compare_returns.metrics) || {{}};
    var sm = payload.spy.metrics || {{}};
    var asOf = payload.theme.ticker_performance_as_of || payload.theme.as_of || payload.spy.as_of;
    var el = document.getElementById("live-asof");
    if (el && asOf) el.textContent = fmtEt(asOf);

    METRICS.forEach(function (key) {{
      var card = document.querySelector('.perf-card[data-m="' + key + '"]');
      if (!card) return;
      var val = card.querySelector(".val");
      var sub = card.querySelector(".sub");
      if (val && tm[key] != null) {{
        val.textContent = fmtPct(tm[key]);
        val.className = "val " + cls(tm[key]);
      }}
      if (sub && sm[key] != null) sub.textContent = "SPY " + fmtPct(sm[key]);
    }});
  }}

  async function tick() {{
    var pill = document.querySelector(".pill.live");
    try {{
      var payload = await loadPair();
      apply(payload);
      if (pill) pill.title = "Live · " + payload.base + " · refreshes every 60s";
    }} catch (e) {{
      if (pill) {{
        pill.title = "Live refresh blocked — open via http://localhost:3000/tear-sheets/… (npm run dev)";
      }}
      console.warn("[tear-sheet live]", e);
    }}
  }}

  tick();
  setInterval(tick, POLL_MS);
}})();
</script>
""".strip()


def render(
    bundle: dict[str, Any],
    *,
    holdings: int | None = None,
    skinny: bool = False,
) -> str:
    hold_cap = int(holdings) if holdings is not None else HOLD_CAP
    hold_cap = max(1, min(hold_cap, 40))
    slug = bundle["slug"]
    theme = bundle["theme"]
    pr = bundle["price_returns"]
    spy = bundle["spy"]
    fp = bundle["factor_profile"]
    qr = bundle["quality_risk"]
    rev = bundle["revenue"]
    notes = {c["ticker"]: c.get("ticker_note") for c in ((bundle.get("notes") or {}).get("constituents") or [])}
    row = overview_row(bundle)

    name = theme.get("name") or slug
    group = group_title(theme.get("group_slug"))
    rank = bundle.get("rank_10d") or theme.get("rank_10d") or {}
    n_names = theme.get("ticker_count") or len(theme.get("constituents") or [])
    thesis = (theme.get("theme_thesis") or {}).get("thesis") or ""
    bull = ((theme.get("theme_thesis") or {}).get("bull_case") or ["—"])[0]
    bear = ((theme.get("theme_thesis") or {}).get("bear_case") or ["—"])[0]

    tm = ((pr.get("compare_returns") or {}).get("metrics") or {})
    sm = spy.get("metrics") or {}

    perf_keys: list[tuple[str, str]] = []
    for key, lbl in PERF_ORDER:
        # Always show core windows; optional long horizons only when we have a print.
        if key in ("10Y",) and tm.get(key) is None and sm.get(key) is None:
            continue
        perf_keys.append((key, lbl))
    perf_cols = max(len(perf_keys), 1)
    perf_html = "".join(
        f'<div class="perf-card" data-m="{esc(key)}"><div class="lbl">{esc(lbl)}</div>'
        f'<div class="val {pct_cls(tm.get(key))}">{esc(pct(tm.get(key)))}</div>'
        f'<div class="sub">SPY {esc(pct(sm.get(key)))}</div></div>'
        for key, lbl in perf_keys
    )

    # Marketing left column: upcoming catalysts (stockcontext). Keywords stay mid-col for full.
    catalysts = pick_top_catalysts(bundle, n=3)
    cat_blocks = []
    for c in catalysts:
        tick = f'<div class="cat-tickers">{esc(c["tickers"])}</div>' if c.get("tickers") else ""
        why = f'<div class="cat-why">{esc(c["why"])}</div>' if c.get("why") else ""
        cat_blocks.append(
            "<div class=\"cat-item\">"
            f"<div class=\"cat-top\"><span class=\"cat-title\">{esc(c['title'])}</span>"
            f"<span class=\"cat-when\">{esc(c['timing'])}</span></div>"
            f"{why}{tick}</div>"
        )
    keywords = build_keywords(row)
    kw_html = "".join(f'<span class="cat">{esc(k)}</span>' for k in keywords)

    # revenue
    s = rev.get("summary") or {}
    labels = (qr.get("column_labels") or {}).get("fiscal_ebitda") or {}
    revs = rev.get("summary_revisions") or {}
    delta = revs.get("growth_delta_bps")
    delta_s = f"{int(delta):+d} bps" if delta is not None else "—"

    def rstat(label: str, val: str) -> str:
        return f'<div class="stat"><div class="sl">{esc(label)}</div><div class="sv">{esc(val)}</div></div>'

    rev_html = (
        '<div class="stats rev-stats rev-3">'
        + rstat("LQ Act Rev Growth", pct(s.get("lq_rev_act_pct")))
        + rstat("CQ Est Rev Growth", pct(s.get("cq_rev_est_pct")))
        + rstat("NQ Est Rev Growth", pct(s.get("nq_rev_est_pct")))
        + "</div>"
        + '<div class="stats rev-stats rev-3">'
        + rstat(f"{labels.get('ly', 'LY')} Act Rev Growth", pct(s.get("ly_rev_act_pct")))
        + rstat(f"{labels.get('cy', 'CY')} Est Rev Growth", pct(s.get("cy_rev_est_pct")))
        + rstat(f"{labels.get('ny', 'NY')} Est Rev Growth", pct(s.get("ny_rev_est_pct")))
        + "</div>"
        + '<div class="stats rev-stats rev-3">'
        + rstat("Trail 3Y CAGR", pct(s.get("trail_3y_cagr_pct")))
        + rstat("Fwd 3Y CAGR", pct(s.get("fwd_3y_cagr_pct")))
        + rstat("PS NTM", num(s.get("ps_ratio_ntm"), 1))
        + rstat("PSG fwd", num(s.get("psg_fwd"), 1))
        + rstat("Rev Δ lock-q", delta_s)
        + rstat("EV/Sales NTM", num(s.get("ev_sales_ntm"), 1))
        + "</div>"
    )

    # quality
    qsum = qr.get("summary") or {}
    qttm = (qsum.get("quarterly") or {}).get("ttm") or {}
    fisc = qsum.get("fiscal_ebitda") or {}
    risk = qsum.get("risk") or {}
    coh = (((bundle.get("factor_attribution") or {}).get("cohesion") or {}).get("1Y") or {})
    constituents = merge_constituent_weights(bundle)
    top5 = sum(float(c.get("weight_pct") or 0) for c in constituents[:5])
    quality_stats = [
        ("Gross TTM", pct(qttm.get("gross_pct"))),
        ("EBITDA TTM", pct(qttm.get("ebitda_pct"))),
        (f"{labels.get('cy', 'CY')} EBITDA", pct((fisc.get("cy") or {}).get("ebitda_pct"))),
        (f"{labels.get('ny', 'NY')}e", pct((fisc.get("ny") or {}).get("ebitda_pct"))),
        ("1Y name corr", num(coh.get("median_correlation"), 2)),
        ("Debt/EBITDA", num(risk.get("debt_to_ebitda"), 1)),
        ("Altman Z", num(risk.get("altman_z_score"), 1)),
        ("Top 5 wgt", f"{top5:.0f}%"),
    ]
    quality_html = "".join(
        f'<div class="stat"><div class="sl">{esc(a)}</div><div class="sv">{esc(b)}</div></div>'
        for a, b in quality_stats
    )

    # factors
    pos = fp.get("factors_positive") or []
    neg = fp.get("factors_negative") or []

    def fac_row(item: dict[str, Any], kind: str) -> str:
        return (
            f'<div class="fac {kind}"><span>{esc(short_factor_label(item.get("label", "")))}</span>'
            f'<span class="rk">#{esc(item.get("rank"))}/{esc(item.get("total"))}</span></div>'
        )

    fac_pos = "".join(fac_row(x, "pos") for x in pos[:3])
    fac_neg = "".join(fac_row(x, "neg") for x in neg[:3])
    read_lines = "".join(
        f'<div class="fac-read-line"><span class="fac-k">{esc(k)}</span><span class="fac-v">{v}</span></div>'
        for k, v in factor_read(bundle)
    )

    # holdings — detail cards for the top names; overflow goes to a compact Also row
    # (tickers only, no note boxes) so long blurbs never collide.
    n_all = len(constituents)
    # Detail cards need a weight and/or note — bare shells (ANT/INOD) go to Also.
    detailed = [
        c
        for c in constituents
        if c.get("weight_pct") is not None or (notes.get(c.get("ticker") or "") or "").strip()
    ]
    thin = [c for c in constituents if c not in detailed]
    # 2-col panel has room for ~18 note cards; rest → Also.
    detail_cap = min(max(hold_cap, 18), 18, len(detailed))
    shown = detailed[:detail_cap]
    rest = detailed[detail_cap:] + thin

    ytd_by = {
        c.get("ticker"): ((c.get("price_returns") or {}).get("metrics") or {}).get("YTD")
        for c in (pr.get("constituents") or [])
    }
    holds = []
    for c in shown:
        t = c.get("ticker") or ""
        logo = c.get("logo_url") or f"{CDN}/logos/v0/{t}.png"
        ytd = ytd_by.get(t)
        note = notes.get(t) or ""
        holds.append(
            f'<div class="h"><img src="{esc(logo)}" alt="" onerror="this.style.opacity=0"/>'
            f'<div class="h-main"><div class="h-top">'
            f'<span class="sym">{a_href(stock_url(t), display_ticker(t))}</span>'
            f'<span class="wgt">{esc(num(c.get("weight_pct"), 1))}%</span>'
            f'<span class="ytd {pct_cls(ytd)}">{esc(pct(ytd))}</span></div>'
            f'<div class="note">{esc(note)}</div></div></div>'
        )

    rest_html = ""
    if rest:
        ticks = " · ".join(
            a_href(stock_url(c.get("ticker") or ""), display_ticker(c.get("ticker") or ""))
            for c in rest
            if c.get("ticker")
        )
        rest_w = 0.0
        for c in rest:
            try:
                rest_w += float(c.get("weight_pct") or 0)
            except (TypeError, ValueError):
                pass
        rest_meta = f"{len(rest)} · {rest_w:.1f}%"
        rest_html = (
            f'<div class="h-rest"><span class="h-rest-label">Also</span>'
            f'<span class="h-rest-ticks">{ticks}</span>'
            f'<span class="h-rest-meta">{esc(rest_meta)}</span></div>'
        )
        holds.append(rest_html)

    live_asof_label = fmt_live_asof(
        pr.get("ticker_performance_as_of") or pr.get("as_of") or spy.get("as_of")
    )
    uni = f"#{rank.get('universe_rank')}/{rank.get('universe_total')}" if rank.get("universe_rank") is not None else "—"
    grp = f"#{rank.get('group_rank')}/{rank.get('group_total')}" if rank.get("group_rank") is not None else "—"

    body_cls = "body skinny" if skinny else "body"
    # Left column after thesis: catalysts, then fill remaining height with
    # recent news (≤60d) — keywords backup if nothing fresh.
    news_items = pick_recent_news(bundle, n=3, max_age_days=60)
    news_blocks = []
    for item in news_items:
        src = f'<div class="news-src">{esc(item["source"])}</div>' if item.get("source") else ""
        if item.get("url"):
            title_html = a_href(item["url"], item["title"], cls="ext news-title")
        else:
            title_html = f'<span class="news-title">{esc(item["title"])}</span>'
        news_blocks.append(
            "<div class=\"news-item\">"
            f"<div class=\"news-top\">{title_html}"
            f"<span class=\"news-date\">{esc(item['date'])}</span></div>"
            f"{src}</div>"
        )
    left_parts: list[str] = []
    if cat_blocks:
        left_parts.append(
            '<div class="panel panel-fixed"><h2>Upcoming catalysts</h2>'
            f'<div class="cat-list">{"".join(cat_blocks)}</div></div>'
        )
    if news_blocks:
        left_parts.append(
            '<div class="panel grow"><h2>Recent news</h2>'
            f'<div class="news-list">{"".join(news_blocks)}</div></div>'
        )
    elif kw_html:
        left_parts.append(
            '<div class="panel grow keywords"><h2>Theme Keywords</h2>'
            f'<div class="cats">{kw_html}</div></div>'
        )
    left_extra = "".join(left_parts)

    # Mid column: 3 up / 3 down theme movers (prefer 3M).
    move_horizon, move_ups, move_downs = pick_theme_movers(bundle, metric="3M", n=3)

    def mover_row(item: dict[str, Any]) -> str:
        t = item["ticker"]
        return (
            f'<div class="mover"><span class="sym">{a_href(stock_url(t), display_ticker(t))}</span>'
            f'<span class="ret {pct_cls(item["ret"])}">{esc(pct(item["ret"]))}</span></div>'
        )

    mid_movers = ""
    if move_ups or move_downs:
        mid_movers = (
            f'<div class="panel grow"><h2>Theme movers · {esc(move_horizon)}</h2>'
            '<div class="movers">'
            f'<div class="movers-col"><h3>Top</h3>{"".join(mover_row(x) for x in move_ups)}</div>'
            f'<div class="movers-col"><h3>Bottom</h3>{"".join(mover_row(x) for x in move_downs)}</div>'
            "</div></div>"
        )
    brand_sub = "Snapshots · skinny" if skinny else "Snapshots"
    hold_n = len(shown)
    # Prefer 2 cols when we have enough detailed cards to use the width.
    hold_cols = 2 if hold_n >= 8 else 1
    holds_cls = "holds"
    head_bits = f"Wgt · YTD · {hold_n}/{n_all} names"
    if rest:
        head_bits = f"Wgt · YTD · {hold_n} detailed · {n_all} names"
    logo_uri = logo_data_uri()
    logo_img = (
        f'<img src="{logo_uri}" alt=""/>' if logo_uri else ""
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"/>
<title>Snapshot — {esc(name)}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet"/>
<style>
{STYLES}
</style>
</head>
<body>
  <div class="sheet" id="sheet" style="--hold-cols:{hold_cols};--perf-cols:{perf_cols}">
    <div class="top">
      <div class="brand"><a class="ext" href="{esc(SITE)}/" target="_blank" rel="noopener noreferrer">{logo_img}<div><div class="brand-name">stockthemes.ai</div><div class="brand-sub">{esc(brand_sub)}</div></div></a></div>
      <div><h1>{a_href(theme_url(slug), name)}</h1><div class="subhead">{esc(group)} · Manual theme weights · Indexed vs SPY</div></div>
      <div class="pills">
        <div class="pill live">Live returns <strong id="live-asof">{esc(live_asof_label)}</strong></div>
        <div class="pill"><strong>{esc(n_names)}</strong> names</div>
        <div class="pill">10D <strong>{esc(uni)}</strong></div>
        <div class="pill">Group <strong>{esc(grp)}</strong></div>
      </div>
    </div>
    <div class="perf">{perf_html}</div>
    <div class="{body_cls}">
      <div class="col">
        <div class="panel panel-fixed" title="1Y chart: EOD path with today spliced from live theme 1D (same source as 1D card).">
          <div class="chart-head"><h2 style="margin:0">1Y performance</h2><div class="legend"><span class="t" title="EOD through last close + live 1D on today"><i></i>Theme</span><span class="s" title="EOD through last close + live 1D on today"><i></i>SPY</span></div></div>
          {build_chart_svg(bundle)}
        </div>
        <div class="panel panel-fixed"><h2>Thesis</h2><p class="thesis">{esc(thesis)}</p>
          <div class="cases"><div class="case bull"><strong>Bull</strong>{esc(bull)}</div><div class="case bear"><strong>Bear</strong>{esc(bear)}</div></div></div>
        {left_extra}
      </div>
      <div class="col">
        <div class="panel panel-fixed"><h2>Theme Revenue</h2>{rev_html}</div>
        <div class="panel panel-fixed"><h2>Theme Quality &amp; Setup</h2><div class="stats">{quality_html}</div></div>
        <div class="panel panel-fixed"><h2>Theme Factor Tilt</h2>
          <div class="facs"><div class="fac-col"><h3>Highest Co-Move</h3>{fac_pos}</div><div class="fac-col"><h3>Lowest Co-Move</h3>{fac_neg}</div></div>
          <div class="fac-read">{read_lines}</div></div>
        {mid_movers}
      </div>
      <div class="col">
        <div class="panel grow">
          <div class="holds-head"><h2>Who’s in &amp; why</h2><span>{esc(head_bits)}</span></div>
          <div class="{holds_cls}">{''.join(holds)}</div>
        </div>
      </div>
    </div>
    <div class="foot"><div>Informational only — not investment advice. Live returns · manual theme weights.</div><div style="white-space:nowrap">{a_href(theme_url(slug), f"stockthemes.ai/themes/{slug}")}</div></div>
  </div>
<script>
(function () {{
  function fitSheet() {{
    var sheet = document.getElementById("sheet");
    if (!sheet) return;
    var pad = 32;
    var sw = 1720, sh = 900;
    var sx = (window.innerWidth - pad) / sw;
    var sy = (window.innerHeight - pad) / sh;
    var scale = Math.min(1, sx, sy);
    sheet.style.transform = "scale(" + scale + ")";
    // Keep layout height so page scroll matches scaled visual.
    sheet.style.marginBottom = scale < 1 ? ((sh * (scale - 1)) + "px") : "0";
  }}
  fitSheet();
  window.addEventListener("resize", fitSheet);
}})();
</script>
{live_script(slug)}
</body>
</html>
"""


def main() -> int:
    ap = argparse.ArgumentParser(description="Build a stockthemes Snapshot tear sheet")
    ap.add_argument("--slug", required=True, help="Theme slug")
    ap.add_argument(
        "--out",
        help="Output HTML path (default: tear-sheets/out/<slug>.html)",
    )
    ap.add_argument(
        "--offline",
        action="store_true",
        help="Use cached _data only (no CDN fetch)",
    )
    ap.add_argument(
        "--also-v6",
        action="store_true",
        help="Also write ai-governance-v6.html when slug is the AI Governance theme",
    )
    ap.add_argument(
        "--holdings",
        type=int,
        default=HOLD_CAP,
        help=f"Max holdings rows (default {HOLD_CAP})",
    )
    ap.add_argument(
        "--skinny",
        action="store_true",
        help="Omit datasets / keywords / where-to-watch panels",
    )
    ap.add_argument(
        "--auto-skinny",
        action="store_true",
        help="Use skinny template when writeup checklist is incomplete",
    )
    args = ap.parse_args()
    slug = args.slug.strip().strip("/")
    print(f"fetching {slug} …", flush=True)
    bundle = load_bundle(slug, offline=args.offline)
    writeup = assess_writeup(bundle)
    skinny = bool(args.skinny)
    if args.auto_skinny and not writeup["complete"]:
        skinny = True
        print(
            f"auto-skinny: missing {', '.join(writeup['missing'])}",
            file=sys.stderr,
        )
    elif not writeup["complete"]:
        print(
            f"writeup incomplete: missing {', '.join(writeup['missing'])}",
            file=sys.stderr,
        )
    html_out = render(bundle, holdings=args.holdings, skinny=skinny)
    out = Path(args.out) if args.out else ROOT / "out" / f"{slug}.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html_out)
    mode = "skinny" if skinny else "full"
    print(f"wrote {out} ({len(html_out):,} bytes) [{mode}, holdings={args.holdings}]")

    if args.also_v6 and slug == "business-services-26-ai-governance-trust-compliance":
        for alias in ("ai-governance-v6.html", "ai-governance-trust-compliance.html"):
            alias_path = ROOT / alias
            alias_path.write_text(html_out)
            print(f"wrote {alias_path}")

    try:
        rel = out.relative_to(ROOT)
    except ValueError:
        rel = out.name
    print(f"open: http://localhost:3000/tear-sheets/{rel}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
