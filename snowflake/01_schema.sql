-- =====================================================================
-- BLACK BOX 2026 (v2) — 01 / SCHEMA, TIMESTAMP_TZ, VARIANT & STAGE
-- Requires Enterprise+ for DATA_RETENTION_TIME_IN_DAYS = 90.
-- (Note: self-service no-card trial = 30d; student/MLH link = 120d.)
-- =====================================================================

CREATE DATABASE IF NOT EXISTS BLACKBOX_2026
  COMMENT = 'Personal 2026 Flight Data Archive for @ANSUJKMEHER';
CREATE SCHEMA IF NOT EXISTS BLACKBOX_2026.TELEMETRY;
USE DATABASE BLACKBOX_2026;
USE SCHEMA TELEMETRY;

-- Internal stage for optional raw GH Archive JSONL.gz upload (Bronze layer)
CREATE STAGE IF NOT EXISTS GH_STAGE
  FILE_FORMAT = (TYPE = 'JSON' COMPRESSION = 'AUTO');

-- Bronze: Raw real GitHub events from data.gharchive.org (VARIANT JSON)
CREATE OR REPLACE TABLE RAW_GH_EVENTS (
  INGESTED_AT TIMESTAMP_TZ DEFAULT CURRENT_TIMESTAMP(),
  PAYLOAD     VARIANT NOT NULL
)
COMMENT = 'Bronze raw JSON events streamed from data.gharchive.org';

-- Silver/Core: Real 2026 commits (611) + real DEV.to posts (8) = 619 events
CREATE OR REPLACE TABLE EVENTS (
  EVENT_ID     STRING       NOT NULL PRIMARY KEY NOT ENFORCED,
  EVENT_TS     TIMESTAMP_TZ NOT NULL,
  SOURCE       STRING       NOT NULL, -- 'GITHUB' | 'DEV'
  REPO_OR_SLUG STRING       NOT NULL,
  EVENT_TYPE   STRING       NOT NULL, -- 'COMMIT' | 'POST'
  PAYLOAD      VARIANT
)
CLUSTER BY (TO_DATE(EVENT_TS), SOURCE)
DATA_RETENTION_TIME_IN_DAYS = 90
COMMENT = 'Real 2026 UTC events with TIMESTAMP_TZ & semi-structured VARIANT payloads';

-- Real 46 non-fork repos active in 2026 (real per-repo commit counts!)
CREATE OR REPLACE TABLE REPO_LIFECYCLE (
  REPO_ID        STRING       NOT NULL PRIMARY KEY NOT ENFORCED,
  CREATED_DATE   DATE         NOT NULL,
  LAST_PUSH_DATE DATE         NOT NULL,
  LIFESPAN_DAYS  NUMBER(10,0) NOT NULL,
  COMMITS        NUMBER(10,0) NOT NULL,
  STARS          NUMBER(10,0) DEFAULT 0,
  PRIMARY_LANG   STRING,
  STATUS         STRING       NOT NULL, -- 'LANDED' | 'ABORTED' | 'IN_FLIGHT'
  LAST_NOTE      STRING
)
DATA_RETENTION_TIME_IN_DAYS = 90
COMMENT = '46 real @ANSUJKMEHER non-fork repos with Time Travel enabled';
