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
