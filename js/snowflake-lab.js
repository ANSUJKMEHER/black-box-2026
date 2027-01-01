// Data Proof (Snowflake Lab) — Interactive Timezone Flip, Playable Time-Travel Rescue & Syntax-Highlighted SQL
// Safe DOM construction throughout (zero innerHTML injection risk, respects prefers-reduced-motion).

function makeEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let tzRaf = null;
let currentTz = 'IST';
let rescueTimers = [];
let rescueRunning = false;

function stopRescueDemo() {
  rescueTimers.forEach((t) => clearTimeout(t));
  rescueTimers = [];
  rescueRunning = false;
  document.querySelectorAll('#sql-code .sql-step').forEach((s) => {
    s.classList.remove('is-step-delete', 'is-step-check', 'is-step-restore');
  });
}

function appendHighlightedLine(target, line) {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('--')) {
    target.appendChild(makeEl('span', 'tok-cmt', line));
    return;
  }
  let last = 0;
  const tokenRe = /('(?:''|[^'])*')|\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|AS|AND|OR|DELETE|INSERT INTO|SET|WITH|LEFT JOIN|ASOF JOIN|ON|MATCH_CONDITION|QUALIFY|OVER|PARTITION BY|LIMIT|DISTINCT|UNION ALL|MATCH_RECOGNIZE|MEASURES|ONE ROW PER MATCH|PATTERN|DEFINE|BEFORE|STATEMENT|YEAR|HOUR|COUNT|COUNT_IF|SUM|ROUND|NULLIF|DATEDIFF|TO_CHAR|TO_DATE|DATE_TRUNC|CONVERT_TIMEZONE|LAG|ROW_NUMBER|COALESCE|FIRST|LAST|CLASSIFIER)\b/gi;
  let match;
  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > last) target.append(line.slice(last, match.index));
    if (match[1]) target.appendChild(makeEl('span', 'tok-str', match[1]));
    else target.appendChild(makeEl('span', 'tok-kw', match[2]));
    last = tokenRe.lastIndex;
  }
  if (last < line.length) target.append(line.slice(last));
}

function appendHighlightedSQL(container, sql, stepBlocks = null) {
  container.innerHTML = '';
  if (!stepBlocks) {
    sql.split('\n').forEach((line, idx, arr) => {
      appendHighlightedLine(container, line);
      if (idx < arr.length - 1) container.append('\n');
    });
    return;
  }
  // Wrap each logical query step in a highlightable block for the playable Time Travel demo
  stepBlocks.forEach((blk, bIdx) => {
    const span = makeEl('span', 'sql-step');
    span.dataset.step = blk.step;
    blk.text.split('\n').forEach((line, idx, arr) => {
      appendHighlightedLine(span, line);
      if (idx < arr.length - 1) span.append('\n');
    });
    container.appendChild(span);
    if (bIdx < stepBlocks.length - 1) container.append('\n');
  });
}

function buildQueries(archive) {
  const targetRepo = archive.time_travel_demo?.rescued_row?.REPO_ID || 'ANSUJKMEHER/backup';
  const ttBlocks = [
    {
      step: 'delete',
      text: `-- Delete one row, then bring it right back
DELETE FROM REPO_LIFECYCLE
 WHERE REPO_ID = '${targetRepo}';
SET delete_qid = LAST_QUERY_ID();`,
    },
    {
      step: 'check',
      text: `-- Live table now returns 0 rows
SELECT COUNT(*) AS rows_after_delete
  FROM REPO_LIFECYCLE
 WHERE REPO_ID = '${targetRepo}';`,
    },
    {
      step: 'restore',
      text: `-- Restore exact row from before the DELETE
SELECT REPO_ID, STATUS, LIFESPAN_DAYS, COMMITS
  FROM REPO_LIFECYCLE
       BEFORE (STATEMENT => $delete_qid)
 WHERE REPO_ID = '${targetRepo}';`,
    },
  ];
  return {
    time_travel: {
      file: 'snowflake/03_time_travel_rescue.sql',
      qidKey: 'time_travel_rescue',
      title: 'Undo a Deleted Row (Time Travel)',
      blocks: ttBlocks,
      sql: ttBlocks.map((b) => b.text).join('\n\n'),
    },
    asof_altitude: {
      file: 'snowflake/02_transform_metrics.sql',
      qidKey: 'asof_altitude',
      title: 'Latest DEV Post Before Each Commit',
      sql: `-- For each commit, find the latest earlier DEV post
SELECT c.EVENT_DATE_IST,
       c.REPO_OR_SLUG,
       c.COMMIT_MSG,
       p.DEV_TITLE AS LAST_DEV_POST_PRIOR,
       DATEDIFF('day', p.EVENT_DATE_IST, c.EVENT_DATE_IST) AS DAYS_SINCE_POST
  FROM (SELECT * FROM DT_SILVER_EVENTS WHERE SOURCE = 'GITHUB') c
  ASOF JOIN (SELECT * FROM DT_SILVER_EVENTS WHERE SOURCE = 'DEV') p
    MATCH_CONDITION (c.EVENT_TS >= p.EVENT_TS)
 ORDER BY c.EVENT_TS DESC
 LIMIT 20;`,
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

function animateNumber(el, fromVal, toVal, suffix = '%', dur = 420) {
  if (!el) return;
  if (tzRaf) cancelAnimationFrame(tzRaf);
  if (prefersReducedMotion()) {
    el.textContent = `${toVal.toFixed(1)}${suffix}`;
    return;
  }
  const start = performance.now();
  const tick = (now) => {
    const u = Math.max(0, Math.min(1, (now - start) / dur));
    const eased = 1 - Math.pow(1 - u, 3);
    const cur = fromVal + (toVal - fromVal) * eased;
    el.textContent = `${cur.toFixed(1)}${suffix}`;
    if (u < 1) tzRaf = requestAnimationFrame(tick);
    else tzRaf = null;
  };
  tzRaf = requestAnimationFrame(tick);
}

function getLateNightStats(archive) {
  const istPct = Number(archive?.metrics?.late_night_pct ?? 24.1);
  const utcPct = Number(archive?.metrics?.late_night_utc_pct ?? 5.3);
  const total = Number(archive?.metrics?.total_events ?? 619);
  const istCount = Math.round((istPct / 100) * total);
  const utcCount = Math.round((utcPct / 100) * total);
  return { istPct, utcPct, total, istCount, utcCount };
}

export function setTimezoneMode(archive, mode, animate = true) {
  currentTz = mode === 'UTC' ? 'UTC' : 'IST';
  const { istPct, utcPct, total, istCount, utcCount } = getLateNightStats(archive);
  const hasUtcData = Number.isFinite(archive?.metrics?.late_night_utc_pct);
  renderHourlyClock(archive, currentTz);

  document.querySelectorAll('#tz-toggle .tz-btn').forEach((btn) => {
    const active = btn.dataset.tz === currentTz;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const numEl = document.getElementById('tz-big-num');
  const copyEl = document.getElementById('tz-big-copy');
  const targetPct = currentTz === 'UTC' ? utcPct : istPct;
  const fromPct = numEl ? (parseFloat(numEl.textContent) || (currentTz === 'UTC' ? istPct : utcPct)) : targetPct;

  if (numEl) {
    if (animate) animateNumber(numEl, fromPct, targetPct, '%');
    else numEl.textContent = `${targetPct.toFixed(1)}%`;
    numEl.classList.toggle('is-utc', currentTz === 'UTC');
  }

  if (copyEl) {
    copyEl.innerHTML = '';
    if (!hasUtcData) {
      copyEl.textContent = 'Browser preview uses this handle’s local commit profile.';
    } else if (currentTz === 'UTC') {
      copyEl.append(
        'Raw GitHub timestamps in UTC show only ',
        makeEl('strong', '', `${utcCount} of ${total} commits`),
        ' past 10 PM — making me look like a daytime coder. Tap ',
        makeEl('strong', '', 'India (IST)'),
        ' to see what actually happened.'
      );
    } else {
      copyEl.append(
        `GitHub logs in UTC (${utcPct.toFixed(1)}%, only ${utcCount} late-night). Flipping to `,
        makeEl('strong', '', 'India time (IST)'),
        ' shows ',
        makeEl('strong', '', `${istCount} commits past 10 PM`),
        ' — nearly ',
        makeEl('strong', '', '5× higher'),
        '.'
      );
    }
  }

  // Sync the first fleet comparison bar ("Late-night coding") smoothly without rebuilding the grid!
  const firstFill = document.querySelector('#fleet-bars .fleet-row:first-child .fr-fill');
  const firstNums = document.querySelector('#fleet-bars .fleet-row:first-child .fr-nums');
  const firstInterp = document.querySelector('#fleet-bars .fleet-row:first-child .fr-interp');
  if (firstFill && hasUtcData) {
    firstFill.style.width = `${Math.max(4, targetPct)}%`;
    firstFill.style.background = currentTz === 'UTC' ? '#64748B' : '#FF5722';
  }
  if (firstNums && hasUtcData) {
    firstNums.textContent = currentTz === 'UTC'
      ? `${utcPct.toFixed(1)}% UTC (${utcCount} of ${total})`
      : `${istPct.toFixed(1)}% IST (${istCount} of ${total})`;
  }
  if (firstInterp && hasUtcData) {
    firstInterp.textContent = currentTz === 'UTC'
      ? `Viewing raw UTC clocks — looks like only ${utcCount} late-night commits.`
      : `Viewing real India time (IST) — ${istCount} late-night commits vs only ${utcCount} in UTC.`;
  }
}

function renderHourlyClock(archive, mode) {
  const svg = document.getElementById('hour-clock');
  const note = document.getElementById('clock-proof-note');
  if (!svg) return;
  const values = mode === 'UTC' ? archive?.hourly_clock_utc : archive?.hourly_clock_ist;
  if (!Array.isArray(values) || values.length !== 24) {
    svg.replaceChildren();
    if (note) note.textContent = 'Hourly counts are available in the verified archive data.';
    return;
  }
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    return node;
  };
  svg.replaceChildren();
  const cx = 160; const cy = 92; const max = Math.max(1, ...values);
  svg.append(make('circle', { cx, cy, r: 62, fill: 'none', stroke: '#334255', 'stroke-width': 1 }));
  svg.append(make('circle', { cx, cy, r: 31, fill: '#172331', stroke: '#526477', 'stroke-width': 1 }));
  values.forEach((count, hour) => {
    const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
    const inner = 39;
    const outer = inner + 10 + (count / max) * 43;
    const x1 = cx + Math.cos(angle) * inner; const y1 = cy + Math.sin(angle) * inner;
    const x2 = cx + Math.cos(angle) * outer; const y2 = cy + Math.sin(angle) * outer;
    const late = hour >= 22 || hour < 4;
    svg.append(make('line', { x1, y1, x2, y2, stroke: late ? '#FF6B3D' : '#9CB2C5', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  });
  const label = make('text', { x: cx, y: cy - 2, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-size': 17, 'font-family': 'IBM Plex Mono, monospace', 'font-weight': 600 });
  label.textContent = mode;
  svg.append(label);
  const sub = make('text', { x: cx, y: cy + 15, 'text-anchor': 'middle', fill: '#BAC6D2', 'font-size': 9, 'font-family': 'IBM Plex Mono, monospace' });
  sub.textContent = '22–03 highlighted';
  svg.append(sub);
  if (note) note.textContent = `${values.reduce((sum, n) => sum + n, 0)} events by ${mode} hour · orange marks 10 PM–3:59 AM`;
}

export function renderFleetBars(archive, tzMode = currentTz) {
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

  // Apply current UTC/IST state onto Surprise 01 & the first bar immediately
  setTimezoneMode(archive, tzMode, false);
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

function setSqlStepHighlight(stepName) {
  document.querySelectorAll('#sql-code .sql-step').forEach((s) => {
    s.classList.remove('is-step-delete', 'is-step-check', 'is-step-restore');
    if (stepName && s.dataset.step === stepName) {
      s.classList.add(`is-step-${stepName}`);
    }
  });
}

function runRescueAnimation(rowEl, badgeEl, statusEl, btnEl, repoId) {
  stopRescueDemo();
  rescueRunning = true;
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Replaying…';
  }

  // Step 1: DELETE fires
  rowEl.dataset.state = 'deleting';
  badgeEl.textContent = 'DELETED';
  statusEl.dataset.phase = 'delete';
  statusEl.textContent = `Step 1 / 3: DELETE removed ${repoId} from REPO_LIFECYCLE.`;
  setSqlStepHighlight('delete');

  const t1 = setTimeout(() => {
    // Step 2: Check live table (0 rows!)
    rowEl.dataset.state = 'empty';
    badgeEl.textContent = '0 ROWS';
    statusEl.dataset.phase = 'check';
    statusEl.textContent = 'Step 2 / 3: SELECT COUNT(*) → 0 rows left. Rewinding 90-day Time Travel…';
    setSqlStepHighlight('check');
  }, prefersReducedMotion() ? 220 : 1050);

  const t2 = setTimeout(() => {
    // Step 3: BEFORE (STATEMENT => $delete_qid) restores exact row!
    rowEl.dataset.state = 'restored';
    badgeEl.textContent = 'RESTORED';
    statusEl.dataset.phase = 'restore';
    statusEl.textContent = 'Step 3 / 3: Exact row brought back intact via BEFORE (STATEMENT => $delete_qid).';
    setSqlStepHighlight('restore');
    rescueRunning = false;
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = '↻ Replay Delete → Undo';
    }
  }, prefersReducedMotion() ? 450 : 2250);

  rescueTimers.push(t1, t2);
}

export function renderQueryPanel(archive, queryKey) {
  stopRescueDemo();
  const QUERIES = buildQueries(archive);
  const q = QUERIES[queryKey] || QUERIES.time_travel;
  const fileEl = document.getElementById('sql-filename');
  const codeEl = document.getElementById('sql-code');
  const resEl = document.getElementById('sql-result');
  if (!fileEl || !codeEl || !resEl) return;

  fileEl.textContent = q.file;
  appendHighlightedSQL(codeEl, q.sql, q.blocks || null);
  resEl.innerHTML = '';

  const qids = (archive.snowflake_meta && archive.snowflake_meta.verified_query_ids) || {};
  const liveQid = qids[q.qidKey];
  const isLive = archive.snowflake_meta?.mode === 'verified_live' && Boolean(liveQid);

  const head = makeEl('div', `res-head${isLive ? ' is-verified' : ''}`);
  const idLine = makeEl('span', '', isLive ? `VERIFIED · ${liveQid}` : 'PREVIEW ONLY');
  const stateLine = makeEl('span', '', isLive ? 'LIVE RUN' : 'NOT YET RUN');
  head.append(idLine, stateLine);
  if (isLive) {
    const copyBtn = makeEl('button', 'qid-copy', 'COPY QUERY ID');
    copyBtn.type = 'button';
    copyBtn.setAttribute('aria-label', `Copy verified Snowflake query ID ${liveQid}`);
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(liveQid);
        copyBtn.textContent = 'COPIED';
        window.setTimeout(() => { copyBtn.textContent = 'COPY QUERY ID'; }, 1400);
      } catch {
        copyBtn.textContent = 'COPY UNAVAILABLE';
      }
    });
    head.append(copyBtn);
  }
  resEl.append(head, makeEl('h4', 'res-title', q.title));

  if (queryKey === 'time_travel') {
    const tt = archive.time_travel_demo;
    const delId = qids.time_travel_delete || tt.statement_label;
    resEl.append(
      makeEl('p', 'res-note', `I deleted the database row for my 1-second repo (${tt.rescued_row.REPO_ID}), confirmed it vanished, then brought it right back using Snowflake's 90-day Time Travel history.`)
    );

    // Interactive Playable Delete -> Time Travel Rescue Demo!
    const demoBox = makeEl('div', 'tt-demo');
    const demoHead = makeEl('div', 'tt-head');
    demoHead.appendChild(makeEl('span', 'tt-table-lbl', 'REPO_LIFECYCLE · 1 ROW'));
    const replayBtn = makeEl('button', 'tt-btn', '▶ Simulate Delete → Undo');
    replayBtn.type = 'button';
    replayBtn.id = 'tt-replay-btn';
    demoHead.appendChild(replayBtn);

    const rowBox = makeEl('div', 'tt-row');
    rowBox.dataset.state = 'live';
    const rowMain = makeEl('div', 'tt-row-main');
    rowMain.append(
      makeEl('strong', '', tt.rescued_row.REPO_ID),
      makeEl('span', '', '0 commits · 1-sec repo · 2026-10-31')
    );
    const badge = makeEl('span', 'tt-row-badge', 'LIVE ROW');
    rowBox.append(rowMain, badge);

    const emptyMsg = makeEl('div', 'tt-empty-msg', '0 rows returned — live table is empty');
    rowBox.appendChild(emptyMsg);

    const statusLine = makeEl('div', 'tt-status', 'Press the button to watch the real 3-step SQL rescue play out.');
    demoBox.append(demoHead, rowBox, statusLine);
    resEl.appendChild(demoBox);

    replayBtn.addEventListener('click', () => {
      if (rescueRunning) return;
      runRescueAnimation(rowBox, badge, statusLine, replayBtn, tt.rescued_row.REPO_ID);
    });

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
    resEl.append(makeEl('p', 'res-note', 'The verified ASOF JOIN matches each commit to its latest prior DEV post. The companion timeline below shows each post and the first real commit after it, derived directly from the same event CSV.'));
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>DEV POST</th><th>NEXT COMMIT</th><th class="num">DAYS LATER</th></tr></thead>';
    const tb = document.createElement('tbody');
    (archive.asof_links || []).forEach((link) => {
      const tr = document.createElement('tr');
      tr.append(
        makeEl('td', '', `${link.date} · ${link.title}`),
        makeEl('td', '', link.next_commit_date ? `${link.next_commit_date} · ${link.next_commit_repo}` : 'No later commit in 2026'),
        makeEl('td', 'num', link.days_to_next_commit === null ? '—' : String(link.days_to_next_commit))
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
  } else if (queryKey === 'regimes') {
    resEl.append(makeEl('p', 'res-note', 'These exact daily runs match the SQL definition: zero-event STALL or at least five-event SPRINT, lasting 3+ consecutive days.'));
    const wrap = makeEl('div', 'res-table-wrap');
    const tbl = makeEl('table', 'res-table');
    tbl.innerHTML = '<thead><tr><th>TYPE</th><th>START</th><th>END</th><th class="num">DAYS</th><th class="num">EVENTS</th></tr></thead>';
    const tb = document.createElement('tbody');
    (archive.match_recognize_spans || []).slice(0, 20).forEach((span) => {
      const tr = document.createElement('tr');
      tr.append(makeEl('td', '', span.type), makeEl('td', '', span.start), makeEl('td', '', span.end), makeEl('td', 'num', String(span.duration_days)), makeEl('td', 'num', String(span.total_events)));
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
