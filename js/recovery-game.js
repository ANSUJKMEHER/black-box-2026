// A small keyboard and touch friendly runway recovery game.
const W = 760;
const H = 300;
const PLAYER_Y = 244;

export function initRecoveryGame() {
  const canvas = document.getElementById('recovery-canvas');
  const startBtn = document.getElementById('game-start');
  const statusEl = document.getElementById('game-status');
  const scoreEl = document.getElementById('game-score');
  const livesEl = document.getElementById('game-lives');
  const clockEl = document.getElementById('game-clock');
  const leftBtn = document.getElementById('game-left');
  const rightBtn = document.getElementById('game-right');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx || !startBtn) return;

  const game = { running: false, x: W / 2, score: 0, hull: 3, remaining: 35, last: 0, spawn: 0, objects: [], raf: 0, dragging: false };

  function drawPlane(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#E63B0A';
    ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(8, -3); ctx.lineTo(29, 8); ctx.lineTo(28, 13); ctx.lineTo(7, 9); ctx.lineTo(6, 24); ctx.lineTo(13, 28); ctx.lineTo(13, 31); ctx.lineTo(0, 29); ctx.lineTo(-13, 31); ctx.lineTo(-13, 28); ctx.lineTo(-6, 24); ctx.lineTo(-7, 9); ctx.lineTo(-28, 13); ctx.lineTo(-29, 8); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#FFD5C8'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  function paint() {
    ctx.clearRect(0, 0, W, H);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#172636'); sky.addColorStop(1, '#26394B');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(205,220,233,.12)'; ctx.lineWidth = 1;
    for (let x = 30; x < W; x += 70) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    ctx.fillStyle = '#101922'; ctx.fillRect(0, 270, W, 30);
    ctx.fillStyle = '#E8EDF1';
    for (let x = 12; x < W; x += 54) ctx.fillRect(x, 282, 28, 3);
    ctx.fillStyle = '#97AABD'; ctx.font = '11px IBM Plex Mono, monospace'; ctx.fillText('RUNWAY 26', 18, 22); ctx.fillText('RECOVERY ZONE', W - 126, 22);

    for (const obj of game.objects) {
      if (obj.type === 'data') {
        ctx.fillStyle = '#E63B0A'; ctx.fillRect(obj.x - 11, obj.y - 10, 22, 20);
        ctx.strokeStyle = '#FFD5C8'; ctx.lineWidth = 1.5; ctx.strokeRect(obj.x - 11, obj.y - 10, 22, 20);
        ctx.fillStyle = '#FFF7F4'; ctx.fillRect(obj.x - 5, obj.y - 4, 10, 2); ctx.fillRect(obj.x - 5, obj.y + 2, 7, 2);
      } else {
        ctx.fillStyle = '#90A0AE'; ctx.beginPath(); ctx.arc(obj.x - 11, obj.y + 2, 10, 0, Math.PI * 2); ctx.arc(obj.x + 1, obj.y - 5, 14, 0, Math.PI * 2); ctx.arc(obj.x + 14, obj.y + 2, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#E8EDF1'; ctx.font = 'bold 11px IBM Plex Mono, monospace'; ctx.fillText('!', obj.x - 2, obj.y + 1);
      }
    }
    drawPlane(game.x, PLAYER_Y);
  }

  function sync() {
    scoreEl.textContent = `SCORE ${String(game.score).padStart(2, '0')}`;
    livesEl.textContent = `HULL ${game.hull} / 3`;
    clockEl.textContent = `TIME ${String(Math.ceil(game.remaining)).padStart(2, '0')}`;
  }

  function finish(message) {
    game.running = false;
    if (game.raf) cancelAnimationFrame(game.raf);
    game.raf = 0;
    startBtn.textContent = 'FLY AGAIN';
    startBtn.disabled = false;
    statusEl.textContent = message;
    paint();
  }

  function frame(now) {
    if (!game.running) return;
    const delta = Math.min(50, now - game.last);
    game.last = now;
    game.remaining -= delta / 1000;
    game.spawn -= delta;
    if (game.spawn <= 0) {
      game.objects.push({ type: Math.random() < 0.68 ? 'data' : 'storm', x: 30 + Math.random() * (W - 60), y: -20, speed: 115 + Math.random() * 75 });
      game.spawn = Math.max(330, 760 - game.score * 13);
    }
    for (const obj of game.objects) obj.y += obj.speed * delta / 1000;
    game.objects = game.objects.filter((obj) => {
      if (obj.y > PLAYER_Y - 23 && obj.y < PLAYER_Y + 19 && Math.abs(obj.x - game.x) < 31) {
        if (obj.type === 'data') { game.score += 1; statusEl.textContent = `Recovered ${game.score} data ${game.score === 1 ? 'box' : 'boxes'} — keep going!`; }
        else { game.hull -= 1; statusEl.textContent = `Storm hit. ${game.hull} hull ${game.hull === 1 ? 'point' : 'points'} left.`; }
        sync();
        return false;
      }
      return obj.y < H + 30;
    });
    sync();
    paint();
    if (game.hull <= 0) { finish(`Run ended. You recovered ${game.score} data boxes. Try another approach and fly again.`); return; }
    if (game.remaining <= 0) { finish(`Run complete. ${game.score} data ${game.score === 1 ? 'box recovered' : 'boxes recovered'} with ${game.hull} hull left.`); return; }
    game.raf = requestAnimationFrame(frame);
  }

  function start() {
    if (game.raf) cancelAnimationFrame(game.raf);
    Object.assign(game, { running: true, x: W / 2, score: 0, hull: 3, remaining: 35, last: performance.now(), spawn: 250, objects: [] });
    startBtn.textContent = 'RUN IN PROGRESS';
    startBtn.disabled = true;
    statusEl.textContent = 'Catch the orange data boxes. Storm clouds cost one hull point.';
    sync(); paint(); game.raf = requestAnimationFrame(frame);
    canvas.focus({ preventScroll: true });
  }

  function move(direction) { if (game.running) { game.x = Math.max(32, Math.min(W - 32, game.x + direction * 42)); paint(); } }
  startBtn.addEventListener('click', start);
  leftBtn?.addEventListener('click', () => move(-1));
  rightBtn?.addEventListener('click', () => move(1));
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') { e.preventDefault(); move(-1); }
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') { e.preventDefault(); move(1); }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!game.running) return;
    game.dragging = true; canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect(); game.x = (e.clientX - rect.left) * W / rect.width; paint();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!game.running || !game.dragging) return;
    const rect = canvas.getBoundingClientRect(); game.x = Math.max(32, Math.min(W - 32, (e.clientX - rect.left) * W / rect.width)); paint();
  });
  canvas.addEventListener('pointerup', () => { game.dragging = false; });
  canvas.addEventListener('pointercancel', () => { game.dragging = false; });
  paint(); sync();
}
