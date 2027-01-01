# BLACK BOX 2026 — Flight Data Archive

An interactive, aviation-archival **2026 year-in-review** built for the **DEV New Year Challenge** (*Build Your 2026 Archive* — **Best Use of Snowflake**).

- **Live App:** https://black-box-2026.ansujkmeher.workers.dev
- **Zero build step · Zero runtime dependencies · Zero login walls**

## Real Data Plot Twists (`@ANSUJKMEHER` / `@ansujkm`)

- **611 real 2026 GitHub commits** across **46 non-fork repos** (`41` newly created) + **8 real DEV.to posts** = **619 verified events**
- **UTC vs. IST timezone discovery:** **`5.3%` late-night in UTC** (`33/619`) → **`24.1%` late-night in IST** (`149/619`)
- **Peak month:** **`JUL` (`FL370`, `148` real events)** — led by `Commit-Confession` and *My Git History Called Me a Rage Coder* (`TX-03`)
- **True longest silence:** **`21 days` (`2026-05-02 → 2026-05-24`)** — repo dates falsely suggested a 39-day April gap, while real commits revealed **30 April commits (`53.3%` late-night IST)**
- **Global cohort:** **`365,524` real GitHub events** across **`85,146` real developers** streamed from `data.gharchive.org` (compact `VARIANT` sample in `snowflake/seed/gh_archive_variant_sample.jsonl.gz`)

## Features

- **Crash-Survivable Recorder Hero (`FED-STD-595 #12197`):** Bilingual *DO NOT OPEN / NE PAS OUVRIR* stencil + interactive latch (`U`)
- **12-Month Altimeter + Radial Kollsman Dial:** Real animated **`▶ PLAY TAPE` scrub (`P`)**, shifting sky horizon window, DEV.to `TX` beacons, scrollable mobile view
- **ATC Flight Progress Strips:** 11 color-coded incidents (`J`/`K`, `Enter`, `Esc`) linked directly to GitHub repos & DEV.to posts
- **ACARS Radio Log:** All 8 `@ansujkm` 2026 DEV posts with permanent chronological **`TX-01..TX-08`** IDs, sort toggles, and `FIX-XX ↑` month jumps
- **Snowflake Enterprise Lab (Card-Free, `7 / 7` Verified Live Query IDs):** `TIMESTAMP_TZ` IST conversion, `VARIANT` JSON, `CLUSTER BY`, Dynamic Tables DAG, irregular `ASOF JOIN`, `QUALIFY`, `LAG()`, `MATCH_RECOGNIZE` regimes, Zero-Copy Clone (`BLACKBOX_2026_SANDBOX`), and 90-day Time Travel rescue of `ANSUJKMEHER/backup`
- **Live GitHub Boarding Pass:** Any visitor can enter their public GitHub username to compute a 2026 flight report, download a `1600×620` PNG boarding pass, or load their year into the Black Box (with `?user=<handle>` share links)

## Verified Snowflake Enterprise Query IDs (2027-01-01)

| Query | Query ID |
| :--- | :--- |
| UTC vs. IST timezone proof (`5.3% → 24.1%`) | `01c975f9-020e-6c6c-0000-00362e53612d` |
| Irregular `ASOF JOIN` (commit → latest DEV post) | `01c975f9-020e-6c6c-0000-00362e536135` |
| `QUALIFY` quarterly peaks (`DT_GOLD_MONTHLY`) | `01c975f9-020e-78ac-0000-00362e5350f5` |
| Deduplicated `LAG()` silence gaps (`21d` May gap) | `01c975f9-020e-786e-0000-00362e538109` |
| `MATCH_RECOGNIZE` (`STALL+ \| SPRINT+` regimes) | `01c975f9-020e-786e-0000-00362e53810d` |
| Time Travel `DELETE` (`ANSUJKMEHER/backup`) | `01c975f9-020e-7d59-0036-2e5300015546` |
| Time Travel `RESCUE` (`BEFORE STATEMENT`) | `01c975f9-020e-7b60-0000-00362e5330f9` |

*(Optional: `snowflake/optional_cortex.sql` is kept clearly labeled because Snowflake self-service trial accounts require a payment card for Cortex LLM inference.)*

## Local Run & Parity Tests

```bash
python -m http.server 8000
python tests/validate_archive.py
```

To rebuild from cached real snapshots (`data/raw_github_snapshot.json` + `data/gh_archive_cohort.json`):

```bash
python scripts/build_archive_v2.py
python scripts/build_all_in_one_v2.py
```
