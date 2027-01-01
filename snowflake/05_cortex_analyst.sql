-- =====================================================================
-- BLACK BOX 2026 — 05 / SNOWFLAKE CORTEX GROUNDED PILOT DEBRIEF
-- Requires Snowflake Cortex enabled in your account region.
-- =====================================================================
USE DATABASE BLACKBOX_2026;
USE SCHEMA TELEMETRY;

SELECT SNOWFLAKE.CORTEX.COMPLETE(
  'mistral-large2',
  CONCAT(
    'You are an honest, concise aviation flight-data investigator. ',
    'Write a blunt 3-sentence debrief of this developer year. ',
    'No motivational fluff, no buzzwords, only facts from these metrics: ',
    'total_events=', total_events,
    ', active_days=', active_days,
    ', safe_landings=', safe_landings,
    ', aborted_flights=', aborted_flights,
    ', late_night_pct=', late_night_pct, '%',
    ', longest_silence_days=', longest_silence_days
  )
) AS pilot_debrief
  FROM YEAR_SUMMARY;

-- Optional: Natural-language post-mortem for a specific aborted repository
SELECT REPO_ID,
       LIFESPAN_DAYS,
       COMMITS,
       SNOWFLAKE.CORTEX.COMPLETE(
         'mistral-large2',
         CONCAT(
           'Write one honest sentence summarizing why this short experiment was parked: ',
           'repo=', REPO_ID,
           ', lifespan_days=', LIFESPAN_DAYS,
           ', commits=', COMMITS,
           ', note=', COALESCE(LAST_NOTE, 'none')
         )
       ) AS black_box_note
  FROM REPO_LIFECYCLE
 WHERE STATUS = 'ABORTED'
 ORDER BY CREATED_DATE DESC
 LIMIT 5;
