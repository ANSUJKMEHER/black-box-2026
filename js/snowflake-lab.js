// Data Proof (Snowflake Lab) — Readable First, SQL Second!
// Clean contrast, real syntax highlighting, zero P50 confusion, zero vertical clipping,
// zero developer changelog jargon, verified Query IDs clearly visible.

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

// Lightweight safe SQL highlighter (returns DOM nodes — zero innerHTML injection risk!)
const SQL_KEYWORDS = /\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|BY|AS|AND|OR|DELETE|INSERT INTO|INTO|SET|CREATE|OR|REPLACE|DYNAMIC|TABLE|VIEW|WITH|LEFT JOIN|ASOF JOIN|JOIN|ON|MATCH_CONDITION|QUALIFY|OVER|PARTITION|LIMIT|DISTINCT|UNION ALL|MATCH_RECOGNIZE|MEASURES|ONE ROW PER MATCH|PATTERN|DEFINE|BEFORE|STATEMENT|YEAR|HOUR|COUNT|COUNT_IF|SUM|ROUND|NULLIF|DATEDIFF|TO_CHAR|TO_DATE|DATE_TRUNC|CONVERT_TIMEZONE|LAG|ROW_NUMBER|COALESCE|FIRST|LAST|CLASSIFIER)\b/gi;

function appendHighlightedSQL(container, sql) {
  container.innerHTML = '';
  sql.split('\n').forEach((line, idx, arr) => {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('--')) {
      container.appendChild(makeEl('span', 'tok-cmt', line));
    } else {
      let last = 0;
      const tokenRe = /('(?:''|[^'])*')|\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|AS|AND|OR|DELETE|INSERT INTO|SET|WITH|LEFT JOIN|ASOF JOIN|ON|MATCH_CONDITION|QUALIFY|OVER|PARTITION BY|LIMIT|DISTINCT|UNION ALL|MATCH_RECOGNIZE|MEASURES|ONE ROW PER MATCH|PATTERN|DEFINE|BEFORE|STATEMENT|YEAR|HOUR|COUNT|COUNT_IF|SUM|ROUND|NULLIF|DATEDIFF|TO_CHAR|TO_DATE|DATE_TRUNC|CONVERT_TIMEZONE|LAG|ROW_NUMBER|COALESCE|FIRST|LAST|CLASSIFIER)\b/gi;
      let match;
      while ((match = tokenRe.exec(line)) !== null) {
        if (match.index > last) container.append(line.slice(last, match.index));
        if (match[1]) container.appendChild(makeEl('span', 'tok-str', match[1]));
        else container.appendChild(makeEl('span', 'tok-kw', match[2]));
        last = tokenRe.lastIndex;
      }
      if (last < line.length) container.append(line.slice(last));
    }
    if (idx < arr.length - 1) container.append('\n');
  });
}

function buildQueries(archive) {
  const targetRepo = archive.time_travel_demo?.rescued_row?.REPO_ID || 'ANSUJKMEHER/backup';
  return {
    time_travel: {
      file: 'snowflake/03_time_travel_rescue.sql',
      qidKey: 'time_travel_rescue',
      title: 'Undo a Deleted Row (Time Travel)',
      sql: `-- Delete one row, then bring it right back
DELETE FROM REPO_LIFECYCLE
 WHERE REPO_ID = '${targetRepo}';
SET delete_qid = LAST_QUERY_ID();

-- Live table now returns 0 rows
SELECT COUNT(*) AS rows_after_delete
  FROM REPO_LIFECYCLE
 WHERE REPO_ID = '${targetRepo}';

-- Restore exact row from before the DELETE
SELECT REPO_ID, STATUS, LIFESPAN_DAYS, COMMITS
  FROM REPO_LIFECYCLE
       BEFORE (STATEMENT => $delete_qid)
 WHERE REPO_ID = '${targetRepo}';`,
    },
    asof_altitude: {
      file: 'snowflake/02_transform_metrics.sql',
      qidKey: 'asof_altitude',
      title: 'All 12 Months in India Time (IST)',
      sql: `-- Convert every UTC commit to IST
SELECT TO_CHAR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS), 'MON') AS month,
       COUNT(*) AS events,
       COUNT_IF(HOUR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) >= 22
             OR HOUR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) < 4) AS night_events,
       ROUND(100.0 * night_events / NULLIF(events, 0), 1) AS night_pct
  FROM EVENTS
 WHERE YEAR(CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS)) = 2026
 GROUP BY 1, DATE_TRUNC('month', CONVERT_TIMEZONE('Asia/Kolkata', EVENT_TS))
 ORDER BY 2;`,
    },
    turbulence_peak: {
      file: 'snowflake/02_transform_metrics.sql',
      qidKey: 'turbulence_peak',
      title: 'Busiest Month of Each Quarter',
      sql: `-- Pick the #1 busiest month inside each quarter
SELECT QUARTER_LBL,
       MONTH_LBL,
       EVENTS,
       LATE_NIGHT_IST_PCT
  FROM DT_GOLD_MONTHLY
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY QUARTER_LBL
  ORDER BY EVENTS DESC
) = 1
 ORDER BY QUARTER_LBL;`,
    },
    silence_gap: {
      file: 'snowflake/04_fleet_benchmark.sql',
      qidKey: 'silence_gaps',
      title: 'Real Breaks (7+ Days Without a Commit)',
      sql: `-- Find gaps of 7+ days between active IST dates
WITH active_days AS (
  SELECT DISTINCT EVENT_DATE_IST AS d
    FROM DT_SILVER_EVENTS
),
gaps AS (
  SELECT d AS gap_end,
         LAG(d) OVER (ORDER BY d) AS gap_start,
         DATEDIFF('day', LAG(d) OVER (ORDER BY d), d) - 1 AS days_off
    FROM active_days
)
SELECT gap_start, gap_end, days_off
  FROM gaps
 WHERE days_off >= 7
 ORDER BY days_off DESC
 LIMIT 5;`,
    },
    regimes: {
      file: 'snowflake/05_match_recognize_and_clone.sql',
      qidKey: 'match_recognize',
      title: 'Finding Streaks & Pauses Automatically',
      sql: `-- Group consecutive zero-commit or heavy-coding days
SELECT *
  FROM DAILY_EVENTS
MATCH_RECOGNIZE (
  ORDER BY FLIGHT_DATE
  MEASURES
    FIRST(FLIGHT_DATE) AS start_date,
    LAST(FLIGHT_DATE)  AS end_date,
    CLASSIFIER()       AS pattern_type,
    COUNT(*)           AS days
  ONE ROW PER MATCH
  PATTERN (BREAK+ | SPRINT+)
  DEFINE
    BREAK  AS EVENTS = 0,
    SPRINT AS EVENTS >= 5
)
 WHERE days >= 3
 ORDER BY days DESC;`,
    },
  };
}

export function renderFleetBars(archive) {
  const wrap = document.getElementById('fleet-bars');
  const disclosure = document.getElementById('cohort-disclosure');
  if (!wrap) return;
  wrap.innerHTML = '';

  if (disclosure) {
    const src = archive.gh_archive_cohort;
    if (src && src.total_real_events) {
      disclosure.innerHTML = '';
      disclosure.append(
        makeEl('strong', '', 'Where the comparison comes from: '),
        `${src.total_real_events.toLocaleString()} real GitHub events from ${src.unique_actors.toLocaleString()} developers on data.gharchive.org (same hours I launched HealthGuardAI, Commit-Confession, and Napper).`
      );
    } else {
      disclosure.textContent = 'Live browser preview calculated from public GitHub API data for this handle.';
    }
  }

  (archive.fleet_comparison || []).forEach((r) => {
    const row = makeEl('div', 'fleet-row');

    const head = makeEl('div', 'fr-head');
    head.append(
      makeEl('span', 'fr-label', r.metric),
      makeEl('span', 'fr-nums', r.show_compare || `${r.pilot_value}${r.unit}`)
    );

    const pct = Math.max(4, Math.min(100, Number(r.bar_pct ?? r.percentile) || 0));
    const track = makeEl('div', 'fr-track');
    const fill = makeEl('div', 'fr-fill');
    fill.style.width = `${pct}%`;
    fill.style.background = pct >= 70 ? '#FF5722' : (pct >= 45 ? '#38BDF8' : '#94A3B8');
    track.appendChild(fill);

    const interp = makeEl('div', 'fr-interp', r.interpretation);
    row.append(head, track, interp);
    wrap.appendChild(row);
  });
}

export function renderSnowflakeMeta(archive) {
  const meta = archive.snowflake_meta || {};
  const badge = document.getElementById('sf-mode-badge');
  const text = document.getElementById('sf-mode-text');
  const db = document.getElementById('sf-db');
  if (db) db.textContent = `${meta.database || 'BLACKBOX_2026'}.${meta.schema || 'TELEMETRY'}`;

  const qids = meta.verified_query_ids || {};
  const liveCount = Object.values(qids).filter(Boolean).length;
  const isLive = meta.mode === 'verified_live' && liveCount > 0;
  if (badge) badge.classList.toggle('is-live', isLive);
  if (text) {
    text.textContent = isLive
      ? `VERIFIED ON SNOWFLAKE · ${liveCount} REAL QUERY IDS`
      : 'BROWSER PREVIEW — SQL READY FOR SNOWFLAKE';
  }
}

export function renderQueryPanel(archive, queryKey) {
  const QUERIES = buildQueries(archive);
  const q = QUERIES[queryKey] || QUERIES.time_travel;
  const fileEl = document.getElementById('sql-filename');
  const codeEl = document.getElementById('sql-code');
  const resEl = document.getElementById('sql-result');
  if (!fileEl || !codeEl || !resEl) return;

  fileEl.textContent = q.file;
  appendHighlightedSQL(codeEl, q.sql);
  resEl.innerHTML = '';

  const qids = (archive.snowflake_meta && archive.snowflake_meta.verified_query_ids) || {};
  const liveQid = qids[q.qidKey];
  const isLive = archive.snowflake_meta?.mode === 'verified_live' && Boolean(liveQid);

  const head = makeEl('div', `res-head${isLive ? ' is-verified' : ''}`);
  head.append(
    makeEl('span', '', isLive ? `VERIFIED · ${liveQid}` : 'PREVIEW ONLY'),
    makeEl('span', '', isLive ? 'LIVE RUN' : 'NOT YET RUN')
  );
  resEl.append(head, makeEl('h4', 'res-title', q.title));

  if (queryKey === 'time_travel') {
    const tt = archive.time_travel_demo;
    const delId = qids.time_travel_delete || tt.statement_label;
    resEl.append(
      makeEl('p', 'res-note', `I deleted the database row for my 1-second repo (${tt.rescued_row.REPO_ID}), confirmed it vanished, then brought it right back using Snowflake's 90-day Time Travel history.`)
    );
    const grid = makeEl('div', 'diff-grid');
    const after = makeEl('div', 'diff-box is-after');
    after.append(
      makeEl('div', 'diff-k', 'AFTER DELETE'),
      makeEl('div', '', '0 rows left'),
      makeEl('div', 'diff-sub', `Delete ID: ${delId.slice(0, 18)}…`)
    );
    const rescued = makeEl('div', 'diff-box is-rescued');
    rescued.append(
      makeEl('div', 'diff-k', 'AFTER TIME TRAVEL'),
      makeEl('div', '', `${tt.rescued_row.REPO_ID}`),
      makeEl('div', 'diff-sub', 'Restored intact — 0 commits, 1-sec repo')
    );
    grid.append(after, rescued);
    resEl.appendChild(grid);
  } else if (queryKey === 'asof_altitude') {
    resEl.append(makeEl('p', 'res-note', 'Every real commit & blog post in 2026 grouped by month in India time (IST).'));
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>MONTH</th><th class="num">EVENTS</th><th class="num">LATE NIGHT (IST)</th></tr></thead>';
    const tb = document.createElement('tbody');
    (archive.monthly_telemetry || []).forEach((m) => {
      const tr = document.createElement('tr');
      tr.append(
        makeEl('td', '', m.month),
        makeEl('td', 'num', String(m.events)),
        makeEl('td', 'num', `${m.late_night}%`)
      );
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
    resEl.appendChild(wrap);
  } else if (queryKey === 'turbulence_peak') {
    resEl.append(makeEl('p', 'res-note', 'The single busiest month inside each 3-month quarter of 2026.'));
    const months = archive.monthly_telemetry || [];
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>QUARTER</th><th>TOP MONTH</th><th class="num">EVENTS</th><th class="num">LATE NIGHT</th></tr></thead>';
    const tb = document.createElement('tbody');
    [['Q1 (Jan–Mar)', 0, 3], ['Q2 (Apr–Jun)', 3, 6], ['Q3 (Jul–Sep)', 6, 9], ['Q4 (Oct–Dec)', 9, 12]].forEach(([lbl, a, b]) => {
      const arr = months.slice(a, b);
      if (!arr.length) return;
      const peak = [...arr].sort((x, y) => y.events - x.events)[0];
      const tr = document.createElement('tr');
      tr.append(
        makeEl('td', '', lbl),
        makeEl('td', '', peak.month),
        makeEl('td', 'num', String(peak.events)),
        makeEl('td', 'num', `${peak.late_night}%`)
      );
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
    resEl.appendChild(wrap);
  } else if (queryKey === 'silence_gap') {
    const gaps = archive.silence_gaps || [];
    resEl.append(makeEl('p', 'res-note', 'Every real break lasting 7 days or longer with zero public commits or blog posts.'));
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>STARTED</th><th>ENDED</th><th class="num">DAYS OFF</th></tr></thead>';
    const tb = document.createElement('tbody');
    (gaps.length ? gaps : [{ start: '—', end: '—', days: archive.metrics.longest_silence_days }]).slice(0, 5).forEach((g) => {
      const tr = document.createElement('tr');
      tr.append(makeEl('td', '', g.start), makeEl('td', '', g.end), makeEl('td', 'num', `${g.days} days`));
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
    resEl.appendChild(wrap);
  } else {
    const m = archive.metrics;
    resEl.append(
      makeEl('p', 'res-note', 'Snowflake scans all 365 days in sequence and automatically spots my longest breaks and coding streaks.')
    );
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>WHAT IT FOUND</th><th class="num">RESULT</th></tr></thead>';
    const tb = document.createElement('tbody');
    [
      ['Longest break (zero commits)', `${m.longest_silence_days} days`],
      ['Longest daily coding streak', `${m.longest_streak_days} days`],
      ['Active coding days in 2026', `${m.active_days} days`],
      ['Total real commits + blog posts', `${m.total_events}`],
    ].forEach(([k, v]) => {
      const tr = document.createElement('tr');
      tr.append(makeEl('td', '', k), makeEl('td', 'num', v));
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
    resEl.appendChild(wrap);
  }

  document.querySelectorAll('.sql-tab').forEach((btn) => {
    const active = btn.dataset.query === queryKey;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.setAttribute('tabindex', active ? '0' : '-1');
  });
}
