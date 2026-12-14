// Звуки выстрелов без файлов: синтез в WebAudio (шумовой «хлопок» + низкий удар + хвост эха). У каждого класса оружия — свой характер.
// Громкость и яркость падают с расстоянием, звук смещается влево-вправо по направлению на источник.
import type { WeaponClass } from '@db/shared';

let ctx: AudioContext | null = null, noise: AudioBuffer | null = null, master: GainNode | null = null;
function audio() {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    master = ctx.createGain(); master.gain.value = Number(localStorage.getItem('db.volume') ?? 0.6); master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
// браузер разрешает звук только после действия игрока — будим контекст первым кликом
addEventListener('mousedown', () => audio(), { once: true });

/** Характер выстрела: громкость, «яркость» хлопка (Гц), длина хлопка и хвоста (с), частота и сила удара */
const SHOT: Record<WeaponClass | 'turret' | 'robot', { vol: number; bright: number; snap: number; tail: number; thump: number; body: number }> = {
  pistol: { vol: 0.55, bright: 3800, snap: 0.07, tail: 0.25, thump: 140, body: 0.35 },
  revolver: { vol: 0.8, bright: 3000, snap: 0.1, tail: 0.5, thump: 95, body: 0.6 },
  smg: { vol: 0.45, bright: 4200, snap: 0.05, tail: 0.18, thump: 160, body: 0.25 },
  rifle: { vol: 0.7, bright: 5200, snap: 0.06, tail: 0.4, thump: 120, body: 0.4 },
  shotgun: { vol: 0.9, bright: 2200, snap: 0.13, tail: 0.6, thump: 70, body: 0.8 },
  sniper: { vol: 1, bright: 6000, snap: 0.08, tail: 0.9, thump: 85, body: 0.7 },
  turret: { vol: 0.5, bright: 4500, snap: 0.04, tail: 0.2, thump: 180, body: 0.2 },
  robot: { vol: 0.5, bright: 5000, snap: 0.05, tail: 0.25, thump: 200, body: 0.25 },
};

/** Выстрел. dist — до слушателя (м), pan −1…1 — слева/справа */
export function gunshot(cls: keyof typeof SHOT, dist = 0, pan = 0) {
  const c = audio(); if (!c || !noise || !master) return;
  const s = SHOT[cls] ?? SHOT.pistol, t = c.currentTime;
  const near = 1 / (1 + dist / 12), far = Math.min(1, dist / 60);
  const out = c.createStereoPanner(); out.pan.value = Math.max(-0.8, Math.min(0.8, pan)); out.connect(master);
  // хлопок: шум через полосовой фильтр, вдали — глуше
  const src = c.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = s.bright * (1 - far * 0.75); f.Q.value = 0.7;
  const g = c.createGain(); const v = s.vol * near;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * 0.25, t + s.snap); g.gain.exponentialRampToValueAtTime(0.0005, t + s.snap + s.tail);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.5); src.stop(t + s.snap + s.tail + 0.05);
  // удар в грудь: короткий низкий тон с падающей частотой (вдали почти не слышен)
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(s.thump * 1.6, t); o.frequency.exponentialRampToValueAtTime(s.thump * 0.5, t + 0.12);
  const og = c.createGain(); og.gain.setValueAtTime(s.body * near * (1 - far * 0.8), t); og.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
  o.connect(og).connect(out); o.start(t); o.stop(t + 0.2);
  // эхо пустоши/коридора: тихий отзвук через 0,1–0,25 с
  const d = c.createDelay(1); d.delayTime.value = 0.12 + far * 0.15; const dg = c.createGain(); dg.gain.value = 0.22;
  g.connect(d).connect(dg).connect(out);
}

/** Сухой щелчок (магазин пуст) и звуки перезарядки: металлические щелчки */
export function click(kind: 'dry' | 'mag' | 'shell' | 'bolt' = 'dry') {
  const c = audio(); if (!c || !noise || !master) return;
  const t = c.currentTime, n = kind === 'bolt' ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const src = c.createBufferSource(); src.buffer = noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = kind === 'shell' ? 1800 : kind === 'mag' ? 1200 : 2600; f.Q.value = 6;
    const g = c.createGain(), at = t + i * 0.14; g.gain.setValueAtTime(0.35, at); g.gain.exponentialRampToValueAtTime(0.0005, at + 0.05);
    src.connect(f).connect(g).connect(master); src.start(at, Math.random()); src.stop(at + 0.06);
  }
}
