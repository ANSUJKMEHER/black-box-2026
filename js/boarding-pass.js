// Live GitHub 2026 Analyzer + Offline High-Res Canvas 2D Boarding Pass Exporter
// Fixes: WCAG AA header contrast (#C43108 + #FFFFFF), IBM Plex Mono 700 font load,
//        maxWidth clipping protection, dynamic canvas aria-label, mobile summary strip,
//        honest UTC labeling on live scans, no fake percentile multiplier lies!

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const SKIES = [
  'WINTER OVERCAST', 'HIGH CIRRUS', 'LOW STRATUS', 'QUIET FOG',
  'CROSSWIND CLEAR', 'SUMMER HAZE', 'CUMULUS SCATTER', 'STORM CELL',
  'CLEAR AUTUMN', 'JET STREAM', 'SLATE TWILIGHT', 'COLD CLEAR',
];

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export async function fetchGitHubFlight(rawUsername) {
  const username = rawUsername.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username)) {
    throw new Error('Enter a valid GitHub username (letters, numbers, hyphens).');
  }

  const headers = { Accept: 'application/vnd.github+json' };
  const [userRes, reposRes, eventsRes] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed`, { headers }),
    fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`, { headers }),
  ]);

  if (userRes.status === 404) throw new Error(`GitHub user @${username} was not found.`);
  if (userRes.status === 403) throw new Error('GitHub public API rate limit hit (60 req/hr). Try again later.');
  if (!userRes.ok) throw new Error(`GitHub API error (${userRes.status}).`);

  const user = await userRes.json();
  const repos = reposRes.ok ? await reposRes.json() : [];
  const events = eventsRes.ok ? await eventsRes.json() : [];
  return buildFlightArchiveFromGitHub(user, Array.isArray(repos) ? repos : [], Array.isArray(events) ? events : []);
}

function buildFlightArchiveFromGitHub(user, repos, events) {
  const year = 2026;
  const ownRepos = repos.filter((r) => !r.fork);
  const repos2026 = ownRepos.filter((r) => (r.created_at || '').startsWith(`${year}-`) || (r.pushed_at || '').startsWith(`${year}-`));
  const created2026 = ownRepos.filter((r) => (r.created_at || '').startsWith(`${year}-`));

  let safeLandings = 0;
  let aborted = 0;
  let inFlight = 0;
  const monthBuckets = Array.from({ length: 12 }, (_, i) => ({
    month: MONTH_NAMES[i], index: i, events: 0, altitude: 6000, turbulence: 10, late_night: 0,
    takeoffs: 0, landings: 0, aborts: 0, sky: SKIES[i], visibility_km: 12, note: '',
  }));

  const repoLifespans = [];
  const langCounts = {};
  const activeDates = new Set();

  repos2026.forEach((r) => {
    const cDate = new Date(r.created_at);
    const pDate = new Date(r.pushed_at || r.updated_at || r.created_at);
    const lifeDays = Math.max(0, Math.round((pDate - cDate) / 86400000));
    repoLifespans.push(lifeDays);
    if (r.language) langCounts[r.language] = (langCounts[r.language] || 0) + 1;

    const cMonth = cDate.getUTCFullYear() === year ? cDate.getUTCMonth() : pDate.getUTCMonth();
    const pMonth = pDate.getUTCFullYear() === year ? pDate.getUTCMonth() : 11;
    if (cDate.getUTCFullYear() === year) {
      monthBuckets[cMonth].takeoffs += 1;
      activeDates.add(r.created_at.slice(0, 10));
    }
    if ((r.pushed_at || '').startsWith(`${year}-`)) activeDates.add(r.pushed_at.slice(0, 10));
    monthBuckets[pMonth].events += 1;

    const isLanded = Boolean(r.homepage || (r.stargazers_count >= 1 && lifeDays >= 7) || r.has_pages || lifeDays >= 30);
    const isAborted = cDate.getUTCFullYear() === year && lifeDays <= 1 && r.stargazers_count === 0 && !r.homepage;

    if (isLanded) { safeLandings += 1; monthBuckets[pMonth].landings += 1; }
    else if (isAborted) { aborted += 1; monthBuckets[cMonth].aborts += 1; }
    else { inFlight += 1; }
  });

  let lateNightCount = 0;
  events.forEach((ev) => {
    if (!ev.created_at) return;
    const d = new Date(ev.created_at);
    const hr = d.getUTCHours();
    if (hr >= 22 || hr < 4) lateNightCount += 1;
    if (d.getUTCFullYear() === year) {
      monthBuckets[d.getUTCMonth()].events += 1;
      activeDates.add(ev.created_at.slice(0, 10));
    }
  });

  const lateNightPct = events.length > 0 ? Math.round((lateNightCount / events.length) * 100) : 0;
  const maxEvents = Math.max(1, ...monthBuckets.map((m) => m.events));
  monthBuckets.forEach((m) => {
    m.altitude = m.events === 0 ? 6000 : Math.round(8000 + (m.events / maxEvents) * 29000);
    m.turbulence = m.events === 0 ? 8 : Math.min(96, Math.round(14 + (m.events / maxEvents) * 60 + lateNightPct * 0.2));
    m.late_night = m.events === 0 ? 0 : lateNightPct;
    m.visibility_km = Math.max(4, Math.round(22 - m.turbulence * 0.16));
    m.note = m.events === 0
      ? `No public repos/events observed in ${m.month} 2026.`
      : `${m.takeoffs} takeoff(s), ${m.landings} landed, ${m.aborts} same-day hop(s) observed in ${m.month}.`;
  });

  const sortedDates = [...activeDates].sort();
  const gaps = [];
  for (let i = 1; i < sortedDates.length; i++) {
    const diff = Math.round((new Date(sortedDates[i]) - new Date(sortedDates[i - 1])) / 86400000) - 1;
    if (diff >= 7) gaps.push({ start: sortedDates[i - 1], end: sortedDates[i], days: diff });
  }
  gaps.sort((a, b) => b.days - a.days);

  const topLang = Object.entries(langCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'MULTI';
  const sortedLife = [...repoLifespans].sort((a, b) => a - b);
  const medianLife = sortedLife.length ? sortedLife[Math.floor(sortedLife.length / 2)] : 0;
  const totalEvents = monthBuckets.reduce((s, m) => s + m.events, 0);
  const peak = [...monthBuckets].sort((a, b) => b.events - a.events)[0] || monthBuckets[0];

  const incidents = [];
  repos2026
    .filter((r) => Boolean(r.homepage || r.stargazers_count >= 1 || r.has_pages))
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
    .slice(0, 4)
    .forEach((r, i) => {
      const dt = (r.pushed_at || r.created_at).slice(0, 10);
      const mi = Math.min(11, Math.max(0, Number(dt.slice(5, 7)) - 1));
      incidents.push({
        id: `GH-${String(incidents.length + 1).padStart(3, '0')}`,
        date: dt,
        utc: `${(r.pushed_at || r.created_at).slice(11, 16) || '00:00'} UTC`,
        month_index: mi,
        type: 'LANDING',
        callsign: r.name.toUpperCase().slice(0, 12),
        squawk: String(4100 + i),
        flight_level: `FL${String(Math.round(monthBuckets[mi].altitude / 100)).padStart(3, '0')}`,
        route: `${r.language ? r.language.toUpperCase().slice(0, 4) : 'CODE'} → PUB`,
        title: `${r.name} — Public Touchdown`,
        telemetry: `★ ${r.stargazers_count} stars · ${r.forks_count} forks · ${r.language || 'Mixed'}`,
        transcript: [
          { t: r.created_at.slice(11, 19), src: 'PILOT', msg: `Created ${r.full_name}.` },
          { t: (r.pushed_at || r.created_at).slice(11, 19), src: 'GND', msg: r.description || 'Active public repo.' },
        ],
        reflection: r.description || 'Live public repository fetched directly from GitHub REST API.',
        lesson: r.homepage ? `Live link: ${r.homepage}` : 'Verified public GitHub activity.',
        repo_hint: r.full_name,
      });
    });

  if (!incidents.length) {
    incidents.push({
      id: 'GH-001', date: '2026-12-31', utc: '00:00 UTC', month_index: 11, type: 'SILENCE',
      callsign: user.login.toUpperCase().slice(0, 12), squawk: '1200', flight_level: 'FL060',
      route: 'PRIV → PUB', title: 'Public Radar Quiet',
      telemetry: `${user.public_repos} total public repos · ${events.length} recent events`,
      transcript: [{ t: '2026', src: 'RADAR', msg: `Private commits are hidden from unauthenticated API scans.` }],
      reflection: 'Run scripts/fetch_real_v2.py locally with a token to include private repositories.',
      lesson: 'Quiet public radar does not mean a quiet year.',
      repo_hint: user.login,
    });
  }

  const sealHex = hashStr(`${user.login}:2026`).toString(16).padStart(8, '0').toUpperCase();
  const status = safeLandings >= 5 ? 'CLEAR CRUISE' : safeLandings >= 1 ? 'LANDED SAFE' : 'VFR / PRIVATE';
  const squawk = lateNightPct >= 45 ? '7700' : aborted > safeLandings ? '7600' : '4210';

  return {
    schema_version: '2.0.0',
    is_sample: false,
    flight: {
      callsign: `${user.login.toUpperCase().slice(0, 6)}-26`,
      pilot_name: (user.name || user.login).toUpperCase().slice(0, 26),
      github_username: user.login,
      dev_username: '',
      origin: 'JAN26',
      destination: 'DEC26',
      aircraft: `${topLang.toUpperCase()} / GH`,
      squawk,
      status,
      recorded_at: new Date().toISOString(),
      seal_hash: `GH:${sealHex}`,
      summary_line: `Live GitHub REST scan for @${user.login}: ${repos2026.length} non-fork repos active in 2026, ${safeLandings} landed, ${aborted} same-day hops, ${lateNightPct}% UTC late-night sample (${events.length} recent public events).`,
    },
    snowflake_meta: { mode: 'reference_preview', database: 'BLACKBOX_2026', schema: 'TELEMETRY', retention_days: 90, verified_query_ids: {} },
    metrics: {
      total_events: totalEvents,
      active_days: activeDates.size,
      takeoffs: created2026.length,
      safe_landings: safeLandings,
      aborted_flights: aborted,
      in_flight: inFlight,
      late_night_pct: lateNightPct,
      longest_silence_days: gaps[0]?.days || 0,
      longest_streak_days: 1,
      median_repo_lifespan_days: medianLife,
      peak_month: peak.month,
    },
    monthly_telemetry: monthBuckets,
    incidents,
    dev_posts: [],
    silence_gaps: gaps,
    time_travel_demo: {
      statement_label: `GH-${sealHex}`,
      table: 'BLACKBOX_2026.TELEMETRY.REPO_LIFECYCLE',
      before_ts: '—',
      after_ts: '—',
      rescued_row: {
        REPO_ID: repos2026[0]?.full_name || `${user.login}/archive`,
        STATUS: 'PUBLIC',
        LIFESPAN_DAYS: medianLife,
        COMMITS: totalEvents,
        LAST_NOTE: 'Live browser preview — run scripts/fetch_real_v2.py to export into Snowflake.',
      },
    },
    fleet_comparison: [
      { metric: 'Repos active in 2026', pilot_value: repos2026.length, fleet_median: null, unit: '', percentile: Math.min(100, Math.max(8, Math.round((repos2026.length / 50) * 100))), percentile_label: false, interpretation: 'Non-fork public repos created or pushed in 2026.' },
      { metric: 'Safe landings', pilot_value: safeLandings, fleet_median: null, unit: '', percentile: Math.min(100, Math.max(8, Math.round((safeLandings / Math.max(1, repos2026.length)) * 100))), percentile_label: false, interpretation: 'Live link, stars >= 1 & >=7d, Pages, or >=30d lifespan.' },
      { metric: 'Same-day hops (<=1d)', pilot_value: aborted, fleet_median: null, unit: '', percentile: Math.min(100, Math.max(8, Math.round((aborted / Math.max(1, created2026.length)) * 100))), percentile_label: false, interpretation: 'Created & last pushed within 24 hrs.' },
      { metric: 'Late-night UTC sample', pilot_value: lateNightPct, fleet_median: null, unit: '%', percentile: Math.max(4, lateNightPct), percentile_label: false, interpretation: `22:00–04:00 UTC across ${events.length} recent public events.` },
    ],
  };
}

export async function ensureCanvasFonts() {
  if (!document.fonts || !document.fonts.load) return;
  await Promise.allSettled([
    document.fonts.load('800 44px "Barlow Condensed"'),
    document.fonts.load('700 30px "IBM Plex Mono"'),
    document.fonts.load('600 18px "IBM Plex Mono"'),
  ]);
}

export function drawBoardingPass(archive) {
  const canvas = document.getElementById('boarding-pass-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 1600;
  const H = 620;
  const f = archive.flight;
  const m = archive.metrics;

  canvas.setAttribute('aria-label', `2026 boarding pass for ${f.pilot_name}, callsign ${f.callsign}, ${m.takeoffs} takeoffs, ${m.safe_landings} safe landings, ${m.aborted_flights} short hops`);

  // Populate accessible mobile HTML summary strip too
  const ms = document.getElementById('bp-mobile-summary');
  if (ms) {
    ms.innerHTML = '';
    [
      ['CALLSIGN', f.callsign],
      ['EVENTS', String(m.total_events)],
      ['LANDED', String(m.safe_landings).padStart(2, '0')],
      ['HOPS', String(m.aborted_flights).padStart(2, '0')],
      ['NIGHT', `${m.late_night_pct}%`],
      ['SILENCE', `${m.longest_silence_days}D`],
    ].forEach(([k, v]) => {
      const box = document.createElement('div');
      const sp = document.createElement('span'); sp.textContent = k;
      const st = document.createElement('strong'); st.textContent = v;
      box.append(sp, st);
      ms.appendChild(box);
    });
  }

  ctx.clearRect(0, 0, W, H);
  const splitX = 1130;
  const notchR = 26;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(splitX - notchR, 0);
  ctx.arc(splitX, 0, notchR, Math.PI, 0, true);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(splitX + notchR, H);
  ctx.arc(splitX, H, notchR, 0, Math.PI, true);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = '#F2F5F7';
  ctx.fillRect(splitX, 0, W - splitX, H);

  // High-contrast AA header band (#C43108 + #FFFFFF = 5.56:1!)
  ctx.fillStyle = '#C43108';
  ctx.fillRect(0, 0, splitX, 92);
  ctx.fillStyle = '#0D131A';
  ctx.fillRect(splitX, 0, W - splitX, 92);

  ctx.strokeStyle = '#0D131A';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText('BLACK BOX 2026  /  BOARDING PASS', 42, 60, 740);

  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'right';
  ctx.fillText('FED-STD-595 #12197', splitX - 36, 56, 260);

  ctx.textAlign = 'left';
  ctx.font = '700 28px "Barlow Condensed", sans-serif';
  ctx.fillText('PILOT STUB', splitX + 36, 57, 380);

  ctx.fillStyle = '#465361';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('SECTOR / ORIGIN', 44, 146);
  ctx.fillText('SECTOR / DESTINATION', 420, 146);
  ctx.fillText('FLIGHT STATUS', 780, 146);

  ctx.fillStyle = '#0D131A';
  ctx.font = '800 112px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.fillText((f.origin || 'JAN').slice(0, 3), 44, 244, 160);
  ctx.fillText((f.destination || 'DEC').slice(0, 3), 420, 244, 160);

  ctx.strokeStyle = '#E63B0A';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(222, 206);
  ctx.lineTo(376, 206);
  ctx.stroke();
  ctx.fillStyle = '#E63B0A';
  ctx.beginPath();
  ctx.moveTo(392, 206);
  ctx.lineTo(366, 192);
  ctx.lineTo(366, 220);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#465361';
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillText('2026-01-01', 44, 276);
  ctx.fillText('2026-12-31', 420, 276);

  const stampColor = /SAFE|CRUISE|LANDED/.test(f.status) ? '#0B6A88' : '#C43108';
  ctx.strokeStyle = stampColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(780, 168, 300, 82);
  ctx.fillStyle = stampColor;
  ctx.font = '800 32px "Barlow Condensed", sans-serif';
  ctx.fillText(f.status.slice(0, 20), 800, 220, 260);

  ctx.strokeStyle = '#C5CDD5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 312);
  ctx.lineTo(splitX - 40, 312);
  ctx.stroke();

  const drawField = (label, val, x, y, color = '#0D131A', size = 32, maxW = 360) => {
    ctx.fillStyle = '#465361';
    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillText(label, x, y, maxW);
    ctx.fillStyle = color;
    ctx.font = `700 ${size}px "IBM Plex Mono", monospace`;
    ctx.fillText(String(val), x, y + 36, maxW);
  };

  drawField('PASSENGER / PILOT', f.pilot_name, 44, 352, '#0D131A', 26, 390);
  drawField('CALLSIGN', f.callsign, 460, 352, '#C43108', 28, 290);
  drawField('SQUAWK', f.squawk, 780, 352, '#0D131A', 28, 150);
  drawField('PEAK', m.peak_month, 955, 352, '#0B6A88', 28, 130);

  drawField('TAKEOFFS', String(m.takeoffs).padStart(2, '0'), 44, 446, '#0D131A', 32, 170);
  drawField('SAFE LANDINGS', String(m.safe_landings).padStart(2, '0'), 245, 446, '#0B6A88', 32, 200);
  drawField('SHORT HOPS', String(m.aborted_flights).padStart(2, '0'), 480, 446, '#B42318', 32, 180);
  drawField('NIGHT %', `${m.late_night_pct}%`, 690, 446, '#C43108', 32, 180);
  drawField('SILENCE GAP', `${m.longest_silence_days}D`, 900, 446, '#0D131A', 32, 180);

  const bcbp = `M1${(f.github_username || 'PILOT').toUpperCase().slice(0, 12).padEnd(12, '/')}/2026  ${f.callsign.padEnd(9, ' ')} JANDEC 26 ${f.squawk} L${m.safe_landings} A${m.aborted_flights} N${m.late_night_pct}`;
  ctx.fillStyle = '#0D131A';
  ctx.fillRect(0, 540, splitX, 80);
  ctx.fillStyle = '#E2EAF1';
  ctx.font = '500 19px "IBM Plex Mono", monospace';
  ctx.fillText(bcbp, 44, 588, splitX - 88);

  ctx.strokeStyle = '#6B7987';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(splitX, notchR + 4);
  ctx.lineTo(splitX, H - notchR - 4);
  ctx.stroke();
  ctx.setLineDash([]);

  drawField('CALLSIGN', f.callsign, splitX + 38, 148, '#C43108', 28, 390);
  drawField('AIRCRAFT', f.aircraft, splitX + 38, 232, '#0D131A', 22, 390);
  drawField('LOGGED EVENTS', m.total_events, splitX + 38, 308, '#0D131A', 32, 390);

  // Deterministic visual hash stripe (honestly labeled — MRZ line holds the text record!)
  const seed = hashStr(bcbp);
  const bx = splitX + 38;
  const by = 382;
  const bw = 390;
  const bh = 132;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#0D131A';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);

  let state = seed || 1337;
  const cols = 38;
  const rows = 8;
  const cw = (bw - 20) / cols;
  const rh = (bh - 20) / rows;
  ctx.fillStyle = '#0D131A';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      if (c === 0 || c === 2 || c === cols - 1 || (state & 1)) {
        ctx.fillRect(bx + 10 + c * cw, by + 10 + r * rh, cw * 0.9, rh * 0.92);
      }
    }
  }

  ctx.fillStyle = '#465361';
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.fillText(f.seal_hash, splitX + 38, 558, 390);
  ctx.fillText('KEEP STUB FOR 2027 DEBRIEF', splitX + 38, 584, 390);
  ctx.restore();
}

export async function downloadBoardingPass(archive) {
  await ensureCanvasFonts();
  drawBoardingPass(archive);
  const canvas = document.getElementById('boarding-pass-canvas');
  if (!canvas) return;
  const handle = archive.flight.github_username || 'blackbox-2026';
  const link = document.createElement('a');
  link.download = `black-box-2026-${handle}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
