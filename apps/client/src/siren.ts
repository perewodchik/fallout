// Процедурная сирена гражданской обороны (А3): два генератора с медленной модуляцией высоты (подъём 3 с, вой, спад)
// и эхо открытой долины. Слышно по всей поверхности, громкость зависит от расстояния до ближайшей из 3 мачт.
import { SIREN_MASTS } from '@db/shared';
import { audioGraph } from './sfx';

interface SirenNodes {
  o1: OscillatorNode;
  o2: OscillatorNode;
  lfo: OscillatorNode;
  gain: GainNode;
  stop: () => void;
}

let nodes: SirenNodes | null = null;

function startSirenAudio() {
  const g = audioGraph();
  if (!g || g.ctx.state !== 'running') return null;
  const { ctx, master } = g;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const bp = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  const delay = ctx.createDelay(1.0);
  const echo = ctx.createGain();

  o1.type = 'sawtooth'; o1.frequency.value = 460;
  o2.type = 'triangle'; o2.frequency.value = 463.5;   // лёгкое биение как у настоящей сирены
  lfo.type = 'sine'; lfo.frequency.value = 0.14;     // цикл ~7 с (подъём–удержание–спад)
  lfoGain.gain.value = 135;

  bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 1.6;
  gain.gain.value = 0.0001;

  // эхо открытой долины
  delay.delayTime.value = 0.42;
  echo.gain.value = 0.35;

  lfo.connect(lfoGain);
  lfoGain.connect(o1.frequency);
  lfoGain.connect(o2.frequency);
  o1.connect(bp);
  o2.connect(bp);
  bp.connect(gain);
  gain.connect(master);
  gain.connect(delay).connect(echo).connect(master);

  o1.start(); o2.start(); lfo.start();
  return {
    o1, o2, lfo, gain,
    stop() {
      const t = ctx.currentTime;
      gain.gain.setTargetAtTime(0.0001, t, 0.35);
      setTimeout(() => {
        try { o1.stop(); o2.stop(); lfo.stop(); } catch { /* уже */ }
        gain.disconnect(); delay.disconnect(); echo.disconnect();
      }, 1500);
    },
  };
}

/** Обновлять каждый кадр из Soundscape: на поверхности во время полуденной сирены */
export function updateCivilSiren(active: boolean, px: number, pz: number, surface: boolean) {
  const want = active && surface;
  if (!want) {
    if (nodes) { nodes.stop(); nodes = null; }
    return;
  }
  if (!nodes) nodes = startSirenAudio();
  if (!nodes) return;
  const g = audioGraph(); if (!g) return;
  let nearest = Infinity;
  for (const [mx, mz] of SIREN_MASTS) nearest = Math.min(nearest, Math.hypot(px - mx, pz - mz));
  // слышно с любого края карты (минимум 0,04), у самой мачты — 0,22
  const vol = Math.max(0.04, 0.22 / (1 + nearest / 75));
  nodes.gain.gain.setTargetAtTime(vol, g.ctx.currentTime, 0.25);
}
