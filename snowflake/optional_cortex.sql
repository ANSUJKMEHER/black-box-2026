-- =====================================================================
-- BLACK BOX 2026 — OPTIONAL CORTEX AI COMPLETE SCRIPT
-- Note: Snowflake self-service trial accounts require adding a payment
-- method to enable Cortex LLM inference. Not executed in trial mode;
-- included honestly as an optional extension for paid accounts.
-- =====================================================================
USE DATABASE BLACKBOX_2026;
USE SCHEMA TELEMETRY;

SELECT SNOWFLAKE.CORTEX.COMPLETE(
  'mistral-large2',
  CONCAT(
    'Write a blunt 3-sentence aviation debrief grounded strictly in these real metrics: ',
    'events=', (SELECT COUNT(*) FROM DT_SILVER_EVENTS),
    ', active_days=', (SELECT COUNT(DISTINCT EVENT_DATE_IST) FROM DT_SILVER_EVENTS),
    ', night_ist_pct=', (SELECT ROUND(100.0 * COUNT_IF(IS_NIGHT_IST) / COUNT(*), 1) FROM DT_SILVER_EVENTS),
    ', night_utc_pct=', (SELECT ROUND(100.0 * COUNT_IF(IS_NIGHT_UTC) / COUNT(*), 1) FROM DT_SILVER_EVENTS)
  )
) AS OPTIONAL_DEBRIEF;
