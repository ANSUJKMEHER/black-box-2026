-- =====================================================================
-- BLACK BOX 2026 (v2) — 04 / REAL SILENCE GAPS & GH ARCHIVE VARIANT COHORT
-- Zero synthetic MOD(HASH()) tables!
-- =====================================================================
USE DATABASE BLACKBOX_2026;
USE SCHEMA TELEMETRY;

-- 1. Real silence gaps (>= 7 consecutive silent days, deduplicated BEFORE LAG!)
WITH active_days AS (
  SELECT DISTINCT EVENT_DATE_IST AS d
    FROM DT_SILVER_EVENTS
),
gaps AS (
  SELECT d AS GAP_END,
         LAG(d) OVER (ORDER BY d) AS GAP_START,
         DATEDIFF('day', LAG(d) OVER (ORDER BY d), d) - 1 AS SILENT_DAYS
    FROM active_days
)
SELECT GAP_START, GAP_END, SILENT_DAYS
  FROM gaps
 WHERE SILENT_DAYS >= 7
 ORDER BY SILENT_DAYS DESC
 LIMIT 5;

-- 2. Load real data.gharchive.org JSONL.gz into Bronze VARIANT table
--    (Upload snowflake/seed/gh_archive_variant_sample.jsonl.gz to @GH_STAGE via Snowsight first)
-- COPY INTO RAW_GH_EVENTS (PAYLOAD)
--   FROM @GH_STAGE/gh_archive_variant_sample.jsonl.gz
--   FILE_FORMAT = (TYPE = 'JSON' COMPRESSION = 'GZIP');

-- 3. Parse VARIANT JSON from real GH Archive cohort
SELECT PAYLOAD:slice::STRING AS SLICE_HOUR_UTC,
       PAYLOAD:type::STRING  AS EVENT_TYPE,
       COUNT(*)              AS EVENT_COUNT,
       COUNT(DISTINCT PAYLOAD:actor_login::STRING) AS UNIQUE_ACTORS
  FROM RAW_GH_EVENTS
 GROUP BY 1, 2
 ORDER BY 1, 3 DESC;
