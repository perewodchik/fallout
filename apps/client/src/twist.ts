// «Атомный твист» из уличного динамика: своя процедурная музыка, слышна из точки мира — громче и ярче рядом, глуше издалека.
// Пока кто-то говорит, музыка тише: слова важнее. Зовёт Volna.tsx каждый кадр.
import { look } from './input';
import { net } from './net';
import { audioGraph } from './sfx';
import { speaking } from './voice';

const SPB = 60 / 152, HEAR = 60;
const ROOT = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7], LICK = [12, 16, 19, 21, 22, 21, 19, 16];   // блюз на двенадцать тактов и ход баса
let out: GainNode | null = null, pan: StereoPannerNode | null = null, lp: BiquadFilterNode | null = null, next = 0, beat = 0;
const hz = (s: number) => 110 * Math.pow(2, s / 12);
function tone(c: AudioContext, f: number, t: number, len: number, type: OscillatorType, v: number) {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(out!); o.start(t); o.stop(t + len + 0.03);
}
let hiss: AudioBuffer | null = null;
function brush(c: AudioContext, t: number, v: number) {
  if (!hiss) { hiss = c.createBuffer(1, Math.floor(c.sampleRate * 0.07), c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; }
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = hiss; g.gain.value = v; s.connect(g).connect(out!); s.start(t);
}
/** at — играющий динамик; null — тишина */
export function updateTwist(at: { x: number; z: number } | null) {
  const a = audioGraph(), d = at ? Math.hypot(at.x - net.me.x, at.z - net.me.z) : 1e9;
  if (!a || a.ctx.state !== 'running' || !at || d > HEAR) { if (out && a) { out.gain.setTargetAtTime(0, a.ctx.currentTime, 0.15); const o = out, p = pan; setTimeout(() => { o.disconnect(); p?.disconnect(); }, 900); out = null; } return; }
  const c = a.ctx, t = c.currentTime;
  if (!out) { out = c.createGain(); out.gain.value = 0; lp = c.createBiquadFilter(); lp.type = 'lowpass'; pan = c.createStereoPanner(); out.connect(lp).connect(pan).connect(a.master); next = t + 0.05; beat = 0; }
  const now = performance.now(), talk = [...speaking.values()].some(s => s.until > now);
  out.gain.setTargetAtTime((talk ? 0.22 : 0.6) * Math.pow(1 - d / HEAR, 1.6), t, 0.12); lp!.frequency.setTargetAtTime(700 + 3600 * Math.pow(1 - d / HEAR, 2), t, 0.12);
  pan!.pan.value = d < 1 ? 0 : Math.max(-0.8, Math.min(0.8, ((at.x - net.me.x) * Math.cos(look.yaw) - (at.z - net.me.z) * Math.sin(look.yaw)) / d));
  if (next < t - 0.5) next = t + 0.05;
  while (next < t + 0.35) {
    const bar = Math.floor(beat / 4) % 12, r = ROOT[bar], i = beat % 8, sw = next + SPB * 0.62;
    tone(c, hz(r + LICK[i] - 12), next, SPB * 0.8, 'triangle', 0.16);
    if (i % 2) for (const s of [12, 16, 19]) tone(c, hz(r + s), next, 0.12, 'square', 0.022);
    if (bar % 4 !== 3 || i < 4) { tone(c, hz(r + [24, 28, 31, 33][(i + bar) % 4]), next, SPB * 0.5, 'sawtooth', 0.028); tone(c, hz(r + [31, 28, 33, 34][(i + bar) % 4]), sw, SPB * 0.35, 'sawtooth', 0.02); }
    brush(c, next, i % 2 ? 0.16 : 0.07); brush(c, sw, 0.05); next += SPB; beat++;
  }
}
