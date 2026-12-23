// Посидеть: ближайший свободный стул под E, и пианино — две октавы с клавиатуры или мышью. Сервер — apps/server/src/Chairs.ts
import { useEffect, useRef, useState } from 'react';
import { BAR_GUESTS, CHAIRS, PS, floorAt, levelAt, type Chair } from '@db/shared';
import { net } from './net';
import { audioGraph } from './sfx';
import { markPanel, release, relock } from './input';
import { useUI } from './store';
import { chosen, source } from './target';

/** Стулья из готовых моделей: их расставляют разные сцены, поэтому место запоминает сам Inst */
const MODEL: Record<string, [number, number[]]> = { SchoolChair_01: [0.46, [0]], ArmChair_01: [0.42, [0]], sofa_02: [0.44, [-0.5, 0.5]], metal_stool_01: [0.6, [0]] };
const extra = new Map<string, Chair[]>();
export function chairsFrom(name: string, list: readonly (readonly (number | undefined)[])[]) {
  const m = MODEL[name]; if (!m) return () => {}; const key = `${name}${list[0]}${list.length}`;
  extra.set(key, list.flatMap(([x, z, r = 0, k = 1, y = 0]) => m[1].map(d => ({ x: x! + Math.cos(r!) * d, z: z! - Math.sin(r!) * d, yaw: r!, h: m[0] * k!, y: y! }))).filter(c => ![...CHAIRS, ...BAR_GUESTS].some(q => Math.hypot(q.x - c.x, q.z - c.z) < 0.3)));
  return () => { extra.delete(key); };
}
const TIHON = [499.3, -341.9];
export const nearChair = () => chosen<Chair>('chair');
source('chair', () => { const c = net.vitals.state === PS.Ok && !net.sits[net.id] ? closestChair() : null; return c ? [{ x: c.x, z: c.z, d: Math.hypot(c.x - net.me.x, c.z - net.me.z), v: c }] : []; });
function closestChair(): Chair | null {
  const me = net.me, y = me.y - floorAt(me.x, me.z); let best: Chair | null = null, bd = 1.05; const lv = levelAt(me.x);
  for (const l of [CHAIRS, ...extra.values()]) for (const c of l) { const dx = c.x - me.x, dz = c.z - me.z; if (Math.abs(dx) > 1.2 || Math.abs(dz) > 1.2) continue; const d = Math.hypot(dx, dz); if (d < bd && levelAt(c.x) === lv && Math.abs((c.y ?? 0) - y) < 1 && Math.hypot(c.x - TIHON[0], c.z - TIHON[1]) > 0.3 && !Object.values(net.sits).some(s => Math.hypot(s[0] - c.x, s[2] - c.z) < 0.4)) { bd = d; best = c; } }
  return best;
}
export const sitDown = (c: Chair) => net.room.send('sit', { x: c.x, z: c.z, y: c.y ?? 0, h: c.h, yaw: c.yaw });
export const standUp = () => net.room.send('sit', { off: true });

/** Струна: молоточек, четыре обертона, затухание тем короче, чем выше нота */
export function pianoNote(n: number, dist = 0, pan = 0) {
  const g = audioGraph(); if (!g || g.ctx.state !== 'running' || dist > 45) return; const { ctx, master } = g, t = ctx.currentTime, f = 440 * 2 ** ((n - 69) / 12), out = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), len = Math.max(0.7, 3.2 - (n - 48) * 0.04), v = 0.34 / (1 + dist * 0.16);
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2), t + len * 0.7); p.pan.value = pan; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(v, t + 0.004); out.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.25); out.gain.exponentialRampToValueAtTime(0.0005, t + len);
  for (const [k, a, d] of [[1, 1, 0], [1, 0.6, 2.2], [2.003, 0.42, 0], [3.01, 0.2, 0], [4.03, 0.1, -3]]) { const o = ctx.createOscillator(), q = ctx.createGain(); o.type = k === 1 ? 'triangle' : 'sine'; o.frequency.value = f * k; o.detune.value = d; q.gain.value = a * 0.5; o.connect(q).connect(lp); o.start(t); o.stop(t + len + 0.05); }
  const b = ctx.createBuffer(1, 400, ctx.sampleRate), c = b.getChannelData(0); for (let i = 0; i < 400; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / 400) ** 3 * 0.25; const s = ctx.createBufferSource(); s.buffer = b; s.connect(lp); s.start(t); lp.connect(out).connect(p).connect(master); setTimeout(() => p.disconnect(), (len + 0.3) * 1000);
}

const CODES = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI'], LOW = 60;
const black = (n: number) => [1, 3, 6, 8, 10].includes(n % 12), whites = CODES.map((_, i) => LOW + i).filter(n => !black(n));
/** Клавиатура пианино на экране: появляется, когда герой сел за инструмент */
export function Piano() {
  const [on, setOn] = useState(false), [down, setDown] = useState<number[]>([]), held = useRef(new Set<string>());
  useEffect(() => { const t = setInterval(() => setOn(!!net.sits[net.id]?.[5]), 150); return () => clearInterval(t); }, []);
  useEffect(() => net.onFx(f => { if (f.k !== 'note') return; const s = net.sits[f.by]; if (f.by !== net.id || !mine.delete(f.n)) pianoNote(f.n, s ? Math.hypot(s[0] - net.me.x, s[2] - net.me.z) : 8); setDown(d => [...d, f.n]); setTimeout(() => setDown(d => d.filter((n, i) => n !== f.n || d.indexOf(n) !== i)), 180); }), []);
  useEffect(() => {
    if (!on) return; markPanel(); document.exitPointerLock?.();
    const key = (e: KeyboardEvent) => {
      if (useUI.getState().bug) return;
      const t = e.target as HTMLElement;
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA') return;
      if (e.code === 'F1') return;
      e.stopImmediatePropagation();
      if (e.type === 'keyup') { held.current.delete(e.code); return; }
      if (e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); release.modalAt = performance.now(); markPanel(); standUp(); return; }
      const i = CODES.indexOf(e.code);
      if (i < 0 || held.current.has(e.code) || e.repeat) return;
      e.preventDefault(); held.current.add(e.code); hit(LOW + i);
    };
    window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true); return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); held.current.clear(); void relock(); };
  }, [on]);
  if (!on) return null; const label = (n: number) => CODES[n - LOW].replace(/Key|Digit/, '');
  return <div className="piano" onPointerDown={e => e.stopPropagation()}>
    <div className="phead"><button className="out" onClick={() => { release.modalAt = performance.now(); markPanel(); standUp(); }}>Встать · Esc</button></div>
    <div className="pkeys">{whites.map((n, i) => <button key={n} className={`w${down.includes(n) ? ' on' : ''}`} style={{ left: `${i / whites.length * 100}%`, width: `${100 / whites.length}%` }} onPointerDown={() => hit(n)}><i>{label(n)}</i></button>)}
      {CODES.map((_, i) => LOW + i).filter(black).map(n => <button key={n} className={`b${down.includes(n) ? ' on' : ''}`} style={{ left: `${(whites.filter(w => w < n).length - 0.3) / whites.length * 100}%`, width: `${60 / whites.length}%` }} onPointerDown={() => hit(n)}><i>{label(n)}</i></button>)}</div>
  </div>;
}
/** Свои ноты звучат сразу, не дожидаясь сервера */
const mine = { m: new Map<number, number>(), add(n: number) { this.m.set(n, (this.m.get(n) ?? 0) + 1); }, delete(n: number) { const k = this.m.get(n) ?? 0; if (!k) return false; this.m.set(n, k - 1); return true; } };
function hit(n: number) { mine.add(n); pianoNote(n); net.room.send('sit', { note: n }); }
