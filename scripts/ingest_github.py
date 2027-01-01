#!/usr/bin/env python3
"""
BLACK BOX 2026 — Real GitHub + DEV.to 2026 Archive Ingester
Zero third-party dependencies (uses Python standard library only).

Usage:
    python scripts/ingest_github.py --github YOUR_GITHUB --dev YOUR_DEV_HANDLE

Optional env var for higher GitHub rate limit / private repos:
    GITHUB_TOKEN=ghp_... python scripts/ingest_github.py --github YOUR_GITHUB --dev YOUR_DEV_HANDLE
"""

import argparse
import datetime as dt
import hashlib
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
SKIES = [
    "WINTER OVERCAST", "HIGH CIRRUS", "LOW STRATUS", "QUIET FOG",
    "CROSSWIND CLEAR", "SUMMER HAZE", "CUMULUS SCATTER", "STORM CELL",
    "CLEAR AUTUMN", "JET STREAM", "SLATE TWILIGHT", "COLD CLEAR",
]
YEAR = 2026


def fetch_json(url: str, token: str | None = None):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "black-box-2026-ingester"}
    if token and "api.github.com" in url:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        print(f"[WARN] HTTP {e.code} for {url}", file=sys.stderr)
        return None


def parse_iso(s: str | None) -> dt.datetime | None:
    if not s:
        return None
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def build_archive(gh_user: str, dev_user: str | None, token: str | None) -> dict:
    user = fetch_json(f"https://api.github.com/users/{gh_user}", token)
    if not user:
        raise RuntimeError(f"Could not fetch GitHub user @{gh_user}")

    repos = fetch_json(f"https://api.github.com/users/{gh_user}/repos?per_page=100&sort=pushed", token) or []
    events = fetch_json(f"https://api.github.com/users/{gh_user}/events/public?per_page=100", token) or []
    dev_posts = []
    if dev_user:
        raw_posts = fetch_json(f"https://dev.to/api/articles?username={dev_user}&per_page=100", None) or []
        dev_posts = [p for p in raw_posts if (p.get("published_at") or "").startswith(f"{YEAR}-")]

    own_repos = [r for r in repos if not r.get("fork")]
    repos_2026 = [
        r for r in own_repos
        if (r.get("created_at") or "").startswith(f"{YEAR}-")
        or (r.get("pushed_at") or "").startswith(f"{YEAR}-")
    ]

    buckets = [
        {
            "month": MONTHS[i],
            "index": i,
            "events": 0,
            "altitude": 6000,
            "turbulence": 12,
            "late_night": 15,
            "takeoffs": 0,
            "landings": 0,
            "aborts": 0,
            "sky": SKIES[i],
            "visibility_km": 12,
            "note": "",
        }
        for i in range(12)
    ]

    safe_landings = 0
    aborted = 0
    in_flight = 0
    takeoffs = 0
    lifespans = []
    lang_counts: dict[str, int] = {}
    incidents = []
    active_dates: set[str] = set()
    late_night = 0
    ev_sample = 0

    for r in repos_2026:
        c = parse_iso(r.get("created_at"))
        p = parse_iso(r.get("pushed_at") or r.get("updated_at"))
        if not c or not p:
            continue
        life = max(0, (p - c).days)
        lifespans.append(life)
        lang = r.get("language")
        if lang:
            lang_counts[lang] = lang_counts.get(lang, 0) + 1

        c_m = c.month - 1 if c.year == YEAR else p.month - 1
        p_m = p.month - 1 if p.year == YEAR else 11
        if c.year == YEAR:
            buckets[c_m]["takeoffs"] += 1
            takeoffs += 1
            active_dates.add(c.date().isoformat())
        active_dates.add(p.date().isoformat())
        buckets[p_m]["events"] += max(2, min(20, 4 + int((r.get("stargazers_count") or 0) * 0.2)))

        landed = bool(r.get("homepage") or (r.get("stargazers_count", 0) >= 1 and life >= 7) or r.get("has_pages") or life >= 30)
        is_abort = c.year == YEAR and life <= 5 and r.get("stargazers_count", 0) == 0 and not r.get("homepage")

        if landed:
            safe_landings += 1
            buckets[p_m]["landings"] += 1
        elif is_abort:
            aborted += 1
            buckets[c_m]["aborts"] += 1
        else:
            in_flight += 1

    for ev in events:
        d = parse_iso(ev.get("created_at"))
        if not d:
            continue
        ev_sample += 1
        if d.hour >= 22 or d.hour < 4:
            late_night += 1
        if d.year == YEAR:
            buckets[d.month - 1]["events"] += 2
            active_dates.add(d.date().isoformat())

    for post in dev_posts:
        d = parse_iso(post.get("published_at"))
        if not d:
            continue
        buckets[d.month - 1]["events"] += 5
        buckets[d.month - 1]["landings"] += 1
        active_dates.add(d.date().isoformat())
        if len(incidents) < 12:
            incidents.append({
                "id": f"DEV-{len(incidents)+1:03d}",
                "date": d.date().isoformat(),
                "utc": d.strftime("%H:%M UTC"),
                "month_index": d.month - 1,
                "type": "LANDING",
                "callsign": "DEV-POST",
                "squawk": "4226",
                "flight_level": "FL240",
                "route": "DRAFT → PUB",
                "title": post.get("title", "Published DEV Post")[:72],
                "telemetry": f"{post.get('positive_reactions_count', 0)} reactions · {post.get('comments_count', 0)} comments",
                "transcript": [
                    {"t": d.strftime("%H:%M:%S"), "src": "PILOT", "msg": "Published article on DEV Community."},
                    {"t": "URL", "src": "GND", "msg": post.get("url", "")},
                ],
                "reflection": "Add your personal unedited note about writing this post in data/archive.json.",
                "lesson": "Shipping words is a landing too.",
                "repo_hint": post.get("url", ""),
            })

    # Add GitHub landing/abort strips
    for r in sorted(repos_2026, key=lambda x: x.get("stargazers_count", 0), reverse=True)[:4]:
        if len(incidents) >= 12:
            break
        p = parse_iso(r.get("pushed_at") or r.get("created_at"))
        c = parse_iso(r.get("created_at"))
        if not p or not c:
            continue
        life = max(0, (p - c).days)
        kind = "ABORT" if (c.year == YEAR and life <= 5 and r.get("stargazers_count", 0) == 0 and not r.get("homepage")) else "LANDING"
        incidents.append({
            "id": f"GH-{len(incidents)+1:03d}",
            "date": p.date().isoformat(),
            "utc": p.strftime("%H:%M UTC"),
            "month_index": (p.month - 1) if p.year == YEAR else 11,
            "type": kind,
            "callsign": r["name"].upper()[:12],
            "squawk": "7600" if kind == "ABORT" else "4100",
            "flight_level": "FL090" if kind == "ABORT" else "FL260",
            "route": "NEW → STOP" if kind == "ABORT" else "CODE → PUB",
            "title": f"{r['name']} — {'Short Hop' if kind == 'ABORT' else 'Active Ship'}",
            "telemetry": f"★ {r.get('stargazers_count', 0)} · {r.get('language') or 'Mixed'} · {life}d lifespan",
            "transcript": [
                {"t": c.strftime("%H:%M:%S"), "src": "PILOT", "msg": f"Initialized {r['full_name']}."},
                {"t": p.strftime("%H:%M:%S"), "src": "RADAR", "msg": r.get("description") or "No repo description provided."},
            ],
            "reflection": "Replace this auto-note with the real story of what broke or surprised you.",
            "lesson": "Honest notes beat spotless commit charts.",
            "repo_hint": r["full_name"],
        })

    # Compute silence & streak from observed dates
    sorted_dates = sorted(dt.date.fromisoformat(s) for s in active_dates)
    longest_silence = 0
    longest_streak = 1 if sorted_dates else 0
    cur_streak = 1
    for i in range(1, len(sorted_dates)):
        gap = (sorted_dates[i] - sorted_dates[i - 1]).days
        if gap == 1:
            cur_streak += 1
            longest_streak = max(longest_streak, cur_streak)
        else:
            cur_streak = 1
            longest_silence = max(longest_silence, gap - 1)

    late_pct = round(100 * late_night / ev_sample) if ev_sample else 30
    max_ev = max([10] + [b["events"] for b in buckets])
    for b in buckets:
        b["altitude"] = round(6000 + (b["events"] / max_ev) * 31000)
        b["turbulence"] = min(96, round(12 + (b["events"] / max_ev) * 58 + late_pct * 0.25))
        b["late_night"] = min(95, max(5, round(late_pct * (0.65 + (b["events"] / max_ev) * 0.55))))
        b["visibility_km"] = max(3, round(22 - b["turbulence"] * 0.16))
        b["note"] = f"{b['takeoffs']} takeoff(s), {b['landings']} landing(s), {b['aborts']} abort(s) in {b['month']} 2026."

    top_lang = max(lang_counts, key=lang_counts.get) if lang_counts else "MULTI"
    total_events = sum(b["events"] for b in buckets)
    sorted_life = sorted(lifespans)
    median_life = sorted_life[len(sorted_life) // 2] if sorted_life else 0
    peak_month = max(buckets, key=lambda x: x["events"])["month"]
    digest = hashlib.sha256(f"{gh_user}:{YEAR}:{total_events}:{safe_landings}".encode()).hexdigest()[:16].upper()

    return {
        "schema_version": "1.0.0",
        "is_sample": False,
        "flight": {
            "callsign": f"{gh_user.upper()[:6]}-26",
            "pilot_name": (user.get("name") or gh_user).upper()[:26],
            "github_username": gh_user,
            "dev_username": dev_user or "",
            "origin": "JAN26",
            "destination": "DEC26",
            "aircraft": f"{top_lang.upper()} / GH",
            "squawk": "7700" if late_pct >= 45 else "4210",
            "status": "CLEAR CRUISE" if safe_landings >= 5 else "LANDED SAFE",
            "recorded_at": dt.datetime.now(dt.timezone.utc).isoformat(),
            "seal_hash": f"SHA256:{digest}",
            "summary_line": f"Real 2026 flight log for @{gh_user}: {len(repos_2026)} repos, {len(dev_posts)} DEV posts, {safe_landings} landed, {aborted} aborted.",
        },
        "snowflake_meta": {
            "mode": "reference_preview",
            "warehouse": "COMPUTE_WH",
            "database": "BLACKBOX_2026",
            "schema": "TELEMETRY",
            "retention_days": 90,
            "verified_query_ids": {
                "asof_altitude": None,
                "turbulence_peak": None,
                "time_travel_rescue": None,
                "fleet_percentiles": None,
                "cortex_summary": None,
            },
        },
        "metrics": {
            "total_events": total_events,
            "active_days": len(active_dates),
            "takeoffs": takeoffs,
            "safe_landings": safe_landings,
            "aborted_flights": aborted,
            "in_flight": in_flight,
            "late_night_pct": late_pct,
            "longest_silence_days": longest_silence,
            "longest_streak_days": longest_streak,
            "median_repo_lifespan_days": median_life,
            "peak_month": peak_month,
            "fleet_percentiles": {
                "late_night_pct": min(99, max(10, round(late_pct * 1.6))),
            },
        },
        "monthly_telemetry": buckets,
        "incidents": incidents or [],
        "time_travel_demo": {
            "statement_label": f"SHA-{digest[:8]}",
            "table": "BLACKBOX_2026.TELEMETRY.REPO_LIFECYCLE",
            "before_ts": "2026-05-17 22:55:09 UTC",
            "after_ts": "2026-05-17 22:55:11 UTC",
            "rescued_row": {
                "REPO_ID": repos_2026[0]["full_name"] if repos_2026 else f"{gh_user}/archive",
                "STATUS": "ARCHIVED",
                "LIFESPAN_DAYS": median_life,
                "COMMITS": total_events,
                "LAST_NOTE": "Run snowflake/03_time_travel_rescue.sql to record your real Query ID.",
                "DELETED_AT": "PENDING",
            },
        },
        "fleet_comparison": [
            {"metric": "Late-night UTC sample", "pilot_value": late_pct, "fleet_median": 23, "unit": "%", "percentile": min(99, max(10, round(late_pct * 1.8))), "interpretation": f"Sampled from {ev_sample} recent public GitHub events."},
            {"metric": "Active dates observed", "pilot_value": len(active_dates), "fleet_median": 118, "unit": "d", "percentile": min(99, max(10, round(len(active_dates) / 2.2))), "interpretation": "Distinct repo/post/event dates logged in 2026."},
            {"metric": "Safe landings", "pilot_value": safe_landings, "fleet_median": 5, "unit": "", "percentile": min(99, max(10, round(safe_landings * 10))), "interpretation": "Shipped repos + published DEV articles."},
            {"metric": "Aborted inside 5 days", "pilot_value": aborted, "fleet_median": 4, "unit": "", "percentile": min(99, max(10, round(aborted * 11))), "interpretation": "Quick experiments parked fast."},
            {"metric": "Longest silence", "pilot_value": longest_silence, "fleet_median": 19, "unit": "d", "percentile": min(99, max(10, round(longest_silence * 2.5))), "interpretation": "Longest gap between observed public dates."},
        ],
    }


def main():
    parser = argparse.ArgumentParser(description="Build data/archive.json from real 2026 GitHub + DEV activity")
    parser.add_argument("--github", required=True, help="GitHub username")
    parser.add_argument("--dev", default=None, help="Optional DEV.to username")
    parser.add_argument("--out", default="data/archive.json", help="Output JSON path")
    args = parser.parse_args()

    token = os.environ.get("GITHUB_TOKEN")
    archive = build_archive(args.github, args.dev, token)
    out_path = pathlib.Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(archive, indent=2), encoding="utf-8")
    print(f"[OK] Wrote {out_path} for @{args.github} ({archive['metrics']['total_events']} events, {len(archive['incidents'])} strips).")
    print("     Next: open data/archive.json and rewrite the 'reflection' fields in your own honest voice!")


if __name__ == "__main__":
    main()
