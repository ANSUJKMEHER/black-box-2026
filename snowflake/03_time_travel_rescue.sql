-- =====================================================================
-- BLACK BOX 2026 (v2) — 03 / CLEAN TIME TRAVEL RESCUE (NO DEAD CODE)
-- Tests DELETE -> 0 rows -> BEFORE(STATEMENT => $delete_qid) -> RESTORE
-- =====================================================================
USE DATABASE BLACKBOX_2026;
USE SCHEMA TELEMETRY;

-- 1. Delete 1-second 0-commit repo ANSUJKMEHER/backup
DELETE FROM REPO_LIFECYCLE
 WHERE REPO_ID = 'ANSUJKMEHER/backup';
SET delete_qid = LAST_QUERY_ID();

-- 2. Confirm live table has 0 matching rows
SELECT COUNT(*) AS ROWS_AFTER_DELETE
  FROM REPO_LIFECYCLE
 WHERE REPO_ID = 'ANSUJKMEHER/backup';
SET after_count_qid = LAST_QUERY_ID();

-- 3. Rescue exact pre-delete row from 90-day Time Travel
SELECT REPO_ID, STATUS, LIFESPAN_DAYS, COMMITS, LAST_NOTE
  FROM REPO_LIFECYCLE
       BEFORE (STATEMENT => $delete_qid)
 WHERE REPO_ID = 'ANSUJKMEHER/backup';
SET rescue_qid = LAST_QUERY_ID();

-- 4. Restore cleanly so REPO_LIFECYCLE stays complete (46 rows)
INSERT INTO REPO_LIFECYCLE
SELECT *
  FROM REPO_LIFECYCLE BEFORE (STATEMENT => $delete_qid)
 WHERE REPO_ID = 'ANSUJKMEHER/backup';
SET restore_qid = LAST_QUERY_ID();

-- Print all 4 distinct audit Query IDs
SELECT 'delete_qid' AS STEP, $delete_qid AS QUERY_ID
UNION ALL SELECT 'after_count_qid', $after_count_qid
UNION ALL SELECT 'rescue_qid', $rescue_qid
UNION ALL SELECT 'restore_qid', $restore_qid;
