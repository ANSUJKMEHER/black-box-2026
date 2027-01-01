// ATC Flight Progress Strips & CVR Transcript Drawer (proper ARIA, focus trap/return, repo/DEV links)

let lastInvoker = null;

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function repoUrlForHint(hint) {
  if (typeof hint !== 'string' || !hint.includes('/')) return null;
  if (hint.startsWith('gap/')) return null;
  if (hint.startsWith('https://')) return hint;
  return `https://github.com/${hint}`;
}

export function getFilteredIncidents(archive, statusFilter, monthFilter) {
  const list = archive.incidents || [];
  return list.filter((inc) => {
    if (statusFilter !== 'ALL' && inc.type !== statusFilter) return false;
    if (monthFilter !== null && inc.month_index !== monthFilter) return false;
    return true;
  });
}

export function updateFilterCounts(archive) {
  const list = archive.incidents || [];
  const count = (type) => (type === 'ALL' ? list.length : list.filter((i) => i.type === type).length);
  const map = {
    'cnt-all': count('ALL'),
    'cnt-land': count('LANDING'),
    'cnt-turb': count('TURBULENCE'),
    'cnt-abort': count('ABORT'),
    'cnt-silence': count('SILENCE'),
  };
  for (const [id, val] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  }
}

export function renderStrips(filtered, focusedIndex, onOpen) {
  const listEl = document.getElementById('strips-list');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (!filtered.length) {
    listEl.appendChild(node('li', 'empty-strips', 'No flight progress strips match this filter combination. Clear the month filter or choose ALL.'));
    return;
  }

  filtered.forEach((inc, idx) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `atc-strip${idx === focusedIndex ? ' is-focused' : ''}`;
    btn.dataset.type = inc.type;
    btn.dataset.id = inc.id;
    btn.setAttribute('aria-label', `${inc.callsign}, ${inc.type}, ${inc.date}: ${inc.title}`);

    const c1 = node('span', 'sc');
    c1.append(node('span', 'sc-callsign', inc.callsign), node('span', 'sc-sub', `${inc.id} · ${inc.date}`));

    const c2 = node('span', 'sc');
    c2.append(node('span', 'sc-fl', inc.flight_level), node('span', 'sc-sub', `SQK ${inc.squawk}`));

    const c3 = node('span', 'sc');
    c3.append(node('span', 'sc-callsign', inc.route), node('span', 'sc-sub', inc.badge_meta || inc.utc));

    const c4 = node('span', 'sc sc-main');
    c4.append(node('span', 'sc-title', inc.title), node('span', 'sc-telemetry', inc.telemetry));

    if (inc.dev_post_url || repoUrlForHint(inc.repo_hint)) {
      const microRow = node('span', 'sc-badges');
      if (repoUrlForHint(inc.repo_hint)) microRow.appendChild(node('span', 'sc-micro-tag', 'GITHUB REPO'));
      if (inc.dev_post_url) microRow.appendChild(node('span', 'sc-micro-tag', 'DEV.TO STORY'));
      c4.appendChild(microRow);
    }

    const c5 = node('span', 'sc sc-action');
    const badge = node('span', `strip-type-badge badge-${inc.type}`, inc.type);
    c5.append(badge, node('span', '', 'TAPE →'));

    btn.append(c1, c2, c3, c4, c5);
    btn.addEventListener('click', () => onOpen(idx, btn));
    li.appendChild(btn);
    listEl.appendChild(li);
  });
}

function getFocusable(container) {
  return Array.from(
    container.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null);
}

function onDrawerTrap(e) {
  if (e.key !== 'Tab') return;
  const drawer = document.getElementById('cvr-drawer');
  if (!drawer || drawer.hidden) return;
  const focusables = getFocusable(drawer);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export function openDrawer(inc, invokerEl = null) {
  const drawer = document.getElementById('cvr-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const mainEl = document.querySelector('main');
  if (!drawer || !backdrop || !inc) return;

  if (invokerEl) lastInvoker = invokerEl;
  else if (!lastInvoker && document.activeElement instanceof HTMLElement) lastInvoker = document.activeElement;

  const badge = document.getElementById('drawer-badge');
  badge.textContent = inc.type;
  badge.className = `strip-type-badge badge-${inc.type}`;

  document.getElementById('drawer-id').textContent = `${inc.id} · ${inc.date}${inc.utc ? ` · ${inc.utc}` : ''}`;
  document.getElementById('drawer-title').textContent = inc.title;
  document.getElementById('dr-callsign').textContent = inc.callsign;
  document.getElementById('dr-route').textContent = inc.route;
  document.getElementById('dr-fl').textContent = inc.flight_level;
  document.getElementById('dr-squawk').textContent = inc.squawk;
  document.getElementById('dr-telemetry').textContent = inc.telemetry;
  document.getElementById('dr-reflection').textContent = inc.reflection;
  document.getElementById('dr-lesson').textContent = inc.lesson;

  const linksWrap = document.getElementById('dr-links');
  if (linksWrap) {
    linksWrap.innerHTML = '';
    const repoUrl = repoUrlForHint(inc.repo_hint);
    if (repoUrl) {
      const a = node('a', 'drawer-ext-link', 'VIEW REPO ON GITHUB ↗');
      a.href = repoUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      linksWrap.appendChild(a);
    }
    if (inc.dev_post_url && inc.dev_post_url.startsWith('https://dev.to/')) {
      const a = node('a', 'drawer-ext-link is-dev', inc.dev_post_label || 'READ DEV.TO POST ↗');
      a.href = inc.dev_post_url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      linksWrap.appendChild(a);
    }
    linksWrap.hidden = !linksWrap.children.length;
  }

  const tx = document.getElementById('dr-transcript');
  tx.innerHTML = '';
  (inc.transcript || []).forEach((line) => {
    const li = document.createElement('li');
    li.append(
      node('span', 'cvr-time', line.t),
      node('span', `cvr-src cvr-src-${line.src}`, line.src),
      node('span', '', line.msg)
    );
    tx.appendChild(li);
  });

  backdrop.hidden = false;
  drawer.hidden = false;
  if (mainEl) mainEl.inert = true;
  document.body.style.overflow = 'hidden';
  drawer.addEventListener('keydown', onDrawerTrap);
  document.getElementById('drawer-close')?.focus();
}

export function closeDrawer() {
  const drawer = document.getElementById('cvr-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const mainEl = document.querySelector('main');
  const wasOpen = drawer && !drawer.hidden;
  if (backdrop) backdrop.hidden = true;
  if (drawer) {
    drawer.hidden = true;
    drawer.removeEventListener('keydown', onDrawerTrap);
  }
  if (mainEl) mainEl.inert = false;
  document.body.style.overflow = '';
  if (wasOpen && lastInvoker && document.body.contains(lastInvoker)) {
    lastInvoker.focus();
  }
  lastInvoker = null;
}
