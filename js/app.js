// BLACK BOX 2026 (v3) — App Orchestrator
// Features: real UNSEAL & PLAY TAPE animated scrub (JAN→DEC), localStorage persistence,
//           ?user=<handle> shareable URL, ctrl/meta/alt shortcut guard, reduced-motion JS guard,
//           Copy SQL fallback, keyboard placard modal (?), TX->month cross-jump!

import { renderFlightPath, scrubFlightPath } from './flight-path.js';
import { getFilteredIncidents, updateFilterCounts, renderStrips, openDrawer, closeDrawer } from './strips.js';
import { renderFleetBars, renderSnowflakeMeta, renderQueryPanel, setTimezoneMode } from './snowflake-lab.js';
import { renderComms } from './comms.js';
import { fetchGitHubFlight, drawBoardingPass, downloadBoardingPass, ensureCanvasFonts } from './boarding-pass.js';
import { isAudioEnabled, setAudioEnabled, playClick, playLatch } from './audio.js';
import { initRecoveryGame } from './recovery-game.js';

const STORAGE_KEY = 'bb26_prefs_v1';

const state = {
  primaryArchive: null,
  archive: null,
  pendingLiveArchive: null,
  sealed: true,
  activeMonth: 6, // Peak month (JUL) by default — never an empty apron!
  statusFilter: 'ALL',
  monthFilter: null,
  focusedStripIdx: -1,
  openStripIdx: -1,
  commsSort: 'NEWEST',
  activeQuery: 'time_travel',
  tzMode: 'IST',
  tapeTimer: null,
};

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      sealed: state.sealed,
      activeMonth: state.activeMonth,
      commsSort: state.commsSort,
      activeQuery: state.activeQuery,
      audioEnabled: isAudioEnabled(),
    }));
  } catch { /* ignore storage errors */ }
}

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch { return {}; }
}

function announce(msg) {
  const sr = document.getElementById('sr-status');
  if (sr) {
    sr.textContent = '';
    setTimeout(() => { sr.textContent = msg; }, 20);
  }
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function hydrateHero(archive) {
  const f = archive.flight;
  const m = archive.metrics;
  setText('tb-callsign', archive.is_sample ? 'SAMPLE 2026' : 'BLACK BOX 2026');
  setText('spec-events', String(m.github_commits_2026 ?? m.total_events));
  setText('spec-landings', String(m.safe_landings).padStart(2, '0'));
  setText('spec-aborts', String(m.aborted_flights).padStart(2, '0'));
  setText('spec-silence', `${m.longest_silence_days}d`);
  setText('lcd-callsign', f.github_username || f.callsign);
  setText('lcd-sector', 'JAN – DEC 2026');
  setText('fdr-hash', archive.snowflake_meta?.mode === 'verified_live' ? 'SNOWFLAKE VERIFIED · 7 QUERIES' : f.seal_hash);

  const sampleBanner = document.getElementById('sample-banner');
  if (sampleBanner) sampleBanner.hidden = !archive.is_sample;
}

function jumpTo(selector) {
  const el = document.querySelector(selector);
  if (!el) return;
  playClick(520, 0.02);
  el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function selectMonth(idx, silent = false) {
  state.activeMonth = idx;
  if (!silent) playClick(600, 0.022);
  renderFlightPath(state.archive, state.activeMonth, {
    onSelectMonth: (i) => { stopTape(); selectMonth(i); },
    onScrubStart: () => stopTape(),
  });
  savePrefs();
}

function startTape() {
  stopTape();
  const btn = document.getElementById('btn-play-tape');
  if (btn) {
    btn.classList.add('is-playing');
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = '❚❚ PAUSE';
  }
  const months = state.archive?.monthly_telemetry || [];
  if (!months.length) return;

  let cur = state.activeMonth >= months.length - 1 ? 0 : state.activeMonth;
  selectMonth(cur, true);
  playClick(440 + cur * 28, 0.03);

  state.tapeTimer = setInterval(() => {
    cur += 1;
    if (cur >= months.length) {
      stopTape();
      announce('Tape playback complete through December 2026.');
      return;
    }
    selectMonth(cur, true);
    playClick(440 + cur * 28, 0.028);
  }, prefersReducedMotion() ? 700 : 660);
}

function stopTape() {
  if (state.tapeTimer) {
    clearInterval(state.tapeTimer);
    state.tapeTimer = null;
  }
  const btn = document.getElementById('btn-play-tape');
  if (btn) {
    btn.classList.remove('is-playing');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '▶ AUTO-PLAY YEAR';
  }
}

function renderFilteredStrips() {
  const filtered = getFilteredIncidents(state.archive, state.statusFilter, state.monthFilter);
  const clearBtn = document.getElementById('clear-month-filter');
  if (clearBtn) {
    clearBtn.hidden = state.monthFilter === null;
    if (state.monthFilter !== null) {
      const mName = state.archive.monthly_telemetry[state.monthFilter]?.month || '';
      clearBtn.textContent = `Month: ${mName} ×`;
    }
  }
  renderStrips(filtered, state.focusedStripIdx, (idx, invokerEl) => {
    state.focusedStripIdx = idx;
    state.openStripIdx = idx;
    playClick(700, 0.03);
    renderFilteredStrips();
    openDrawer(filtered[idx], invokerEl);
  });
}

function renderAll() {
  if (!state.archive) return;
  hydrateHero(state.archive);
  renderFlightPath(state.archive, state.activeMonth, {
    onSelectMonth: (i) => { stopTape(); selectMonth(i); },
    onScrubStart: () => stopTape(),
  });
  updateFilterCounts(state.archive);
  renderFilteredStrips();
  renderComms(state.archive, state.commsSort, (monthIdx) => {
    stopTape();
    selectMonth(monthIdx);
    jumpTo('#flight-path');
  });
  renderSnowflakeMeta(state.archive);
  renderFleetBars(state.archive, state.tzMode);
  setTimezoneMode(state.archive, state.tzMode, false);
  renderQueryPanel(state.archive, state.activeQuery);
  drawBoardingPass(state.archive);
}

function setSealed(nextSealed, shouldScroll = false, shouldPlayTape = false) {
  state.sealed = nextSealed;
  document.body.classList.toggle('state-sealed', nextSealed);
  document.body.classList.toggle('state-unsealed', !nextSealed);

  const latch = document.getElementById('fdr-latch');
  if (latch) latch.setAttribute('aria-pressed', nextSealed ? 'false' : 'true');

  setText('fdr-status-banner', nextSealed ? 'SEALED — CLICK SWITCH' : 'OPENED — PLAYING 2026');
  setText('lcd-tape', nextSealed ? 'READY TO PLAY' : 'OPEN · EXPLORE BELOW');
  setText('latch-caption', nextSealed ? 'OPEN BOX' : 'CLOSE BOX');
  setText('btn-unseal-label', nextSealed ? 'PLAY MY 2026 →' : 'JUMP TO CHART ↓');
  playLatch(!nextSealed);
  savePrefs();

  if (nextSealed) stopTape();
  else if (shouldScroll) {
    jumpTo('#flight-path');
    if (shouldPlayTape) {
      state.activeMonth = 0;
      setTimeout(() => startTape(), 450);
    }
  }
}

function updateScrollTelemetry() {
  const scrollTop = window.scrollY;
  const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.max(0, (scrollTop / docH) * 100));
  const bar = document.getElementById('scroll-progress');
  if (bar) bar.style.width = `${pct.toFixed(1)}%`;
  const plane = document.getElementById('scroll-plane');
  if (plane) {
    const safePct = Math.max(1.2, Math.min(98.5, pct));
    plane.style.left = `calc(${safePct.toFixed(2)}% - 8px)`;
  }

  const sections = [
    ['#top', '00 / RECORDER', -1],
    ['#flight-path', '01 / FLIGHT PROFILE', 0],
    ['#strips', '02 / INCIDENT LOG', 1],
    ['#comms', '03 / RADIO LOG', 2],
    ['#snowflake-lab', '04 / SNOWFLAKE LAB', 3],
    ['#boarding-pass', '05 / BOARDING PASS', 4],
  ];

  let active = sections[0];
  if (scrollTop + window.innerHeight >= document.documentElement.scrollHeight - 24) {
    active = sections[sections.length - 1];
  } else {
    for (const s of sections) {
      const node = document.querySelector(s[0]);
      if (node && node.getBoundingClientRect().top <= 140) active = s;
    }
  }
  setText('tb-section-label', active[1]);
  document.querySelectorAll('.tb-link').forEach((btn, i) => {
    btn.classList.toggle('is-current', i === active[2]);
  });
}

function openKbdModal() {
  const m = document.getElementById('kbd-modal');
  const bg = document.getElementById('drawer-backdrop');
  if (m && bg) {
    bg.hidden = false;
    m.hidden = false;
    document.getElementById('kbd-close')?.focus();
  }
}
function closeKbdModal() {
  const m = document.getElementById('kbd-modal');
  const drawer = document.getElementById('cvr-drawer');
  const bg = document.getElementById('drawer-backdrop');
  if (m) m.hidden = true;
  if (bg && (!drawer || drawer.hidden)) bg.hidden = true;
}

function syncStatusFilterButtons() {
  document.querySelectorAll('#status-filters .flt-btn').forEach((btn) => {
    const active = btn.dataset.filter === state.statusFilter;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function stepFocus(delta) {
  const filtered = getFilteredIncidents(state.archive, state.statusFilter, state.monthFilter);
  if (!filtered.length) return;
  const drawerOpen = !document.getElementById('cvr-drawer')?.hidden;
  if (drawerOpen) { stepDrawer(delta); return; }
  state.focusedStripIdx = (state.focusedStripIdx + delta + filtered.length) % filtered.length;
  renderFilteredStrips();
  playClick(560, 0.018);
  const el = document.querySelectorAll('.atc-strip')[state.focusedStripIdx];
  if (el) el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

function stepDrawer(delta) {
  const filtered = getFilteredIncidents(state.archive, state.statusFilter, state.monthFilter);
  if (!filtered.length) return;
  state.openStripIdx = (state.openStripIdx + delta + filtered.length) % filtered.length;
  state.focusedStripIdx = state.openStripIdx;
  renderFilteredStrips();
  openDrawer(filtered[state.openStripIdx]);
  playClick(640, 0.02);
}

function bindEvents() {
  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => jumpTo(btn.dataset.jump));
  });
  document.querySelectorAll('[data-sql-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeQuery = btn.dataset.sqlJump;
      renderQueryPanel(state.archive, state.activeQuery);
      document.querySelectorAll('.sql-tab').forEach((tab) => {
        const active = tab.dataset.query === state.activeQuery;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.setAttribute('tabindex', active ? '0' : '-1');
      });
      jumpTo('#sql-tabs');
    });
  });

  const monthScrubber = document.getElementById('month-scrubber');
  monthScrubber?.addEventListener('input', () => scrubFlightPath(monthScrubber.value, state.archive));
  monthScrubber?.addEventListener('change', () => {
    stopTape();
    selectMonth(Math.round(Number(monthScrubber.value)));
  });

  document.getElementById('btn-unseal')?.addEventListener('click', () => {
    if (state.sealed) setSealed(false, true, true);
    else jumpTo('#flight-path');
  });

  document.getElementById('fdr-latch')?.addEventListener('click', () => setSealed(!state.sealed, false, false));

  document.getElementById('btn-play-tape')?.addEventListener('click', () => {
    if (state.tapeTimer) stopTape();
    else {
      if (state.sealed) setSealed(false, false, false);
      startTape();
    }
  });

  const audioBtn = document.getElementById('audio-toggle');
  audioBtn?.addEventListener('click', () => {
    const next = setAudioEnabled(!isAudioEnabled());
    audioBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    const lbl = audioBtn.querySelector('.tb-audio-label');
    if (lbl) lbl.textContent = next ? 'Sound On' : 'Sound Off';
    savePrefs();
  });

  document.getElementById('md-filter-btn')?.addEventListener('click', () => {
    state.monthFilter = state.activeMonth;
    state.statusFilter = 'ALL';
    syncStatusFilterButtons();
    renderFilteredStrips();
    jumpTo('#strips');
  });

  document.getElementById('clear-month-filter')?.addEventListener('click', () => {
    state.monthFilter = null;
    renderFilteredStrips();
  });

  document.querySelectorAll('#status-filters .flt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.statusFilter = btn.dataset.filter;
      state.focusedStripIdx = -1;
      playClick(580, 0.02);
      syncStatusFilterButtons();
      renderFilteredStrips();
    });
  });

  document.querySelectorAll('#comms-sort .flt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.commsSort = btn.dataset.sort;
      playClick(580, 0.02);
      renderComms(state.archive, state.commsSort, (monthIdx) => {
        stopTape();
        selectMonth(monthIdx);
        jumpTo('#flight-path');
      });
      savePrefs();
    });
  });

  document.getElementById('drawer-close')?.addEventListener('click', closeDrawer);
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => { closeDrawer(); closeKbdModal(); });
  document.getElementById('kbd-close')?.addEventListener('click', closeKbdModal);
  document.getElementById('dr-prev')?.addEventListener('click', () => stepDrawer(-1));
  document.getElementById('dr-next')?.addEventListener('click', () => stepDrawer(1));

  document.querySelectorAll('#tz-toggle .tz-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tzMode = btn.dataset.tz === 'UTC' ? 'UTC' : 'IST';
      playClick(state.tzMode === 'IST' ? 740 : 480, 0.025);
      setTimezoneMode(state.archive, state.tzMode, true);
    });
  });

  const sqlTabBtns = Array.from(document.querySelectorAll('.sql-tab'));
  sqlTabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      state.activeQuery = btn.dataset.query;
      playClick(640, 0.02);
      renderQueryPanel(state.archive, state.activeQuery);
      savePrefs();
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + sqlTabBtns.length) % sqlTabBtns.length;
        state.activeQuery = sqlTabBtns[nextIdx].dataset.query;
        playClick(640, 0.02);
        renderQueryPanel(state.archive, state.activeQuery);
        sqlTabBtns[nextIdx].focus();
        savePrefs();
      }
    });
  });

  document.getElementById('sql-copy-btn')?.addEventListener('click', async () => {
    const codeEl = document.getElementById('sql-code');
    const code = codeEl?.textContent || '';
    const btn = document.getElementById('sql-copy-btn');
    try {
      await navigator.clipboard.writeText(code);
      if (btn) btn.textContent = 'COPIED';
      announce('SQL copied to clipboard.');
      playClick(820, 0.03);
    } catch {
      if (codeEl && window.getSelection) {
        const range = document.createRange();
        range.selectNodeContents(codeEl);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        try { document.execCommand('copy'); } catch { /* ignore */ }
      }
      if (btn) btn.textContent = 'SELECTED';
      announce('SQL selected for manual copy.');
    }
    setTimeout(() => { if (btn) btn.textContent = 'COPY SQL'; }, 1500);
  });

  const form = document.getElementById('github-form');
  const input = document.getElementById('gh-input');
  const statusEl = document.getElementById('gh-status');
  const loadMainBtn = document.getElementById('bp-load-main');
  const shareBtn = document.getElementById('bp-share');
  const resetBtn = document.getElementById('bp-reset');
  const defaultBpNote = document.getElementById('bp-summary-note')?.textContent || '';

  async function runGitHubScan(username, autoLoad = false) {
    if (!statusEl) return;
    statusEl.className = 'gh-status';
    statusEl.textContent = `Scanning @${username.replace(/^@/, '')}...`;
    const submitBtn = document.getElementById('gh-submit');
    if (submitBtn) submitBtn.disabled = true;

    try {
      const liveArchive = await fetchGitHubFlight(username);
      state.pendingLiveArchive = liveArchive;
      await ensureCanvasFonts();
      drawBoardingPass(liveArchive);
      statusEl.className = 'gh-status is-ok';
      statusEl.textContent = `Ready: @${liveArchive.flight.github_username} (${liveArchive.metrics.takeoffs} takeoffs · ${liveArchive.metrics.safe_landings} landed)`;
      setText('bp-summary-note', liveArchive.flight.summary_line);
      if (loadMainBtn) loadMainBtn.disabled = false;
      if (shareBtn) shareBtn.hidden = false;
      playLatch(true);
      if (autoLoad) {
        loadPendingIntoMain();
      }
    } catch (err) {
      statusEl.className = 'gh-status is-err';
      statusEl.textContent = err.message || 'Could not fetch GitHub profile.';
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  function loadPendingIntoMain() {
    if (!state.pendingLiveArchive) return;
    stopTape();
    state.archive = state.pendingLiveArchive;
    const peakIdx = state.archive.monthly_telemetry.findIndex((m) => m.month === state.archive.metrics.peak_month);
    state.activeMonth = Math.max(0, peakIdx);
    state.statusFilter = 'ALL';
    state.monthFilter = null;
    state.focusedStripIdx = -1;
    syncStatusFilterButtons();
    renderAll();
    if (resetBtn) resetBtn.hidden = false;
    setSealed(false, false, false);
    jumpTo('#flight-path');
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('user', state.archive.flight.github_username);
      window.history.replaceState({}, '', url);
    } catch { /* ignore */ }
  }

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (input?.value.trim()) runGitHubScan(input.value);
  });

  document.querySelectorAll('.gh-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (input) input.value = btn.dataset.preset;
      runGitHubScan(btn.dataset.preset);
    });
  });

  document.getElementById('bp-download')?.addEventListener('click', async () => {
    await downloadBoardingPass(state.pendingLiveArchive || state.archive);
    playClick(760, 0.035);
    announce('Boarding pass PNG downloaded.');
  });

  loadMainBtn?.addEventListener('click', loadPendingIntoMain);

  shareBtn?.addEventListener('click', async () => {
    const target = (state.pendingLiveArchive || state.archive)?.flight?.github_username;
    if (!target) return;
    const url = new URL(window.location.href);
    url.searchParams.set('user', target);
    try {
      await navigator.clipboard.writeText(url.toString());
      shareBtn.textContent = 'LINK COPIED';
      setTimeout(() => { shareBtn.textContent = 'COPY SHARE LINK'; }, 1500);
    } catch { /* ignore */ }
  });

  resetBtn?.addEventListener('click', () => {
    stopTape();
    state.archive = state.primaryArchive;
    const peakIdx = state.primaryArchive.monthly_telemetry.findIndex((m) => m.month === state.primaryArchive.metrics.peak_month);
    state.activeMonth = Math.max(0, peakIdx);
    state.statusFilter = 'ALL';
    state.monthFilter = null;
    resetBtn.hidden = true;
    if (shareBtn) shareBtn.hidden = true;
    setText('bp-summary-note', defaultBpNote);
    syncStatusFilterButtons();
    renderAll();
    if (statusEl) {
      statusEl.className = 'gh-status';
      statusEl.textContent = `Returned to @${state.primaryArchive.flight.github_username}.`;
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('user');
      window.history.replaceState({}, '', url);
    } catch { /* ignore */ }
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof Element && e.target.closest('#recovery-game-panel')) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') { closeDrawer(); closeKbdModal(); return; }
    if (e.key === '?') { e.preventDefault(); openKbdModal(); return; }
    if (e.key === '1') jumpTo('#flight-path');
    else if (e.key === '2') jumpTo('#strips');
    else if (e.key === '3') jumpTo('#comms');
    else if (e.key === '4') jumpTo('#snowflake-lab');
    else if (e.key === '5') jumpTo('#boarding-pass');
    else if (e.key === 'u' || e.key === 'U') setSealed(!state.sealed, false, false);
    else if (e.key === 'p' || e.key === 'P') document.getElementById('btn-play-tape')?.click();
    else if (e.key === 'm' || e.key === 'M') audioBtn?.click();
    else if (e.key === 'j' || e.key === 'J') stepFocus(1);
    else if (e.key === 'k' || e.key === 'K') stepFocus(-1);
    else if (e.key === 'Enter' && state.focusedStripIdx >= 0 && document.getElementById('cvr-drawer')?.hidden) {
      const active = document.activeElement;
      if (active && active !== document.body && !active.classList.contains('atc-strip')) return;
      const filtered = getFilteredIncidents(state.archive, state.statusFilter, state.monthFilter);
      if (filtered[state.focusedStripIdx]) {
        state.openStripIdx = state.focusedStripIdx;
        openDrawer(filtered[state.focusedStripIdx], active instanceof HTMLElement ? active : null);
      }
    }
  });

  window.addEventListener('scroll', updateScrollTelemetry, { passive: true });
}

async function init() {
  try {
    const res = await fetch('data/archive.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Failed to load archive.json (${res.status})`);
    const data = await res.json();
    state.primaryArchive = data;
    state.archive = data;

    const prefs = loadPrefs();
    const peakIdx = data.monthly_telemetry.findIndex((m) => m.month === data.metrics.peak_month);
    state.activeMonth = Number.isInteger(prefs.activeMonth) && prefs.activeMonth >= 0 && prefs.activeMonth <= 11
      ? prefs.activeMonth
      : Math.max(0, peakIdx);
    if (['NEWEST', 'OLDEST', 'ENGAGED'].includes(prefs.commsSort)) state.commsSort = prefs.commsSort;
    if (['time_travel', 'asof_altitude', 'turbulence_peak', 'silence_gap', 'regimes'].includes(prefs.activeQuery)) {
      state.activeQuery = prefs.activeQuery;
    }
    if (prefs.audioEnabled) {
      setAudioEnabled(true);
      const ab = document.getElementById('audio-toggle');
      ab?.setAttribute('aria-pressed', 'true');
      const lbl = ab?.querySelector('.tb-audio-label');
      if (lbl) lbl.textContent = 'SFX ON';
    }

    renderAll();
    if (prefs.sealed === false) {
      state.sealed = false;
      document.body.classList.remove('state-sealed');
      document.body.classList.add('state-unsealed');
      document.getElementById('fdr-latch')?.setAttribute('aria-pressed', 'true');
      setText('fdr-status-banner', 'OPENED — PLAYING 2026');
      setText('lcd-tape', 'OPEN · EXPLORE BELOW');
      setText('latch-caption', 'CLOSE BOX');
      setText('btn-unseal-label', 'JUMP TO CHART ↓');
    }

    await ensureCanvasFonts();
    drawBoardingPass(state.pendingLiveArchive || state.archive);

    bindEvents();
    initRecoveryGame();
    updateScrollTelemetry();

    // Shareable ?user=<github> deep-link support!
    const qUser = new URLSearchParams(window.location.search).get('user');
    if (qUser && qUser.toLowerCase() !== data.flight.github_username.toLowerCase()) {
      const input = document.getElementById('gh-input');
      if (input) input.value = qUser;
      try {
        const live = await fetchGitHubFlight(qUser);
        state.pendingLiveArchive = live;
        state.archive = live;
        state.activeMonth = Math.max(0, live.monthly_telemetry.findIndex((m) => m.month === live.metrics.peak_month));
        renderAll();
        document.getElementById('bp-reset')?.removeAttribute('hidden');
      } catch { /* ignore invalid shared handle */ }
    }
  } catch (err) {
    console.error(err);
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<div style="padding:16px;background:#B42318;color:#fff;font-family:monospace">Failed to load data/archive.json.</div>'
    );
  }
}

init();
