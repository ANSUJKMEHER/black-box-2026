// ACARS / VHF Radio Transmissions — Real 2026 DEV.to Posts (@ansujkm)
// Fixes: proper <li> semantics, permanent chronological TX-01..TX-08 IDs,
//        and FIX-XX ↑ jump button linking straight back to the altimeter!

function mk(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function safeDevUrl(url) {
  if (typeof url === 'string' && url.startsWith('https://dev.to/')) return url;
  return 'https://dev.to/ansujkm';
}

export function sortDevPosts(posts, mode) {
  const list = [...(posts || [])];
  if (mode === 'OLDEST') return list.sort((a, b) => a.published_at.localeCompare(b.published_at));
  if (mode === 'ENGAGED') {
    return list.sort(
      (a, b) => (b.reactions + b.comments) - (a.reactions + a.comments) || b.published_at.localeCompare(a.published_at)
    );
  }
  return list.sort((a, b) => b.published_at.localeCompare(a.published_at));
}

export function renderComms(archive, sortMode = 'NEWEST', onJumpMonth = null) {
  const listEl = document.getElementById('comms-list');
  const subtitleEl = document.getElementById('comms-subtitle');
  const posts = archive.dev_posts || [];
  if (!listEl) return;

  const setText = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };

  const devHandle = archive.flight?.dev_username || '';
  if (subtitleEl) {
    subtitleEl.innerHTML = '';
    if (devHandle && posts.length) {
      subtitleEl.append('Every published 2026 article from ');
      const link = mk('a', 'inline-ext', `dev.to/${devHandle}`);
      link.href = `https://dev.to/${encodeURIComponent(devHandle)}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      subtitleEl.append(link, ' — from Elastic vector search in February to 43 browser-local WebGPU/WASM image tools in December. Click any title to open it, or jump to that month on the altimeter.');
    } else {
      subtitleEl.textContent = 'No public 2026 DEV.to articles attached to this flight callsign. Reset to @ANSUJKMEHER to browse all 8 transmissions.';
    }
  }

  if (!posts.length) {
    listEl.innerHTML = '';
    const li = mk('li', 'empty-strips', 'No 2026 DEV.to transmissions recorded for this pilot callsign.');
    listEl.appendChild(li);
    setText('comms-count', '00');
    setText('comms-minutes', '00');
    setText('comms-reactions', '00');
    setText('comms-comments', '00');
    setText('comms-handle', devHandle ? `@${devHandle}` : 'NONE');
    return;
  }

  // Assign permanent chronological TX-01 (oldest) .. TX-0N (newest) ONCE before sorting!
  const chrono = [...posts].sort((a, b) => a.published_at.localeCompare(b.published_at));
  const txIdByPost = new Map(chrono.map((p, i) => [p.id, `TX-${String(i + 1).padStart(2, '0')}`]));

  const totalMin = posts.reduce((s, p) => s + (Number(p.read_min) || 0), 0);
  const totalReact = posts.reduce((s, p) => s + (Number(p.reactions) || 0), 0);
  const totalComm = posts.reduce((s, p) => s + (Number(p.comments) || 0), 0);

  setText('comms-count', String(posts.length).padStart(2, '0'));
  setText('comms-minutes', `${totalMin}M`);
  setText('comms-reactions', String(totalReact).padStart(2, '0'));
  setText('comms-comments', String(totalComm).padStart(2, '0'));
  setText('comms-handle', `@${devHandle || 'ansujkm'}`);

  const ordered = sortDevPosts(posts, sortMode);
  listEl.innerHTML = '';

  const months = archive.monthly_telemetry || [];
  ordered.forEach((p) => {
    const li = mk('li', 'comms-item');
    const row = mk('div', 'comms-row');

    const txCode = txIdByPost.get(p.id) || 'TX-00';
    const cIdx = mk('div', 'cr-cell cr-idx');
    cIdx.append(mk('span', 'cr-code', txCode), mk('span', 'cr-date', p.date));

    const cMain = mk('div', 'cr-cell cr-main');
    const titleLink = mk('a', 'cr-title-link', p.title);
    titleLink.href = safeDevUrl(p.url);
    titleLink.target = '_blank';
    titleLink.rel = 'noopener noreferrer';
    cMain.appendChild(titleLink);
    if (p.tags && p.tags.length) {
      const tagRow = mk('div', 'cr-tags');
      p.tags.slice(0, 4).forEach((t) => tagRow.appendChild(mk('span', 'cr-tag', `#${t}`)));
      cMain.appendChild(tagRow);
    }

    const cStats = mk('div', 'cr-cell cr-stats');
    cStats.append(
      mk('span', 'cr-stat', `${p.read_min} MIN READ`),
      mk('span', 'cr-stat', `${p.reactions} REACT · ${p.comments} CMT`)
    );

    const cLink = mk('div', 'cr-cell cr-link');
    const openLink = mk('a', 'cr-open', 'OPEN DEV ↗');
    openLink.href = safeDevUrl(p.url);
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.setAttribute('aria-label', `Open ${p.title} on DEV.to`);
    cLink.appendChild(openLink);

    if (typeof onJumpMonth === 'function' && Number.isInteger(p.month_index) && months[p.month_index]) {
      const mName = months[p.month_index].month;
      const jumpBtn = mk('button', 'cr-jump', `FIX-${String(p.month_index + 1).padStart(2, '0')} ${mName} ↑`);
      jumpBtn.type = 'button';
      jumpBtn.setAttribute('aria-label', `Jump to ${mName} 2026 on the altimeter`);
      jumpBtn.addEventListener('click', () => onJumpMonth(p.month_index));
      cLink.appendChild(jumpBtn);
    }

    row.append(cIdx, cMain, cStats, cLink);
    li.appendChild(row);
    listEl.appendChild(li);
  });

  document.querySelectorAll('#comms-sort .flt-btn').forEach((btn) => {
    const active = btn.dataset.sort === sortMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}
