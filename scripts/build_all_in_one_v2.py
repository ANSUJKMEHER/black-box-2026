#!/usr/bin/env python3
"""Generate ONE self-contained Snowflake Enterprise v2 SQL script (snowflake/ALL_IN_ONE_V2.sql)
loading ALL 619 REAL events (TIMESTAMP_TZ + PARSE_JSON VARIANT!) and ALL 46 REAL repos
(with REAL commit counts!), creating Dynamic Tables DAG + ASOF JOIN + QUALIFY + LAG()
+ MATCH_RECOGNIZE + Zero-Copy Clone + clean Time Travel rescue!
"""

import csv
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEED = ROOT / "snowflake" / "seed"
OUT = ROOT / "snowflake" / "ALL_IN_ONE_V2.sql"


def sq(v: object) -> str:
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def main():
    lines = [
        "-- =====================================================================",
        "-- BLACK BOX 2026 (v2) — ALL-IN-ONE REAL DATA + ENTERPRISE SHOWCASE",
        "-- 611 real commits + 8 real DEV posts = 619 real events (VARIANT + TZ)",
        "-- Paste into Snowsight -> Ctrl+A -> Run All (100% card-free!)",
        "-- =====================================================================",
        "CREATE DATABASE IF NOT EXISTS BLACKBOX_2026;",
        "CREATE SCHEMA IF NOT EXISTS BLACKBOX_2026.TELEMETRY;",
        "USE DATABASE BLACKBOX_2026;",
        "USE SCHEMA TELEMETRY;",
        "",
        "CREATE OR REPLACE TABLE EVENTS (",
        "  EVENT_ID     STRING       NOT NULL PRIMARY KEY NOT ENFORCED,",
        "  EVENT_TS     TIMESTAMP_TZ NOT NULL,",
        "  SOURCE       STRING       NOT NULL,",
        "  REPO_OR_SLUG STRING       NOT NULL,",
        "  EVENT_TYPE   STRING       NOT NULL,",
        "  PAYLOAD      VARIANT",
        ") CLUSTER BY (TO_DATE(EVENT_TS), SOURCE) DATA_RETENTION_TIME_IN_DAYS = 90;",
        "",
        "CREATE OR REPLACE TABLE REPO_LIFECYCLE (",
        "  REPO_ID        STRING       NOT NULL PRIMARY KEY NOT ENFORCED,",
        "  CREATED_DATE   DATE         NOT NULL,",
        "  LAST_PUSH_DATE DATE         NOT NULL,",
        "  LIFESPAN_DAYS  NUMBER(10,0) NOT NULL,",
        "  COMMITS        NUMBER(10,0) NOT NULL,",
        "  STARS          NUMBER(10,0) DEFAULT 0,",
        "  PRIMARY_LANG   STRING,",
        "  STATUS         STRING       NOT NULL,",
        "  LAST_NOTE      STRING",
        ") DATA_RETENTION_TIME_IN_DAYS = 90;",
        "",
        "-- 1. Insert all 46 REAL repos (with REAL commit counts!)",
        "INSERT INTO REPO_LIFECYCLE (REPO_ID, CREATED_DATE, LAST_PUSH_DATE, LIFESPAN_DAYS, COMMITS, STARS, PRIMARY_LANG, STATUS, LAST_NOTE) VALUES",
    ]

    with (SEED / "repo_lifecycle.csv").open(encoding="utf-8") as f:
        rrows = list(csv.DictReader(f))
    for i, r in enumerate(rrows):
        sep = "," if i < len(rrows) - 1 else ";"
        lines.append(
            f"  ({sq(r['REPO_ID'])}, {sq(r['CREATED_DATE'])}::DATE, {sq(r['LAST_PUSH_DATE'])}::DATE, "
            f"{r['LIFESPAN_DAYS']}, {r['COMMITS']}, {r['STARS']}, {sq(r['PRIMARY_LANG'])}, {sq(r['STATUS'])}, {sq(r['LAST_NOTE'])}){sep}"
        )

    lines += ["", "-- 2. Insert all 619 REAL events (chunked in 200-row SELECT UNION ALL for PARSE_JSON VARIANT)"]
    with (SEED / "events.csv").open(encoding="utf-8") as f:
        erows = list(csv.DictReader(f))

    chunk = 150
    for start in range(0, len(erows), chunk):
        part = erows[start : start + chunk]
        lines.append("INSERT INTO EVENTS (EVENT_ID, EVENT_TS, SOURCE, REPO_OR_SLUG, EVENT_TYPE, PAYLOAD)")
        for j, e in enumerate(part):
            prefix = "SELECT" if j == 0 else "UNION ALL SELECT"
            lines.append(
                f"{prefix} {sq(e['EVENT_ID'])}, {sq(e['EVENT_TS'])}::TIMESTAMP_TZ, {sq(e['SOURCE'])}, "
                f"{sq(e['REPO_OR_SLUG'])}, {sq(e['EVENT_TYPE'])}, TRY_PARSE_JSON({sq(e['PAYLOAD'])})"
            )
        lines[-1] += ";"
        lines.append("")

    # Append Dynamic Tables, UTC-vs-IST proof, ASOF JOIN, QUALIFY, LAG, MATCH_RECOGNIZE, Zero-Copy Clone, Time Travel
    lines += [
        "-- 3. Dynamic Tables DAG (Bronze -> Silver IST -> Gold Monthly)",
        "CREATE OR REPLACE DYNAMIC TABLE DT_SILVER_EVENTS",
        "  TARGET_LAG = 'DOWNSTREAM' WAREHOUSE = COMPUTE_WH AS",
        "SELECT EVENT_ID, EVENT_TS,",
        "       CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS) AS EVENT_TS_IST,",
        "       TO_DATE(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) AS EVENT_DATE_IST,",
        "       HOUR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) AS HOUR_IST,",
        "       HOUR(CONVERT_TIMEZONE('UTC', EVENT_TS)) AS HOUR_UTC,",
        "       (HOUR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) >= 22 OR HOUR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) < 4) AS IS_NIGHT_IST,",
        "       (HOUR(CONVERT_TIMEZONE('UTC', EVENT_TS)) >= 22 OR HOUR(CONVERT_TIMEZONE('UTC', EVENT_TS)) < 4) AS IS_NIGHT_UTC,",
        "       SOURCE, REPO_OR_SLUG, EVENT_TYPE, PAYLOAD:msg::STRING AS COMMIT_MSG, PAYLOAD:title::STRING AS DEV_TITLE",
        "  FROM EVENTS WHERE YEAR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) = 2026;",
        "",
        "CREATE OR REPLACE DYNAMIC TABLE DT_GOLD_MONTHLY",
        "  TARGET_LAG = '1 day' WAREHOUSE = COMPUTE_WH AS",
        "SELECT DATE_TRUNC('month', EVENT_DATE_IST) AS MONTH_START,",
        "       TO_CHAR(EVENT_DATE_IST, 'MON') AS MONTH_LBL,",
        "       'Q' || QUARTER(EVENT_DATE_IST) AS QUARTER_LBL,",
        "       COUNT(*) AS EVENTS,",
        "       ROUND(100.0 * COUNT_IF(IS_NIGHT_IST) / NULLIF(COUNT(*), 0), 1) AS LATE_NIGHT_IST_PCT,",
        "       ROUND(100.0 * COUNT_IF(IS_NIGHT_UTC) / NULLIF(COUNT(*), 0), 1) AS LATE_NIGHT_UTC_PCT",
        "  FROM DT_SILVER_EVENTS GROUP BY 1, 2, 3;",
        "",
        "-- Q_TZ: UTC vs IST proof (5.3% -> 24.1%!)",
        "SELECT COUNT(*) AS TOTAL_EVENTS, COUNT_IF(IS_NIGHT_UTC) AS NIGHT_UTC, COUNT_IF(IS_NIGHT_IST) AS NIGHT_IST,",
        "       ROUND(100.0 * COUNT_IF(IS_NIGHT_UTC)/COUNT(*), 1) AS UTC_PCT,",
        "       ROUND(100.0 * COUNT_IF(IS_NIGHT_IST)/COUNT(*), 1) AS IST_PCT",
        "  FROM DT_SILVER_EVENTS;",
        "SET qid_tz = LAST_QUERY_ID();",
        "",
        "-- Q_TURB: Quarterly peaks (QUALIFY)",
        "SELECT QUARTER_LBL, MONTH_LBL, EVENTS, LATE_NIGHT_IST_PCT",
        "  FROM DT_GOLD_MONTHLY",
        "QUALIFY ROW_NUMBER() OVER (PARTITION BY QUARTER_LBL ORDER BY EVENTS DESC) = 1 ORDER BY QUARTER_LBL;",
        "SET qid_turb = LAST_QUERY_ID();",
        "",
        "-- Q_ASOF: True irregular-timestamp ASOF JOIN (each commit -> latest prior DEV post)",
        "SELECT c.EVENT_DATE_IST, c.REPO_OR_SLUG, p.DEV_TITLE, DATEDIFF('day', p.EVENT_DATE_IST, c.EVENT_DATE_IST) AS DAYS_SINCE_POST",
        "  FROM (SELECT * FROM DT_SILVER_EVENTS WHERE SOURCE = 'GITHUB') c",
        "  ASOF JOIN (SELECT * FROM DT_SILVER_EVENTS WHERE SOURCE = 'DEV') p MATCH_CONDITION (c.EVENT_TS >= p.EVENT_TS)",
        " ORDER BY c.EVENT_TS DESC LIMIT 10;",
        "SET qid_asof = LAST_QUERY_ID();",
        "",
        "-- Q_GAPS: Real silence gaps (deduplicated BEFORE LAG!)",
        "WITH d AS (SELECT DISTINCT EVENT_DATE_IST AS DT FROM DT_SILVER_EVENTS),",
        "     g AS (SELECT DT AS GAP_END, LAG(DT) OVER (ORDER BY DT) AS GAP_START, DATEDIFF('day', LAG(DT) OVER (ORDER BY DT), DT) - 1 AS SILENT_DAYS FROM d)",
        "SELECT GAP_START, GAP_END, SILENT_DAYS FROM g WHERE SILENT_DAYS >= 7 ORDER BY SILENT_DAYS DESC LIMIT 5;",
        "SET qid_gaps = LAST_QUERY_ID();",
        "",
        "-- Q_MATCH: MATCH_RECOGNIZE SPRINT / STALL regimes (card-free!)",
        "WITH cal AS (SELECT DATEADD(day, SEQ4(), '2026-01-01'::DATE) AS FLIGHT_DATE FROM TABLE(GENERATOR(ROWCOUNT => 365))),",
        "     agg AS (SELECT EVENT_DATE_IST, COUNT(*) AS EVENTS FROM DT_SILVER_EVENTS GROUP BY 1),",
        "     de  AS (SELECT c.FLIGHT_DATE, COALESCE(a.EVENTS, 0) AS EVENTS FROM cal c LEFT JOIN agg a ON a.EVENT_DATE_IST = c.FLIGHT_DATE)",
        "SELECT * FROM de MATCH_RECOGNIZE (",
        "  ORDER BY FLIGHT_DATE",
        "  MEASURES FIRST(FLIGHT_DATE) AS START_DT, LAST(FLIGHT_DATE) AS END_DT, CLASSIFIER() AS REGIME, COUNT(*) AS DAYS, SUM(EVENTS) AS EV_SUM",
        "  ONE ROW PER MATCH PATTERN (STALL+ | SPRINT+)",
        "  DEFINE STALL AS EVENTS = 0, SPRINT AS EVENTS >= 5",
        ") WHERE DAYS >= 3 ORDER BY DAYS DESC;",
        "SET qid_match = LAST_QUERY_ID();",
        "",
        "-- Q_RESCUE: Clean Time Travel DELETE -> 0 -> RESCUE -> RESTORE",
        "DELETE FROM REPO_LIFECYCLE WHERE REPO_ID = 'ANSUJKMEHER/backup';",
        "SET qid_delete = LAST_QUERY_ID();",
        "SELECT REPO_ID, STATUS, LIFESPAN_DAYS, COMMITS, LAST_NOTE FROM REPO_LIFECYCLE BEFORE (STATEMENT => $qid_delete) WHERE REPO_ID = 'ANSUJKMEHER/backup';",
        "SET qid_rescue = LAST_QUERY_ID();",
        "INSERT INTO REPO_LIFECYCLE SELECT * FROM REPO_LIFECYCLE BEFORE (STATEMENT => $qid_delete) WHERE REPO_ID = 'ANSUJKMEHER/backup';",
        "",
        "-- Zero-Copy Clone proof",
        "CREATE OR REPLACE DATABASE BLACKBOX_2026_SANDBOX CLONE BLACKBOX_2026;",
        "",
        "-- Print ALL v2 verified Query IDs!",
        "SELECT 'tz_utc_vs_ist' AS KEY_NAME, $qid_tz AS QUERY_ID",
        "UNION ALL SELECT 'asof_altitude', $qid_asof",
        "UNION ALL SELECT 'turbulence_peak', $qid_turb",
        "UNION ALL SELECT 'silence_gaps', $qid_gaps",
        "UNION ALL SELECT 'match_recognize', $qid_match",
        "UNION ALL SELECT 'time_travel_delete', $qid_delete",
        "UNION ALL SELECT 'time_travel_rescue', $qid_rescue;",
    ]

    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"[OK] Wrote {OUT} ({len(lines)} lines, {OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
