// Процедурный звук привала у костра (А4): треск углей, мягкий жар огня, далёкий вой на привале и губная гармошка на два голоса.
import { audioGraph } from './sfx';

let crackleAcc = 0;
let howlT = 18;
let harmAcc = 0;
let harmStep = 0;
const RIFF = [261.6, 293.7, 329.6, 392.0, 329.6, 293.7, 261.6, 220.0];   // мягкий блюзовый пентатоник

function cracklePop(vol: number) {
  const g = audioGraph(); if (!g || g.ctx.state !== 'running') return;
  const { ctx, master } = g;
  const len = Math.max(32, Math.floor(ctx.sampleRate * (0.008 + Math.random() * 0.014)));
  const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2400; f.Q.value = 1.8;
  gn.gain.value = vol;
  s.connect(f).connect(gn).connect(master); s.start(); s.onended = () => gn.disconnect();
}

function distantHowl() {
  const g = audioGraph(); if (!g || g.ctx.state !== 'running') return;
  const { ctx, master } = g;
  const t0 = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain(), p = ctx.createStereoPanner();
  o.type = 'triangle';
  o.frequency.setValueAtTime(240, t0);
  o.frequency.exponentialRampToValueAtTime(360, t0 + 0.9);
  o.frequency.exponentialRampToValueAtTime(210, t0 + 2.8);
  f.type = 'lowpass'; f.frequency.value = 650;
  gn.gain.setValueAtTime(0.0001, t0);
  gn.gain.linearRampToValueAtTime(0.045, t0 + 0.7);
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.0);
  p.pan.value = Math.random() * 1.4 - 0.7;
  o.connect(f).connect(gn).connect(p).connect(master);
  o.start(t0); o.stop(t0 + 3.1); o.onended = () => p.disconnect();
}

function harmonicaNote(freq: number, duet: boolean) {
  const g = audioGraph(); if (!g || g.ctx.state !== 'running') return;
  const { ctx, master } = g;
  const t0 = ctx.currentTime;
  const playVoice = (hz: number, vol: number, pan: number) => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = 'sawtooth'; o.frequency.value = hz;
    f.type = 'bandpass'; f.frequency.value = hz * 1.6; f.Q.value = 2.4;
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.linearRampToValueAtTime(vol, t0 + 0.08);
    gn.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.75);
    p.pan.value = pan;
    o.connect(f).connect(gn).connect(p).connect(master);
    o.start(t0); o.stop(t0 + 0.8); o.onended = () => p.disconnect();
  };
  playVoice(freq, 0.055, duet ? -0.3 : 0);
  if (duet) playVoice(freq * 1.25, 0.045, 0.3);   // второй голос в терцию
}

/** Вызывать каждый кадр из Soundscape */
// баян во сне 163: вальс на три счёта, бас и два голоса язычков
const WALTZ = [392, 493.9, 587.3, 523.3, 493.9, 440, 392, 440, 493.9, 440, 392, 329.6, 349.2, 440, 523.3, 493.9, 440, 392, 370, 392, 440, 392, 392, 392], BASS = [196, 130.8, 196, 164.8, 174.6, 130.8, 146.8, 196];
let reedAcc = 0, reedStep = 0;
function reed(freq: number, len: number, vol: number) {
  const g = audioGraph(); if (!g || g.ctx.state !== 'running') return; const { ctx, master } = g, t = ctx.currentTime, gn = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1500; gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + 0.06); gn.gain.setValueAtTime(vol, t + len * 0.7); gn.gain.linearRampToValueAtTime(0.0001, t + len); f.connect(gn).connect(master);
  for (const d of [-5, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + len + 0.02); if (d > 0) o.onended = () => gn.disconnect(); }
}
export function updateCampAudio(dt: number, nearDist: number, resting: boolean, harmonicaCount: number, bayan = 99) {
  if (bayan < 34 && (reedAcc -= dt) <= 0) { reedAcc = 0.42; const v = 0.028 * (1 - bayan / 34), i = reedStep++ % WALTZ.length; reed(WALTZ[i], 0.46, v); if (i % 3 === 0) reed(BASS[i / 3], 0.4, v * 0.9); else reed(BASS[Math.floor(i / 3)] * 1.5, 0.18, v * 0.5); }
  if (nearDist < 16) {
    const prox = Math.max(0, 1 - nearDist / 16);
    crackleAcc += dt * (4 + prox * 10);
    if (crackleAcc >= 1) {
      crackleAcc -= 1;
      cracklePop((0.04 + Math.random() * 0.07) * prox * (resting ? 1.25 : 0.85));
    }
  }
  if (resting) {
    if ((howlT -= dt) <= 0) { howlT = 22 + Math.random() * 18; distantHowl(); }
  }
  if (harmonicaCount > 0 && nearDist < 18) {
    if ((harmAcc -= dt) <= 0) {
      harmAcc = 0.72;
      harmonicaNote(RIFF[harmStep++ % RIFF.length], harmonicaCount >= 2);
    }
  }
}
