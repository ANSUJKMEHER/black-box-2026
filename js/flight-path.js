// Interactive SVG Altimeter / Flight Profile + Port Sky Window + Radial Kollsman Dial
// Fixes: TX beacon markers for DEV.to posts, honest silence-only dashing,
//        edge-clamped tooltips, full WAI-ARIA roving tablist, scrollable mobile width!

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (text !== null) node.textContent = text;
  return node;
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

const FULL_MONTHS = {
  JAN: 'January', FEB: 'February', MAR: 'March', APR: 'April',
  MAY: 'May', JUN: 'June', JUL: 'July', AUG: 'August',
  SEP: 'September', OCT: 'October', NOV: 'November', DEC: 'December',
};

function moodForMonth(m) {
  if (m.events === 0) return 'Quiet Month (No Commits)';
  if (m.events >= 100) return 'Peak Sprint Month';
  if (m.late_night >= 40) return 'Heavy Late-Night Month';
  if (m.events >= 40) return 'Busy Building Month';
  return 'Light Steady Month';
}

export function renderFlightPath(archive, activeIndex, callbacks) {
  const svg = document.getElementById('altimeter-svg');
  const tooltip = document.getElementById('chart-tooltip');
  const pillsEl = document.getElementById('month-pills');
  if (!svg || !pillsEl) return;

  const months = archive.monthly_telemetry || [];
  if (!months.length) return;

  const devMonths = new Set((archive.dev_posts || []).map((p) => p.month_index));

  const W = 960;
  const H = 370;
  const pad = { top: 44, right: 36, bottom: 52, left: 62 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const maxEv = Math.max(10, ...months.map((m) => m.events)) * 1.12;
  const xFor = (i) => pad.left + (months.length === 1 ? innerW / 2 : (i / (months.length - 1)) * innerW);
  const yFor = (ev) => pad.top + innerH - Math.max(0, Math.min(1, ev / maxEv)) * innerH;

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = '';

  const defs = el('defs');
  const grad = el('linearGradient', { id: 'altFill', x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.appendChild(el('stop', { offset: '0%', 'stop-color': '#0D131A', 'stop-opacity': '0.15' }));
  grad.appendChild(el('stop', { offset: '100%', 'stop-color': '#0D131A', 'stop-opacity': '0.01' }));
  defs.appendChild(grad);
  svg.appendChild(defs);

  // Clean plain-number Y-axis ticks (commits + blog posts!)
  const step = maxEv > 120 ? 40 : (maxEv > 60 ? 20 : 10);
  for (let v = 0; v <= Math.ceil(maxEv / step) * step; v += step) {
    if (v > maxEv) break;
    const y = yFor(v);
    svg.appendChild(el('line', {
      x1: pad.left, y1: y, x2: W - pad.right, y2: y,
      stroke: v === 0 ? '#6B7987' : '#D5DCE2',
      'stroke-width': v === 0 ? '1.2' : '1',
      'stroke-dasharray': v === 0 ? '' : '3 4',
    }));
    svg.appendChild(el('text', {
      x: pad.left - 10, y: y + 4, 'text-anchor': 'end', fill: '#465361',
      'font-family': 'IBM Plex Mono, monospace', 'font-size': '11',
    }, String(v)));
  }

  // Vertical month guides + TX beacon ticks
  months.forEach((m, i) => {
    const x = xFor(i);
    svg.appendChild(el('line', {
      x1: x, y1: pad.top, x2: x, y2: H - pad.bottom,
      stroke: i === activeIndex ? '#C43108' : '#E3E8EC',
      'stroke-width': i === activeIndex ? '1.4' : '1',
      'stroke-dasharray': i === activeIndex ? '3 3' : '',
    }));
    svg.appendChild(el('text', {
      x, y: H - pad.bottom + 20, 'text-anchor': 'middle',
      fill: i === activeIndex ? '#C43108' : '#465361',
      'font-family': 'IBM Plex Mono, monospace', 'font-size': '11.5',
      'font-weight': i === activeIndex ? '600' : '400',
    }, m.month));

    if (devMonths.has(i)) {
      svg.appendChild(el('rect', {
        x: x - 3.5, y: H - pad.bottom + 27, width: 7, height: 7,
        fill: '#C43108',
      }));
    }
  });

  // Subtle turbulence bars along baseline
  months.forEach((m, i) => {
    const x = xFor(i);
    const barH = Math.round((m.turbulence / 100) * 52);
    svg.appendChild(el('rect', {
      x: x - 6, y: H - pad.bottom - barH, width: 12, height: barH,
      fill: m.turbulence >= 60 ? 'rgba(230, 59, 10, 0.22)' : 'rgba(13, 19, 26, 0.06)',
    }));
  });

  const pts = months.map((m, i) => [xFor(i), yFor(m.events)]);
  if (pts.length > 1) {
    const dArea = [
      `M ${pts[0][0]} ${H - pad.bottom}`,
      ...pts.map(([x, y]) => `L ${x} ${y}`),
      `L ${pts[pts.length - 1][0]} ${H - pad.bottom}`,
      'Z',
    ].join(' ');
    svg.appendChild(el('path', { d: dArea, fill: 'url(#altFill)' }));
  }

  // Only dash edges connected to true zero-event silence months!
  for (let i = 0; i < months.length - 1; i++) {
    const isQuiet = months[i].events === 0 || months[i + 1].events === 0;
    svg.appendChild(el('line', {
      x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1],
      stroke: isQuiet ? '#475467' : '#0D131A',
      'stroke-width': isQuiet ? '1.8' : '2.4',
      'stroke-dasharray': isQuiet ? '5 4' : '',
    }));
  }

  // Waypoint markers (never hide safe landings under turbulence diamonds!)
  months.forEach((m, i) => {
    const [cx, cy] = pts[i];
    const isActive = i === activeIndex;
    const g = el('g', {
      transform: `translate(${cx}, ${cy})`,
      style: 'cursor:pointer',
      tabindex: '0',
      role: 'button',
      'aria-label': `${FULL_MONTHS[m.month] || m.month} 2026: ${m.events} commits and posts, ${m.landings} shipped, ${m.aborts} quick tries${devMonths.has(i) ? ', wrote a DEV post' : ''}`,
    });

    g.appendChild(el('circle', { r: 22, fill: 'transparent' }));
    if (isActive) {
      g.appendChild(el('circle', { r: 14, fill: 'none', stroke: '#C43108', 'stroke-width': '1.8' }));
    }

    if (m.turbulence >= 60) {
      g.appendChild(el('rect', {
        x: -6.5, y: -6.5, width: 13, height: 13,
        fill: '#E63B0A', stroke: '#FFFFFF', 'stroke-width': '1.6', transform: 'rotate(45)',
      }));
      if (m.landings > 0) {
        g.appendChild(el('circle', { r: 3, fill: '#0B6A88' }));
      }
    } else if (m.landings > 0) {
      g.appendChild(el('circle', { r: 6.2, fill: '#0B6A88', stroke: '#FFFFFF', 'stroke-width': '2' }));
    } else if (m.aborts > 0 && m.events > 0) {
      g.appendChild(el('circle', { r: 5.5, fill: '#FFFFFF', stroke: '#B42318', 'stroke-width': '2.2' }));
    } else {
      g.appendChild(el('circle', { r: 4.8, fill: m.events === 0 ? '#475467' : '#0D131A', stroke: '#FFFFFF', 'stroke-width': '1.5' }));
    }

    const showTip = () => {
      if (!tooltip) return;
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

      // Edge-aware clamping so JAN/DEC/OCT never clip!
      const pctX = (cx / W) * 100;
      const pctY = (cy / H) * 100;
      const tx = i <= 1 ? '0%' : (i >= months.length - 2 ? '-100%' : '-50%');
      const ty = pctY < 28 ? '28%' : '-122%';
      tooltip.style.left = `${pctX}%`;
      tooltip.style.top = `${pctY}%`;
      tooltip.style.transform = `translate(${tx}, ${ty})`;
    };

    const hideTip = () => { if (tooltip) tooltip.hidden = true; };

    g.addEventListener('mouseenter', showTip);
    g.addEventListener('mouseleave', hideTip);
    g.addEventListener('focus', showTip);
    g.addEventListener('blur', hideTip);
    g.addEventListener('click', () => callbacks.onSelectMonth(i));
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        callbacks.onSelectMonth(i);
      }
    });
    svg.appendChild(g);
  });

  svg.appendChild(el('text', {
    x: pad.left, y: H - 6, fill: '#465361',
    'font-family': 'IBM Plex Mono, monospace', 'font-size': '10.5', 'letter-spacing': '0.04em',
  }, 'Y-AXIS: REAL COMMITS + DEV POSTS  ·  ORANGE SQUARE = WROTE A BLOG POST THAT MONTH'));

  // Update port sky window + dossier + radial altimeter dial
  const m = months[activeIndex] || months[0];
  const win = document.getElementById('sky-window');
  if (win) win.dataset.season = seasonForMonth(m);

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

  // Rotate dial needle proportionally to real events count!
  const needle = document.getElementById('dial-needle');
  if (needle) {
    const frac = Math.max(0, Math.min(1, m.events / Math.max(10, ...months.map((x) => x.events))));
    needle.style.transform = `rotate(${(-135 + frac * 270).toFixed(1)}deg)`;
  }

  // Sync top navbar indicator
  setText('tb-month', `${fullName} · ${m.events} events`);

  // Month selector pills (complete WAI-ARIA tablist)
  pillsEl.innerHTML = '';
  months.forEach((mm, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.id = `month-tab-${idx}`;
    btn.className = `month-pill${idx === activeIndex ? ' is-active' : ''}`;
    btn.setAttribute('aria-selected', idx === activeIndex ? 'true' : 'false');
    btn.setAttribute('aria-controls', 'month-dossier');
    btn.setAttribute('tabindex', idx === activeIndex ? '0' : '-1');
    btn.textContent = mm.month;
    btn.addEventListener('click', () => callbacks.onSelectMonth(idx));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + months.length) % months.length;
        callbacks.onSelectMonth(nextIdx);
        pillsEl.querySelectorAll('.month-pill')[nextIdx]?.focus();
      }
    });
    pillsEl.appendChild(btn);
  });

  const dossier = document.getElementById('month-dossier');
  if (dossier) dossier.setAttribute('aria-labelledby', `month-tab-${activeIndex}`);
}
