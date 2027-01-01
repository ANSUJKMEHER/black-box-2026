# Black Box 2026 — Flight Data Archive

An interactive, aviation archival year in review for the DEV New Year Challenge’s **Build Your 2026 Archive** prompt and **Best Use of Snowflake** category.

- Live project: https://black-box-2026.ansujkmeher.workers.dev/
- Source: https://github.com/ANSUJKMEHER/black-box-2026
- Zero build step, runtime dependencies, or login wall

## The year, from real records

- 611 GitHub commits across 46 non-fork repositories, plus 8 DEV posts: 619 events
- July was the peak month with 148 events
- The late-night share changes from 5.3% in UTC (33 events) to 24.1% in India time (149 events)
- The longest quiet stretch was 21 days, May 2–24; April still had 30 commits
- 365,524 public GitHub Archive events across 85,146 actors are disclosed as a separate cohort

## Explore

- Open the orange recorder and follow the year with **Auto-Play Year** or the month chart.
- Read 11 real project stories and all 8 DEV posts.
- In Data Proof, switch **GitHub (UTC)** and **India (IST)** to compare the actual hourly distribution, then replay the Delete → Restore demo.
- Play **Query Rush**, a 40-second Snowflake arcade sprint: match verified query targets, dodge simulated credit spills, and build a streak multiplier.
- Inspect the SQL and the seven verified Snowflake query IDs below.
- Generate a 2026 ticket from any public GitHub username.

## Snowflake proof

The Snowflake Enterprise work covers timestamp conversion, `VARIANT`, clustered tables, Dynamic Tables, `ASOF JOIN`, `QUALIFY`, deduplicated `LAG`, `MATCH_RECOGNIZE`, a Zero-Copy Clone, and a real 90-day Time Travel rescue. The optional Cortex file is clearly marked because trial inference requires a payment method; no Cortex result is claimed.

| Query | Verified Query ID |
| --- | --- |
| UTC and IST timezone proof | `01c975f9-020e-6c6c-0000-00362e53612d` |
| Irregular `ASOF JOIN` | `01c975f9-020e-6c6c-0000-00362e536135` |
| Quarterly peaks with `QUALIFY` | `01c975f9-020e-78ac-0000-00362e5350f5` |
| Deduplicated quiet gaps with `LAG` | `01c975f9-020e-786e-0000-00362e538109` |
| `MATCH_RECOGNIZE` regimes | `01c975f9-020e-786e-0000-00362e53810d` |
| Time Travel delete | `01c975f9-020e-7d59-0036-2e5300015546` |
| Time Travel restore | `01c975f9-020e-7b60-0000-00362e5330f9` |

## Run and verify locally

```bash
python -m http.server 8000
python tests/validate_archive.py
```

Rebuild from the cached source snapshots with:

```bash
python scripts/build_archive_v2.py
python scripts/build_all_in_one_v2.py
```

The source events are in `snowflake/seed/events.csv`. The archive builder derives the hourly UTC/IST counts, article-to-next-commit links, and daily `MATCH_RECOGNIZE` spans directly from those timestamps.
