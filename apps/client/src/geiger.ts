// Процедурный счётчик Гейгера (А1): щелчки шума 3 мс через полосовой фильтр 2–4 кГц по Пуассону.
// Фон 0,7 щелчков/с на поверхности, λ = 0,7 + 9 × rate (не больше 70/с); после 35/с сливается в треск.
import { audioGraph } from './sfx';

let noiseBuf: AudioBuffer | null = null;
let clickAcc = 0;

function ensureBuf(ctx: AudioContext) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = Math.max(16, Math.floor(ctx.sampleRate * 0.003));   // 3 мс
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.sin((i / len) * Math.PI);
    d[i] = (Math.random() * 2 - 1) * env;
  }
  noiseBuf = b;
  return b;
}

function playClick(vol: number, pan = 0) {
  const g = audioGraph();
  if (!g || g.ctx.state !== 'running') return;
  const { ctx, master } = g;
  const s = ctx.createBufferSource();
  const bp = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const p = ctx.createStereoPanner();
  s.buffer = ensureBuf(ctx);
  bp.type = 'bandpass';
  bp.frequency.value = 2200 + Math.random() * 1600;   // 2,2–3,8 кГц
  bp.Q.value = 3.2;
  gain.gain.value = vol;
  p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
  s.connect(bp).connect(gain).connect(p).connect(master);
  s.start();
  s.onended = () => p.disconnect();
}

/** Вызывать каждый кадр из Soundscape: rate — суммарная мощность (рад/с + «фон» друга), surface — есть ли слабый фон 0,7/с */
export function tickGeiger(dt: number, rate: number, surface: boolean, pan = 0) {
  const lambda = Math.min(70, (surface ? 0.7 : 0) + 9 * rate);
  if (lambda <= 0.01) { clickAcc = 0; return; }
  // распределение Пуассона по числу щелчков за кадр (но не больше 4 за кадр, чтобы не вешать звук)
  const expected = lambda * Math.min(dt, 0.1);
  clickAcc += expected;
  let count = 0;
  if (expected > 0.35) {
    count = Math.min(4, Math.floor(clickAcc));
    clickAcc -= count;
  } else if (Math.random() < expected) {
    count = 1;
    clickAcc = 0;
  }
  if (!count) return;
  const hot = Math.max(0, Math.min(1, (lambda - 35) / 35));
  const baseVol = rate <= 0.05 ? 0.06 : 0.14 + Math.min(0.32, rate * 0.025) + hot * 0.18;
  for (let i = 0; i < count; i++) {
    playClick(baseVol * (0.8 + Math.random() * 0.4), pan);
  }
}

/** Короткий сигнал-предупреждение браслета «Пульс-3» перед репликой о радиации */
export function radBeep(urgent = false) {
  const g = audioGraph();
  if (!g || g.ctx.state !== 'running') return;
  const { ctx, master } = g;
  const t0 = ctx.currentTime;
  const notes = urgent ? [880, 660, 880] : [740, 920];
  notes.forEach((f, idx) => {
    const o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    const t = t0 + idx * 0.11;
    gn.gain.setValueAtTime(0, t);
    gn.gain.linearRampToValueAtTime(0.14, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(gn).connect(master);
    o.start(t); o.stop(t + 0.1);
  });
}
