---
title: "It's Not Actually Black: I Turned 611 Real Commits & 8 DEV Posts Into an Orange Flight Recorder (Snowflake)"
published: false
tags: devchallenge, newyearchallenge, snowflake
---

*This is a submission for the [DEV New Year Challenge: Build Your 2026 Archive](https://dev.to/challenges/new-year-2026-12-30)*

## What I Built

Most people call it a black box. Real flight data recorders are painted **FED-STD-595 #12197 International Orange** — bright enough to find after everything breaks.

When I first scanned my GitHub repo dates, the graph looked polite and almost daytime-only. Then I pulled **all 611 real 2026 commits** across my **46 non-fork repos** + **all 8 DEV.to posts** (`@ansujkm`) and converted timestamps from **UTC to India time (IST)** inside **Snowflake**:

- **5.3% late-night in UTC → 24.1% late-night in IST** (`149` of `619` events past 10 PM IST!)
- **April wasn't dead** — repo dates faked a 39-day gap, while real commits revealed **30 April commits (53.3% late-night)** and a true longest silence of **21 days in May (`May 2 → May 24`)**.
- **Peak month wasn't October — it was July (`FL370`, 148 events)**, anchored by `Commit-Confession` and my #1 reacted post: *My Git History Called Me a Rage Coder*.
- **10 true short hops (`≤1 day` & `≤2 commits`)** kept visible — including my **1-second, 0-commit repo named `backup`** on Oct 31, which became the target of a real **Snowflake 90-day Time Travel rescue**.
- **Benchmarked against `365,524` real GitHub events (`85,146` unique actors)** streamed from `data.gharchive.org` across the exact UTC hours I launched `HealthGuardAI`, `Commit-Confession`, and `Napper`.

At the bottom, **anyone can enter their own GitHub username** to compute their live 2026 flight card, download a `1600×620` PNG boarding pass, or load their year right into the Black Box above.

## Demo

- **Live App:** https://black-box-2026.ansujkmeher.workers.dev
- **Try it:** Flip the orange recorder latch (`U`) to unseal and **play the 12-month animated tape scrub (`P`)**, inspect the color-coded ATC strips (`J`/`K`, `Enter`, `Esc`) linked directly to GitHub repos & DEV posts, browse all 8 permanent `TX-01..TX-08` transmissions, explore the Snowflake SQL lab, and print your own boarding pass.

*(Attach screenshots before publishing: 1. Hero + Orange FDR unit, 2. Snowsight Time Travel rescue result, 3. Downloaded `black-box-2026-ANSUJKMEHER.png` boarding pass!)*

## Code

- **Public Repository:** `https://github.com/ANSUJKMEHER/black-box-2026`

Zero build step. Zero runtime frameworks. Zero login walls.

## How I Built It

### 1. Real Aviation Design (Zero Generic SaaS Templates)
Modeled after **FED-STD-595 #12197 International Orange FDRs** (bilingual *DO NOT OPEN / NE PAS OUVRIR* stencil), **ICAO/FAA color-coded flight progress strips**, a radial Kollsman altimeter dial, and Swiss drafting-aluminum typography (`Barlow Condensed` + `IBM Plex Sans` + `IBM Plex Mono`, checked for WCAG AA contrast).

### 2. Snowflake Enterprise Pipeline (`snowflake/01–05.sql`)
All 100% card-free on Snowflake Enterprise trial:
- **`01_schema.sql`**: `TIMESTAMP_TZ` events, `VARIANT` JSON payloads, `CLUSTER BY (TO_DATE(EVENT_TS), SOURCE)`, `DATA_RETENTION_TIME_IN_DAYS = 90`, and internal `@GH_STAGE` for `gh_archive_variant_sample.jsonl.gz`.
- **`02_transform_metrics.sql`**: **Dynamic Tables DAG** (`DT_SILVER_EVENTS` converting UTC → `Asia/Kolkata` IST → `DT_GOLD_MONTHLY`), irregular-timestamp **`ASOF JOIN`** matching every commit to the latest prior DEV.to post, and **`QUALIFY ROW_NUMBER()`** quarterly peaks.
- **`03_time_travel_rescue.sql`**: Clean `DELETE` → `0 rows` → **`BEFORE (STATEMENT => $delete_qid)`** rescue of `ANSUJKMEHER/backup` → restore.
- **`04_fleet_benchmark.sql`**: Deduplicated **`LAG()`** silence gaps + **`RAW_GH_EVENTS` `VARIANT`** queries over real `data.gharchive.org` slices.
- **`05_match_recognize_and_clone.sql`**: **`MATCH_RECOGNIZE`** detecting `STALL+ | SPRINT+` flight regimes + **Zero-Copy `CLONE`** sandbox database.
- *(Note on transparency: Snowflake Cortex LLM inference requires a payment method on trial accounts, so `optional_cortex.sql` is kept clearly labeled as optional rather than fabricated.)*

| Verified v2 Query (2027-01-01, Enterprise, Card-Free) | Real Snowflake Query ID |
| :--- | :--- |
| UTC vs. IST timezone proof (`5.3% → 24.1%`) | `01c975f9-020e-6c6c-0000-00362e53612d` |
| Irregular `ASOF JOIN` (commit → latest DEV post) | `01c975f9-020e-6c6c-0000-00362e536135` |
| `QUALIFY` quarterly peaks (`DT_GOLD_MONTHLY`) | `01c975f9-020e-78ac-0000-00362e5350f5` |
| Deduplicated `LAG()` silence gaps (`21d` May gap) | `01c975f9-020e-786e-0000-00362e538109` |
| `MATCH_RECOGNIZE` (`STALL+ \| SPRINT+` regimes) | `01c975f9-020e-786e-0000-00362e53810d` |
| Time Travel `DELETE` (`ANSUJKMEHER/backup`) | `01c975f9-020e-7d59-0036-2e5300015546` |
| Time Travel `RESCUE` (`BEFORE STATEMENT`) | `01c975f9-020e-7b60-0000-00362e5330f9` |

*(Also created Zero-Copy Clone `BLACKBOX_2026_SANDBOX` from `BLACKBOX_2026` — visible in the Snowsight workspace screenshot!)*

### 3. Deployed on Cloudflare Workers Static Assets
Pure static ES modules served from Cloudflare's edge with observability & traces enabled, plus a live client-side GitHub REST analyzer + HTML5 Canvas PNG boarding pass exporter.

## Prize Categories

- **Best Use of Snowflake**

*(Happy flying in 2027 — keep your logs honest!)*
