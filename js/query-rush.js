// Query Rush: an arcade simulation themed around the project's real Snowflake proof.
const W = 760;
const H = 320;
const LANES = [140, 380, 620];
const PLAYER_Y = 274;
const REQUESTS = [
  { name: 'ASOF JOIN', qid: '01c975f9-020e-6c6c-0000-00362e536135', short: 'ASOF' },
  { name: 'TIME TRAVEL', qid: '01c975f9-020e-7b60-0000-00362e5330f9', short: 'UNDO' },
  { name: 'MATCH_RECOGNIZE', qid: '01c975f9-020e-786e-0000-00362e53810d', short: 'MATCH' },
  { name: 'UTC ↔ IST', qid: '01c975f9-020e-6c6c-0000-00362e53612d', short: 'TZ' },
];

export function initQueryRush() {
  const canvas = document.getElementById('query-rush-canvas');
  const startBtn = document.getElementById('game-start');
  const statusEl = document.getElementById('game-status');
  const scoreEl = document.getElementById('game-score');
  const livesEl = document.getElementById('game-combo');
  const clockEl = document.getElementById('game-clock');
  const targetEl = document.getElementById('game-target');
  const qidEl = document.getElementById('game-qid');
  const bestEl = document.getElementById('game-best');
  const leftBtn = document.getElementById('game-left');
  const rightBtn = document.getElementById('game-right');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx || !startBtn) return;

  let best = 0;
  try { best = Number(localStorage.getItem('bb26_query_rush_best')) || 0; } catch { /* storage can be disabled */ }
  const game = { running: false, lane: 1, score: 0, streak: 0, remaining: 40, elapsed: 0, last: 0, spawn: 0, requestIdx: 0, caughtForRequest: 0, objects: [], raf: 0, dragging: false, lastClock: -1 };

  function setRequest() {
    const request = REQUESTS[game.requestIdx];
    targetEl.textContent = request.name;
    qidEl.textContent = `VERIFIED QUERY · ${request.qid.slice(0, 18)}…${request.qid.slice(-4)}`;
  }

  function sync() {
    const multiplier = 1 + Math.min(4, Math.floor(game.streak / 4));
    scoreEl.textContent = `SCORE ${String(game.score).padStart(4, '0')}`;
    livesEl.textContent = `STREAK ${game.streak} · ×${multiplier}`;
    const seconds = Math.ceil(game.remaining);
    if (seconds !== game.lastClock) { clockEl.textContent = `TIME ${String(seconds).padStart(2, '0')}`; game.lastClock = seconds; }
    bestEl.textContent = `BEST ${String(best).padStart(4, '0')}`;
  }

  function drawSnowflake(cx, cy, radius, color) {
    ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = color; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(0, -radius); ctx.lineTo(0, radius); ctx.moveTo(0, -radius * .55); ctx.lineTo(-radius * .24, -radius * .32); ctx.moveTo(0, -radius * .55); ctx.lineTo(radius * .24, -radius * .32); ctx.stroke();
    }
    ctx.restore();
  }

  function drawToken(obj) {
    const x = LANES[obj.lane]; const y = obj.y;
    if (obj.type === 'credit') {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#C43108'; ctx.fillRect(-18, -18, 36, 36);
      ctx.strokeStyle = '#FFB199'; ctx.lineWidth = 2; ctx.strokeRect(-18, -18, 36, 36);
      ctx.restore(); ctx.fillStyle = '#FFF7F4'; ctx.font = '700 10px IBM Plex Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('CR', x, y + 4);
      return;
    }
    const correct = obj.type === game.requestIdx;
    ctx.fillStyle = correct ? '#E63B0A' : '#1B3447';
    ctx.strokeStyle = correct ? '#FFC2AD' : '#58B9D5';
    ctx.lineWidth = correct ? 2 : 1.5;
    ctx.beginPath(); ctx.roundRect(x - 51, y - 21, 102, 42, 5); ctx.fill(); ctx.stroke();
    if (correct) drawSnowflake(x - 35, y, 9, '#FFF7F4');
    ctx.fillStyle = '#F5FAFC'; ctx.font = '700 11px IBM Plex Mono, monospace'; ctx.textAlign = 'center';
    ctx.fillText(REQUESTS[obj.type].short, x + (correct ? 7 : 0), y + 4);
  }

  function paint(now = 0) {
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0D1B29'); bg.addColorStop(1, '#14283A');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(87,188,218,.06)';
    const offset = (game.elapsed * 0.08) % 38;
    for (let y = -38 + offset; y < H; y += 38) ctx.fillRect(0, y, W, 1);
    for (let lane = 0; lane < 3; lane += 1) {
      const x = LANES[lane];
      ctx.fillStyle = lane === game.lane ? 'rgba(230,59,10,.10)' : 'rgba(255,255,255,.015)';
      ctx.fillRect(x - 112, 0, 224, H);
      ctx.strokeStyle = lane === game.lane ? 'rgba(255,107,61,.48)' : 'rgba(116,151,177,.24)';
      ctx.lineWidth = lane === game.lane ? 2 : 1; ctx.strokeRect(x - 112, 8, 224, H - 16);
      ctx.fillStyle = '#7790A5'; ctx.font = '10px IBM Plex Mono, monospace'; ctx.textAlign = 'left'; ctx.fillText(`LANE 0${lane + 1}`, x - 98, 25);
    }
    ctx.textAlign = 'center';
    for (const obj of game.objects) drawToken(obj);
    const px = LANES[game.lane];
    ctx.fillStyle = 'rgba(230,59,10,.2)'; ctx.beginPath(); ctx.ellipse(px, PLAYER_Y + 5, 50, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F2F7FA'; ctx.strokeStyle = '#E63B0A'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(px - 37, PLAYER_Y - 24, 74, 48, 7); ctx.fill(); ctx.stroke();
    drawSnowflake(px, PLAYER_Y, 13, '#087C9A');
    ctx.fillStyle = '#E8F4F8'; ctx.font = '10px IBM Plex Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText('WAREHOUSE', W / 2, H - 12);
  }

  function finish(message) {
    game.running = false;
    if (game.raf) cancelAnimationFrame(game.raf);
    game.raf = 0; startBtn.disabled = false; startBtn.textContent = 'RUN IT BACK';
    statusEl.textContent = message; paint();
  }

  function spawnToken() {
    const r = Math.random();
    let type;
    if (r < .19) type = 'credit';
    else if (r < .58) type = game.requestIdx;
    else type = (game.requestIdx + 1 + Math.floor(Math.random() * (REQUESTS.length - 1))) % REQUESTS.length;
    game.objects.push({ type, lane: Math.floor(Math.random() * 3), y: -28, speed: 185 + Math.min(180, game.elapsed * 4) + Math.random() * 42 });
  }

  function frame(now) {
    if (!game.running) return;
    const delta = Math.min(45, now - game.last); game.last = now;
    game.elapsed += delta / 1000; game.remaining -= delta / 1000; game.spawn -= delta;
    if (game.spawn <= 0) {
      spawnToken();
      game.spawn = Math.max(285, 650 - game.elapsed * 7 - game.streak * 11) + Math.random() * 90;
    }
    const kept = [];
    for (const obj of game.objects) {
      obj.y += obj.speed * delta / 1000;
      if (obj.lane === game.lane && obj.y >= PLAYER_Y - 29 && obj.y <= PLAYER_Y + 21) {
        if (obj.type === game.requestIdx) {
          game.streak += 1; game.caughtForRequest += 1;
          game.score += 100 * (1 + Math.min(4, Math.floor(game.streak / 4)));
          statusEl.textContent = game.streak >= 4 ? `Clean query chain! ×${1 + Math.min(4, Math.floor(game.streak / 4))} multiplier.` : `${REQUESTS[obj.type].name} caught. Keep the streak alive.`;
          if (game.caughtForRequest >= 4) {
            game.requestIdx = (game.requestIdx + 1) % REQUESTS.length; game.caughtForRequest = 0; setRequest();
            statusEl.textContent = `Next request: ${REQUESTS[game.requestIdx].name}. Keep moving.`;
          }
        } else if (obj.type === 'credit') {
          game.remaining = Math.max(0, game.remaining - 3); game.streak = 0;
          statusEl.textContent = 'Credit spill! −3 seconds and streak reset.';
        } else {
          game.streak = 0; statusEl.textContent = 'Wrong query caught. Streak reset — match the active request.';
        }
        continue;
      }
      if (obj.y < H + 30) kept.push(obj);
    }
    game.objects = kept; sync(); paint(now);
    if (game.remaining <= 0) {
      const newBest = game.score > best;
      if (newBest) {
        best = game.score;
        try { localStorage.setItem('bb26_query_rush_best', String(best)); } catch { /* storage can be disabled */ }
      }
      sync(); finish(`Warehouse run complete: ${game.score} points. ${newBest ? 'New best!' : 'Try to beat your best next run.'}`); return;
    }
    game.raf = requestAnimationFrame(frame);
  }

  function start() {
    if (game.raf) cancelAnimationFrame(game.raf);
    Object.assign(game, { running: true, lane: 1, score: 0, streak: 0, remaining: 40, elapsed: 0, last: performance.now(), spawn: 260, requestIdx: 0, caughtForRequest: 0, objects: [], lastClock: -1 });
    startBtn.textContent = 'RUNNING…'; startBtn.disabled = true;
    statusEl.textContent = 'Match ASOF JOIN. Four correct catches rotate the request. Red credit spills cost 3 seconds.';
    setRequest(); sync(); paint(); canvas.focus({ preventScroll: true }); game.raf = requestAnimationFrame(frame);
  }

  function move(direction) { if (game.running) { game.lane = Math.max(0, Math.min(2, game.lane + direction)); paint(); } }
  function pointToLane(e) {
    const rect = canvas.getBoundingClientRect();
    game.lane = Math.max(0, Math.min(2, Math.floor(((e.clientX - rect.left) / rect.width) * 3)));
    paint();
  }

  startBtn.addEventListener('click', start);
  leftBtn?.addEventListener('click', () => move(-1));
  rightBtn?.addEventListener('click', () => move(1));
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') { e.preventDefault(); move(-1); }
    else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') { e.preventDefault(); move(1); }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!game.running) return;
    game.dragging = true; canvas.setPointerCapture(e.pointerId); pointToLane(e);
  });
  canvas.addEventListener('pointermove', (e) => { if (game.running && game.dragging) pointToLane(e); });
  canvas.addEventListener('pointerup', () => { game.dragging = false; });
  canvas.addEventListener('pointercancel', () => { game.dragging = false; });
  setRequest(); sync(); paint();
}
