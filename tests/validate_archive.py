#!/usr/bin/env python3
"""Strict offline parity & quality test suite for Black Box 2026 (v2)."""

import csv
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
errors: list[str] = []


def check(cond: bool, msg: str):
    if not cond:
        errors.append(msg)


required = [
    "index.html", "styles.css", "data/archive.json", "data/raw_github_snapshot.json",
    "data/gh_archive_cohort.json", "js/app.js", "js/flight-path.js", "js/strips.js",
    "js/comms.js", "js/snowflake-lab.js", "js/boarding-pass.js", "js/audio.js",
    "snowflake/01_schema.sql", "snowflake/02_transform_metrics.sql",
    "snowflake/03_time_travel_rescue.sql", "snowflake/04_fleet_benchmark.sql",
    "snowflake/05_match_recognize_and_clone.sql", "snowflake/optional_cortex.sql",
    "snowflake/seed/events.csv", "snowflake/seed/repo_lifecycle.csv",
    "snowflake/seed/gh_archive_variant_sample.jsonl.gz",
]
for rel in required:
    check((ROOT / rel).exists(), f"Missing required file: {rel}")

data = json.loads((ROOT / "data/archive.json").read_text(encoding="utf-8"))
m = data["metrics"]
mt = data["monthly_telemetry"]
check(len(mt) == 12, "monthly_telemetry must have 12 months")

# Reproducible derived telemetry and verified Snowflake references.
check(sum(data.get("hourly_clock_utc", [])) == m["total_events"], "UTC hourly distribution must sum to total_events")
check(sum(data.get("hourly_clock_ist", [])) == m["total_events"], "IST hourly distribution must sum to total_events")
check(sum(data.get("hourly_clock_utc", [])[22:] + data.get("hourly_clock_utc", [])[:4]) == 33, "UTC 22:00–03:59 count must be 33")
check(sum(data.get("hourly_clock_ist", [])[22:] + data.get("hourly_clock_ist", [])[:4]) == 149, "IST 22:00–03:59 count must be 149")
expected_qids = {
    "tz_utc_vs_ist": "01c975f9-020e-6c6c-0000-00362e53612d",
    "asof_altitude": "01c975f9-020e-6c6c-0000-00362e536135",
    "turbulence_peak": "01c975f9-020e-78ac-0000-00362e5350f5",
    "silence_gaps": "01c975f9-020e-786e-0000-00362e538109",
    "match_recognize": "01c975f9-020e-786e-0000-00362e53810d",
    "time_travel_delete": "01c975f9-020e-7d59-0036-2e5300015546",
    "time_travel_rescue": "01c975f9-020e-7b60-0000-00362e5330f9",
}
check(data.get("snowflake_meta", {}).get("verified_query_ids") == expected_qids, "verified_query_ids must retain all seven live v2 IDs")
check(len(data.get("asof_links", [])) == m["dev_posts_2026"], "asof_links must contain every real DEV post")
check(all(x.get("duration_days", 0) >= 3 for x in data.get("match_recognize_spans", [])), "MATCH_RECOGNIZE spans must follow the 3-day minimum")

# 0-diff internal arithmetic invariants!
check(sum(x["events"] for x in mt) == m["total_events"], f"events sum mismatch: {sum(x['events'] for x in mt)} != {m['total_events']}")
check(sum(x["aborts"] for x in mt) == m["aborted_flights"], f"aborts sum mismatch: {sum(x['aborts'] for x in mt)} != {m['aborted_flights']}")
check(sum(x["landings"] for x in mt) == m["safe_landings"], f"landings sum mismatch: {sum(x['landings'] for x in mt)} != {m['safe_landings']}")
check(sum(x["takeoffs"] for x in mt) == m["takeoffs"], f"takeoffs sum mismatch: {sum(x['takeoffs'] for x in mt)} != {m['takeoffs']}")

# 0-diff CSV parity!
with (ROOT / "snowflake/seed/events.csv").open(encoding="utf-8") as f:
    ev_rows = list(csv.DictReader(f))
check(len(ev_rows) == m["total_events"], f"events.csv count {len(ev_rows)} != archive total_events {m['total_events']}")
check(sum(1 for r in ev_rows if r["SOURCE"] == "GITHUB") == m["github_commits_2026"], "GITHUB events count mismatch")
check(sum(1 for r in ev_rows if r["SOURCE"] == "DEV") == m["dev_posts_2026"], "DEV events count mismatch")

with (ROOT / "snowflake/seed/repo_lifecycle.csv").open(encoding="utf-8") as f:
    rp_rows = list(csv.DictReader(f))
check(len(rp_rows) == 46, f"repo_lifecycle.csv must have all 46 repos, got {len(rp_rows)}")
check(sum(int(r["COMMITS"]) for r in rp_rows) >= m["github_commits_2026"], "repo commits sum unexpectedly low")
check(all("(.00 cost)" not in r["LAST_NOTE"] for r in rp_rows), "Found unescaped (.00 cost) bug in repo_lifecycle.csv")

# Zero raw placeholders or literal backticks in user-facing JSON!
raw_archive = (ROOT / "data/archive.json").read_text(encoding="utf-8")
for bad in ["Add your personal", "Replace this", "Write one honest line", "Add what was actually happening", "(.00 cost)"]:
    check(bad not in raw_archive, f"Leftover placeholder or typo in archive.json: {bad}")

for inc in data["incidents"]:
    check("`" not in inc["title"], f"Literal backtick in incident title: {inc['title']}")

# Zero secret leaks
for rel in ["index.html", "styles.css", "data/archive.json", "js/app.js", "js/boarding-pass.js"]:
    txt = (ROOT / rel).read_text(encoding="utf-8")
    check("ghp_" not in txt and "AIza" not in txt, f"Possible secret token in {rel}")

# Ensure strict hidden rule exists
css = (ROOT / "styles.css").read_text(encoding="utf-8")
check("[hidden] { display: none !important; }" in css, "Missing [hidden] display:none !important guard")

if errors:
    print("[FAIL] Validation failed:")
    for e in errors:
        print("  -", e)
    sys.exit(1)

print(f"[PASS] 0-diff parity verified — {len(ev_rows)} real events, {len(rp_rows)} real repos, {len(data['incidents'])} strips, {len(data['dev_posts'])} DEV posts, 0 placeholders!")
