// Interactive SVG Flight Profile — Smoothly Gliding Plane, Contrail, Drag-to-Scrub & Radial Dial
// Pure SVG + requestAnimationFrame (0 dependencies, 60fps, respects prefers-reduced-motion).

const SVG_NS = 'http://www.w3.org/2000/svg';

const FULL_MONTHS = {
  JAN: 'January', FEB: 'February', MAR: 'March', APR: 'April',
  MAY: 'May', JUN: 'June', JUL: 'July', AUG: 'August',
  SEP: 'September', OCT: 'October', NOV: 'November', DEC: 'December',
};

const W = 960;
const H = 370;
const PAD = { top: 48, right: 40, bottom: 52, left: 62 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== null) node.textContent = text;
  return node;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function seasonForMonth(m) {
  if (m.turbulence >= 70) return 'storm';
  if (m.events === 0) return 'night';
  if (m.index <= 1) return 'winter';
  if (m.index <= 4) return 'spring';
  if (m.index <= 7) return 'summer';
  if (m.index <= 10) return 'autumn';
  return 'night';
}

function moodForMonth(m) {
  if (m.events === 0) return 'Quiet Month (No Commits)';
  if (m.events >= 100) return 'Peak Sprint Month';
  if (m.late_night >= 40) return 'Heavy Late-Night Month';
  if (m.events >= 40) return 'Busy Building Month';
  return 'Light Steady Month';
}

// Module-level persistent animation & cache state so the plane glides instead of snapping!
const flightState = {
  key: null,
  months: [],
  pts: [],
  maxEv: 10,
  devMonths: new Set(),
  currentPos: 0,
  targetPos: 0,
  animRaf: null,
  animStart: 0,
  animFrom: 0,
  animDur: 420,
  dragging: false,
  lastMonthSent: -1,
  callbacks: null,
  nodes: null,
};

function archiveKey(archive) {
  const months = archive.monthly_telemetry || [];
  return `${archive.flight?.github_username || 'x'}:${archive.is_sample ? 1 : 0}:${months.map((m) => m.events).join(',')}`;
}

function interpolatePoint(pos) {
  const pts = flightState.pts;
  const months = flightState.months;
  if (!pts.length) return { x: PAD.left, y: PAD.top + INNER_H, angle: 0, turb: 0, idx: 0 };
  if (pts.length === 1) return { x: pts[0][0], y: pts[0][1], angle: 0, turb: months[0].turbulence || 0, idx: 0 };

  const clamped = Math.max(0, Math.min(pts.length - 1, pos));
  const i0 = Math.min(pts.length - 2, Math.floor(clamped));
  const i1 = i0 + 1;
  const t = clamped - i0;
  const [x0, y0] = pts[i0];
  const [x1, y1] = pts[i1];
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t;

  // Compute nose pitch smoothly (central difference near vertices so the plane levels at peaks & valleys!)
  let dx = x1 - x0;
  let dy = y1 - y0;
  if (t < 0.15 && i0 > 0) {
    dx = x1 - pts[i0 - 1][0];
    dy = y1 - pts[i0 - 1][1];
  } else if (t > 0.85 && i1 < pts.length - 1) {
    dx = pts[i1 + 1][0] - x0;
    dy = pts[i1 + 1][1];
  }
  const rawAngle = Math.atan2(dy, dx) * (180 / Math.PI);
  const angle = Math.max(-32, Math.min(32, rawAngle * 0.68));
  const turb = (months[i0].turbulence || 0) * (1 - t) + (months[i1].turbulence || 0) * t;
  const idx = Math.round(clamped);

  return { x, y, angle, turb, idx, i0, t };
}

function flownPolylinePoints(pos) {
  const pts = flightState.pts;
  if (!pts.length) return '';
  const clamped = Math.max(0, Math.min(pts.length - 1, pos));
  const i0 = Math.min(pts.length - 2, Math.floor(clamped));
  const { x, y } = interpolatePoint(clamped);
  const coords = [];
  for (let i = 0; i <= i0; i += 1) coords.push(`${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)}`);
  coords.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  return coords.join(' ');
}

function applyContrailAt(pos, isMoving = false, nowMs = 0) {
  const n = flightState.nodes;
  if (!n || !flightState.pts.length) return;

  const { x, y, angle, turb } = interpolatePoint(pos);
  // Subtle micro-turbulence bob while flying through high-turbulence sprint months
  const bob = (isMoving && turb >= 55 && !prefersReducedMotion())
    ? Math.sin(nowMs * 0.042) * 2.1
    : 0;

  const py = y + bob;
  const dStr = flownPolylinePoints(pos);
  n.flownLine.setAttribute('points', dStr);

  // Build short fading orange contrail behind the plane (last ~2.4 month segments)
  const trailStart = Math.max(0, pos - 2.4);
  const s0 = Math.ceil(trailStart);
  const curIdx = Math.floor(pos);
  const stPt = interpolatePoint(trailStart);
  const tailCoords = [`${stPt.x.toFixed(1)},${stPt.y.toFixed(1)}`];
  for (let i = s0; i <= curIdx; i += 1) {
    if (flightState.pts[i]) tailCoords.push(`${flightState.pts[i][0].toFixed(1)},${flightState.pts[i][1].toFixed(1)}`);
  }
  tailCoords.push(`${x.toFixed(1)},${py.toFixed(1)}`);
  const trailStr = tailCoords.join(' ');
  n.contrailGlow.setAttribute('points', trailStr);
  n.contrailCore.setAttribute('points', trailStr);

  // Vertical plumb line & ground shadow tracking the plane
  n.plumbLine.setAttribute('x1', x.toFixed(1));
  n.plumbLine.setAttribute('x2', x.toFixed(1));
  n.plumbLine.setAttribute('y1', py.toFixed(1));
  n.plumbLine.setAttribute('y2', String(H - PAD.bottom));

  // Shadow shrinks slightly at peak altitude for real depth feel
  const altRatio = 1 - Math.max(0, Math.min(1, (y - PAD.top) / INNER_H));
  n.shadow.setAttribute('cx', x.toFixed(1));
  n.shadow.setAttribute('cy', String(H - PAD.bottom - 1));
  n.shadow.setAttribute('rx', (13 - altRatio * 5).toFixed(1));
  n.shadow.setAttribute('opacity', (0.28 - altRatio * 0.14).toFixed(2));

  n.planeGroup.setAttribute('transform', `translate(${x.toFixed(1)}, ${py.toFixed(1)}) rotate(${angle.toFixed(1)})`);
  flightState.currentPos = pos;

  // Update active ring highlight gently while scrubbing/flying
  const nearest = Math.round(Math.max(0, Math.min(flightState.months.length - 1, pos)));
  n.guides.forEach((g, i) => {
    g.setAttribute('stroke', i === nearest ? '#C43108' : '#E3E8EC');
    g.setAttribute('stroke-width', i === nearest ? '1.4' : '1');
    g.setAttribute('stroke-dasharray', i === nearest ? '3 3' : '');
  });
  n.monthTexts.forEach((t, i) => {
    t.setAttribute('fill', i === nearest ? '#C43108' : '#465361');
    t.setAttribute('font-weight', i === nearest ? '700' : '400');
  });
  n.activeRings.forEach((ring, i) => {
    ring.setAttribute('opacity', i === nearest ? '1' : '0');
  });
}

function stopFlightAnim() {
  if (flightState.animRaf) {
    cancelAnimationFrame(flightState.animRaf);
    flightState.animRaf = null;
  }
}

function flyTo(targetIdx) {
  stopFlightAnim();
  const target = Math.max(0, Math.min(flightState.months.length - 1, targetIdx));
  flightState.targetPos = target;

  if (prefersReducedMotion() || Math.abs(target - flightState.currentPos) < 0.01) {
    applyContrailAt(target, false, 0);
    return;
  }

  flightState.animFrom = flightState.currentPos;
  const dist = Math.abs(target - flightState.animFrom);
  // Crisp mechanical glide: ~420ms for 1 month, capped at ~780ms across the whole year
  flightState.animDur = Math.min(780, Math.max(300, 260 + dist * 130));
  flightState.animStart = performance.now();

  const tick = (now) => {
    const elapsed = now - flightState.animStart;
    const u = Math.max(0, Math.min(1, elapsed / flightState.animDur));
    // Smooth easeInOutCubic for natural climb / flare / landing feel
    const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const pos = flightState.animFrom + (target - flightState.animFrom) * eased;
    applyContrailAt(pos, u < 0.98, now);
    if (u < 1) {
      flightState.animRaf = requestAnimationFrame(tick);
    } else {
      flightState.animRaf = null;
      applyContrailAt(target, false, now);
    }
  };
  flightState.animRaf = requestAnimationFrame(tick);
}

function updateDossierAndWindow(archive, activeIndex) {
  const months = archive.monthly_telemetry || [];
  const m = months[activeIndex] || months[0];
  if (!m) return;

  const win = document.getElementById('sky-window');
  if (win) {
    win.dataset.season = seasonForMonth(m);
    win.dataset.night = m.late_night >= 40 ? 'high' : 'normal';
    win.dataset.active = m.events > 0 ? 'yes' : 'no';
  }

  const setText = (id, val) => {
    const node = document.getElementById(id);
    if (node) node.textContent = val;
  };

  const fullName = FULL_MONTHS[m.month] || m.month;
  setText('win-month', `${fullName.toUpperCase()} 2026`);
  setText('win-wx', moodForMonth(m));
  setText('win-alt', `${m.events} events`);
  setText('win-night', `${m.late_night}%`);

  setText('md-code', `MONTH ${String(m.index + 1).padStart(2, '0')} / 12`);
  setText('md-title', `${fullName.toUpperCase()} 2026`);
  setText('md-wx', `${m.events} commits & posts · ${m.late_night}% late night`);
  setText('md-note', m.note);
  setText('md-events', String(m.events).padStart(2, '0'));
  setText('md-takeoffs', String(m.takeoffs).padStart(2, '0'));
  setText('md-landings', String(m.landings).padStart(2, '0'));
  setText('md-aborts', String(m.aborts).padStart(2, '0'));
  setText('dial-readout', String(m.events));
  const scrubber = document.getElementById('month-scrubber');
  if (scrubber && !flightState.dragging) scrubber.value = String(activeIndex);

  const needle = document.getElementById('dial-needle');
  if (needle) {
    const frac = Math.max(0, Math.min(1, m.events / Math.max(10, ...months.map((x) => x.events))));
    needle.style.transform = `rotate(${(-135 + frac * 270).toFixed(1)}deg)`;
  }

  setText('tb-month', `${fullName} · ${m.events} events`);

  const pillsEl = document.getElementById('month-pills');
  if (pillsEl) {
    pillsEl.querySelectorAll('.month-pill').forEach((btn, idx) => {
      const active = idx === activeIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.setAttribute('tabindex', active ? '0' : '-1');
    });
  }
  const dossier = document.getElementById('month-dossier');
  if (dossier) dossier.setAttribute('aria-labelledby', `month-tab-${activeIndex}`);
}

export function scrubFlightPath(position, archive) {
  stopFlightAnim();
  const pos = Math.max(0, Math.min(11, Number(position) || 0));
  applyContrailAt(pos, true, performance.now());
  updateDossierAndWindow(archive, Math.round(pos));
  const scrubber = document.getElementById('month-scrubber');
  if (scrubber) scrubber.value = String(pos);
}

function pointerPosToMonthFloat(svg, clientX) {
  const rect = svg.getBoundingClientRect();
  if (!rect.width) return 0;
  const svgX = ((clientX - rect.left) / rect.width) * W;
  const frac = (svgX - PAD.left) / INNER_W;
  return Math.max(0, Math.min(flightState.months.length - 1, frac * (flightState.months.length - 1)));
}

function buildStaticChart(svg, tooltip, pillsEl, archive, initialIndex) {
  const months = archive.monthly_telemetry || [];
  const devMonths = new Set((archive.dev_posts || []).map((p) => p.month_index));
  const maxEv = Math.max(10, ...months.map((m) => m.events)) * 1.14;
  const xFor = (i) => PAD.left + (months.length === 1 ? INNER_W / 2 : (i / (months.length - 1)) * INNER_W);
  const yFor = (ev) => PAD.top + INNER_H - Math.max(0, Math.min(1, ev / maxEv)) * INNER_H;
  const pts = months.map((m, i) => [xFor(i), yFor(m.events)]);

  flightState.months = months;
  flightState.pts = pts;
  flightState.maxEv = maxEv;
  flightState.devMonths = devMonths;

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = '';

  const defs = el('defs');
  const grad = el('linearGradient', { id: 'altFill', x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.appendChild(el('stop', { offset: '0%', 'stop-color': '#0D131A', 'stop-opacity': '0.13' }));
  grad.appendChild(el('stop', { offset: '100%', 'stop-color': '#0D131A', 'stop-opacity': '0.01' }));
  defs.appendChild(grad);

  const trailGrad = el('linearGradient', { id: 'contrailGrad', x1: '0', y1: '0', x2: '1', y2: '0' });
  trailGrad.appendChild(el('stop', { offset: '0%', 'stop-color': '#E63B0A', 'stop-opacity': '0.0' }));
  trailGrad.appendChild(el('stop', { offset: '55%', 'stop-color': '#E63B0A', 'stop-opacity': '0.45' }));
  trailGrad.appendChild(el('stop', { offset: '100%', 'stop-color': '#FF6B3D', 'stop-opacity': '0.95' }));
  defs.appendChild(trailGrad);
  svg.appendChild(defs);

  // Clean horizontal gridlines
  const step = maxEv > 120 ? 40 : (maxEv > 60 ? 20 : 10);
  for (let v = 0; v <= Math.ceil(maxEv / step) * step; v += step) {
    if (v > maxEv) break;
    const y = yFor(v);
    svg.appendChild(el('line', {
      x1: PAD.left, y1: y, x2: W - PAD.right, y2: y,
      stroke: v === 0 ? '#6B7987' : '#D5DCE2',
      'stroke-width': v === 0 ? '1.2' : '1',
      'stroke-dasharray': v === 0 ? '' : '3 4',
    }));
    svg.appendChild(el('text', {
      x: PAD.left - 10, y: y + 4, 'text-anchor': 'end', fill: '#465361',
      'font-family': 'IBM Plex Mono, monospace', 'font-size': '11',
    }, String(v)));
  }

  // Vertical month guides & labels
  const guides = [];
  const monthTexts = [];
  months.forEach((m, i) => {
    const x = xFor(i);
    const guide = el('line', {
      x1: x, y1: PAD.top, x2: x, y2: H - PAD.bottom,
      stroke: '#E3E8EC', 'stroke-width': '1',
    });
    svg.appendChild(guide);
    guides.push(guide);

    const txt = el('text', {
      x, y: H - PAD.bottom + 20, 'text-anchor': 'middle',
      fill: '#465361', 'font-family': 'IBM Plex Mono, monospace', 'font-size': '11.5',
    }, m.month);
    svg.appendChild(txt);
    monthTexts.push(txt);

    if (devMonths.has(i)) {
      svg.appendChild(el('rect', {
        x: x - 3.5, y: H - PAD.bottom + 27, width: 7, height: 7, fill: '#C43108',
      }));
    }
  });

  // Subtle turbulence bars along baseline
  months.forEach((m, i) => {
    const x = xFor(i);
    const barH = Math.round((m.turbulence / 100) * 52);
    svg.appendChild(el('rect', {
      x: x - 6, y: H - PAD.bottom - barH, width: 12, height: barH,
      fill: m.turbulence >= 60 ? 'rgba(230, 59, 10, 0.20)' : 'rgba(13, 19, 26, 0.06)',
    }));
  });

  // Soft filled area under full year
  if (pts.length > 1) {
    const dArea = [
      `M ${pts[0][0]} ${H - PAD.bottom}`,
      ...pts.map(([x, y]) => `L ${x} ${y}`),
      `L ${pts[pts.length - 1][0]} ${H - PAD.bottom}`,
      'Z',
    ].join(' ');
    svg.appendChild(el('path', { d: dArea, fill: 'url(#altFill)' }));
  }

  // Faint unflown full route (so whole year silhouette stays readable ahead of the plane!)
  for (let i = 0; i < months.length - 1; i += 1) {
    const isQuiet = months[i].events === 0 || months[i + 1].events === 0;
    svg.appendChild(el('line', {
      x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1],
      stroke: isQuiet ? '#64748B' : '#94A3B8',
      'stroke-width': isQuiet ? '1.6' : '2',
      'stroke-dasharray': isQuiet ? '5 4' : '2 3',
      opacity: '0.72',
    }));
  }

  // Ground shadow + vertical plumb line tracking plane live
  const shadow = el('ellipse', {
    cx: pts[0][0], cy: H - PAD.bottom - 1, rx: 10, ry: 2.6,
    fill: '#0D131A', opacity: '0.2', 'pointer-events': 'none',
  });
  const plumbLine = el('line', {
    x1: pts[0][0], x2: pts[0][0], y1: pts[0][1], y2: H - PAD.bottom,
    stroke: '#E63B0A', 'stroke-width': '1', 'stroke-dasharray': '2 3', opacity: '0.55',
    'pointer-events': 'none',
  });
  svg.append(shadow, plumbLine);

  // Flown route (crisp ink line from JAN up to the aircraft nose) + glowing contrail behind plane
  const flownLine = el('polyline', {
    fill: 'none', stroke: '#0D131A', 'stroke-width': '2.6',
    'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none',
  });
  const contrailGlow = el('polyline', {
    fill: 'none', stroke: '#FF6B3D', 'stroke-width': '7', opacity: '0.22',
    'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none',
  });
  const contrailCore = el('polyline', {
    fill: 'none', stroke: 'url(#contrailGrad)', 'stroke-width': '3.2',
    'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none',
  });
  svg.append(flownLine, contrailGlow, contrailCore);

  // Waypoint markers
  const activeRings = [];
  months.forEach((m, i) => {
    const [cx, cy] = pts[i];
    const g = el('g', {
      transform: `translate(${cx}, ${cy})`,
      style: 'cursor:pointer',
      tabindex: '0',
      role: 'button',
      'aria-label': `${FULL_MONTHS[m.month] || m.month} 2026: ${m.events} commits and posts, ${m.landings} shipped, ${m.aborts} quick tries${devMonths.has(i) ? ', wrote a DEV post' : ''}`,
    });

    g.appendChild(el('circle', { r: 22, fill: 'transparent' }));
    const ring = el('circle', { r: 15, fill: 'none', stroke: '#C43108', 'stroke-width': '1.6', opacity: '0' });
    g.appendChild(ring);
    activeRings.push(ring);

    if (m.turbulence >= 60) {
      g.appendChild(el('rect', {
        x: -6, y: -6, width: 12, height: 12,
        fill: '#E63B0A', stroke: '#FFFFFF', 'stroke-width': '1.5', transform: 'rotate(45)',
      }));
      if (m.landings > 0) g.appendChild(el('circle', { r: 2.8, fill: '#0B6A88' }));
    } else if (m.landings > 0) {
      g.appendChild(el('circle', { r: 6, fill: '#0B6A88', stroke: '#FFFFFF', 'stroke-width': '2' }));
    } else if (m.aborts > 0 && m.events > 0) {
      g.appendChild(el('circle', { r: 5.2, fill: '#FFFFFF', stroke: '#B42318', 'stroke-width': '2.2' }));
    } else {
      g.appendChild(el('circle', { r: 4.5, fill: m.events === 0 ? '#475467' : '#0D131A', stroke: '#FFFFFF', 'stroke-width': '1.5' }));
    }

    const showTip = () => {
      if (!tooltip || flightState.dragging) return;
      tooltip.hidden = false;
      tooltip.innerHTML = '';
      const l1 = document.createElement('div');
      l1.style.fontWeight = '600';
      l1.style.color = '#FFFFFF';
      l1.textContent = `${FULL_MONTHS[m.month] || m.month} 2026`;
      const l2 = document.createElement('div');
      l2.style.color = '#C2CDD8';
      l2.textContent = `${m.events} commits/posts · ${m.late_night}% late night${devMonths.has(i) ? ' · DEV post' : ''}`;
      tooltip.append(l1, l2);

      const pctX = (cx / W) * 100;
      const pctY = (cy / H) * 100;
      const tx = i <= 1 ? '0%' : (i >= months.length - 2 ? '-100%' : '-50%');
      const ty = pctY < 28 ? '28%' : '-128%';
      tooltip.style.left = `${pctX}%`;
      tooltip.style.top = `${pctY}%`;
      tooltip.style.transform = `translate(${tx}, ${ty})`;
    };

    const hideTip = () => { if (tooltip) tooltip.hidden = true; };

    g.addEventListener('mouseenter', showTip);
    g.addEventListener('mouseleave', hideTip);
    g.addEventListener('focus', showTip);
    g.addEventListener('blur', hideTip);
    g.addEventListener('click', (e) => {
      e.stopPropagation();
      flightState.callbacks?.onSelectMonth(i);
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        flightState.callbacks?.onSelectMonth(i);
      }
    });
    svg.appendChild(g);
  });

  // Crisp side-profile orange & ink flight-recorder jet sprite (drawn on top!)
  const planeGroup = el('g', { id: 'fp-plane', class: 'fp-plane', 'pointer-events': 'none' });
  // Subtle circular radar halo behind plane
  planeGroup.appendChild(el('circle', { r: 16, fill: '#E63B0A', opacity: '0.14' }));
  // Tail fin (International Orange)
  planeGroup.appendChild(el('path', {
    d: 'M -13 -1 L -18 -9 L -11 -9 L -7 -1 Z',
    fill: '#E63B0A', stroke: '#0D131A', 'stroke-width': '1.2', 'stroke-linejoin': 'round',
  }));
  // Lower wing
  planeGroup.appendChild(el('path', {
    d: 'M -3 1 L -9 9 L -4 9 L 4 1 Z',
    fill: '#465361', stroke: '#0D131A', 'stroke-width': '1', 'stroke-linejoin': 'round',
  }));
  // Fuselage (bright crisp white with dark outline so it pops over BOTH light chart and orange lines!)
  planeGroup.appendChild(el('path', {
    d: 'M -16 0 L -13 -3 L 9 -3 C 14 -3 18 -1 19 0.5 C 18 2 14 3 9 3 L -13 3 Z',
    fill: '#FFFFFF', stroke: '#0D131A', 'stroke-width': '1.6', 'stroke-linejoin': 'round',
  }));
  // Orange nose stripe & cockpit windshield
  planeGroup.appendChild(el('path', { d: 'M 9 -2.5 L 15.5 -1.3 L 14 0.5 L 9 0.5 Z', fill: '#0D131A' }));
  planeGroup.appendChild(el('rect', { x: -11, y: -0.6, width: 17, height: 1.4, fill: '#E63B0A' }));
  svg.appendChild(planeGroup);

  svg.appendChild(el('text', {
    x: PAD.left, y: H - 6, fill: '#465361',
    'font-family': 'IBM Plex Mono, monospace', 'font-size': '10.5', 'letter-spacing': '0.04em',
  }, 'Y-AXIS: REAL COMMITS + DEV POSTS  ·  DRAG ACROSS CHART TO FLY  ·  ORANGE SQUARE = DEV POST'));

  // Build month selector pills once per archive
  pillsEl.innerHTML = '';
  months.forEach((mm, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.id = `month-tab-${idx}`;
    btn.className = `month-pill${idx === initialIndex ? ' is-active' : ''}`;
    btn.setAttribute('aria-selected', idx === initialIndex ? 'true' : 'false');
    btn.setAttribute('aria-controls', 'month-dossier');
    btn.setAttribute('tabindex', idx === initialIndex ? '0' : '-1');
    btn.textContent = mm.month;
    btn.addEventListener('click', () => flightState.callbacks?.onSelectMonth(idx));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + months.length) % months.length;
        flightState.callbacks?.onSelectMonth(nextIdx);
        pillsEl.querySelectorAll('.month-pill')[nextIdx]?.focus();
      }
    });
    pillsEl.appendChild(btn);
  });

  // Bind direct mouse drag-to-scrub once on the SVG element
  if (!svg.dataset.scrubBound) {
    svg.dataset.scrubBound = '1';

    const onMove = (e) => {
      if (!flightState.dragging) return;
      const posFloat = pointerPosToMonthFloat(svg, e.clientX);
      applyContrailAt(posFloat, true, performance.now());
      const nearest = Math.round(posFloat);
      if (nearest !== flightState.lastMonthSent && flightState.archive) {
        flightState.lastMonthSent = nearest;
        updateDossierAndWindow(flightState.archive, nearest);
      }
    };

    const onEnd = () => {
      if (!flightState.dragging) return;
      flightState.dragging = false;
      svg.classList.remove('is-scrubbing');
      const snapped = Math.round(flightState.currentPos);
      flightState.callbacks?.onSelectMonth(snapped);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };

    svg.addEventListener('pointerdown', (e) => {
      // Only mouse-drag directly on SVG so mobile touch scrolling inside .svg-wrap stays silky!
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      stopFlightAnim();
      flightState.callbacks?.onScrubStart?.();
      flightState.dragging = true;
      if (tooltip) tooltip.hidden = true;
      svg.classList.add('is-scrubbing');
      const posFloat = pointerPosToMonthFloat(svg, e.clientX);
      applyContrailAt(posFloat, true, performance.now());
      const nearest = Math.round(posFloat);
      flightState.lastMonthSent = nearest;
      if (flightState.archive) updateDossierAndWindow(flightState.archive, nearest);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);
    });
  }

  flightState.nodes = { guides, monthTexts, activeRings, flownLine, contrailGlow, contrailCore, plumbLine, shadow, planeGroup };
  flightState.currentPos = 0;
  applyContrailAt(initialIndex, false, 0);
}

export function renderFlightPath(archive, activeIndex, callbacks) {
  const svg = document.getElementById('altimeter-svg');
  const tooltip = document.getElementById('chart-tooltip');
  const pillsEl = document.getElementById('month-pills');
  if (!svg || !pillsEl) return;

  const months = archive.monthly_telemetry || [];
  if (!months.length) return;

  flightState.archive = archive;
  flightState.callbacks = callbacks;

  const nextKey = archiveKey(archive);
  if (nextKey !== flightState.key || !flightState.nodes) {
    flightState.key = nextKey;
    buildStaticChart(svg, tooltip, pillsEl, archive, activeIndex);
    updateDossierAndWindow(archive, activeIndex);
    flightState.lastMonthSent = activeIndex;
    return;
  }

  // Smoothly fly the existing plane to the newly selected month!
  flightState.lastMonthSent = activeIndex;
  updateDossierAndWindow(archive, activeIndex);
  flyTo(activeIndex);
}
