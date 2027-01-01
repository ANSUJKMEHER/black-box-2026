// Subtle optional Web Audio tactile cues (off by default — respects user intent).

let ctx = null;
let enabled = false;

function ensureCtx() {
  if (!ctx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isAudioEnabled() {
  return enabled;
}

export function setAudioEnabled(next) {
  enabled = Boolean(next);
  if (enabled) playClick(620, 0.035);
  return enabled;
}

export function playClick(freq = 540, dur = 0.03) {
  if (!enabled) return;
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + dur);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

export function playLatch(opening = true) {
  if (!enabled) return;
  const c = ensureCtx();
  if (!c) return;
  // Crisp two-stage mechanical switch detent
  playClick(opening ? 480 : 320, 0.04);
  setTimeout(() => {
    playClick(opening ? 880 : 210, 0.055);
  }, 65);
}
