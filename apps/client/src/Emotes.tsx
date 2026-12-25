// Эмоции: удержание H — колесо (мышь выбирает, отпустил — показал), короткое H — ответить на «пять» или повторить прошлую.
import { useEffect, useState } from 'react';
import { EMOTES, FIVE, KLOD, PS, achById } from '@db/shared';
import { net } from './net';
import { held, kb, steal } from './input';
import { sfx } from './sfx';

const HOLD = 230;
let last = 'wave', wheel: { x: number; y: number; at: number } | null = null, redraw: (() => void) | null = null;
const opened = (ach?: string) => !ach || !!net.achievements?.personal.unlocked[ach] || !!net.achievements?.world.duoUnlocked[ach];
/** Напарник рядом держит ладонь */
export function fiveNear(): string {
  for (const [id, e] of net.emotes) if (id !== net.id && e.e === 'five') { const r = net.remotes.get(id)?.view; if (r && Math.hypot(r.x - net.me.x, r.z - net.me.z) < FIVE.reach) return id; }
  const k = net.klod?.view; if (k && net.klodPose === 'five' && Math.hypot(k.x - net.me.x, k.z - net.me.z) < FIVE.reach) return KLOD.id;
  return '';
}
const show = (id: string) => { last = id; net.emote(id); };
const pick = () => { if (!wheel) return -1; const d = Math.hypot(wheel.x, wheel.y); if (d < 26) return -1; const a = Math.atan2(wheel.x, -wheel.y); return ((Math.round(a / (Math.PI * 2) * EMOTES.length) % EMOTES.length) + EMOTES.length) % EMOTES.length; };
/** Нажали H (пешком, на ногах): коротко — жест сразу, держим — колесо */
export function pressEmote() {
  if (fiveNear()) { show('five'); return; }
  const t0 = performance.now(), tick = () => {
    const down = held('KeyH'), over = net.vitals.state !== PS.Ok || !!net.panel || !!net.dlg.node;
    if (!wheel && !over && down && performance.now() - t0 > HOLD) { wheel = { x: 0, y: 0, at: performance.now() }; steal.move = (dx, dy) => { if (!wheel) return; wheel.x += dx; wheel.y += dy; const d = Math.hypot(wheel.x, wheel.y), m = 90; if (d > m) { wheel.x *= m / d; wheel.y *= m / d; } redraw?.(); }; sfx('ui'); redraw?.(); }
    if (down && !over) { requestAnimationFrame(tick); return; }
    const i = pick(), was = !!wheel; wheel = null; steal.move = null; redraw?.(); if (over) return;
    if (!was) show(last); else if (i >= 0) { if (opened(EMOTES[i].ach)) show(EMOTES[i].id); else sfx('deny'); }
  };
  tick();
}
const R0 = 78, R1 = 196, N = EMOTES.length;
const arc = (i: number, g = 0.018) => { const a = (i - 0.5) / N * Math.PI * 2 + g, b = (i + 0.5) / N * Math.PI * 2 - g, p = (r: number, t: number) => `${(Math.sin(t) * r).toFixed(1)} ${(-Math.cos(t) * r).toFixed(1)}`; return `M${p(R0, a)}A${R0} ${R0} 0 0 1 ${p(R0, b)}L${p(R1, b)}A${R1} ${R1} 0 0 0 ${p(R1, a)}Z`; };
export function EmoteWheel() {
  const [, set] = useState(0);
  useEffect(() => {
    redraw = () => set(n => n + 1);
    net.onClap = id => { const v = id === net.id ? net.me : net.remotes.get(id)?.view, d = v ? Math.hypot(v.x - net.me.x, v.z - net.me.z) : 0; setTimeout(() => sfx('punch', d, 0, 0.7, 1.7), FIVE.hitAt * 1000); };
    return () => { redraw = null; net.onClap = null; };
  }, []);
  const five = !wheel && net.vitals.state === PS.Ok ? fiveNear() : '';
  if (five && !net.emotes.has(net.id)) return <div className="fivehint"><kbd>{kb('KeyH')}</kbd> Дать «пять» — {five === KLOD.id ? KLOD.name : net.roster.get(five)?.name}</div>;
  if (!wheel) return null;
  const at = pick(), cur = EMOTES[at], ok = cur && opened(cur.ach);
  return <div className="emotes"><svg viewBox="-200 -200 400 400">
    {EMOTES.map((e, i) => { const a = i / N * Math.PI * 2, r = 140, open = opened(e.ach), w = e.name.split(' '), lines = w.length > 2 ? [w.slice(0, -1).join(' '), w[w.length - 1]] : w; return <g key={e.id} className={`${i === at ? 'on' : ''} ${open ? '' : 'shut'}`}>
      <path d={arc(i)} />{lines.map((t, k) => <text key={k} x={Math.sin(a) * r * 1.03} y={-Math.cos(a) * r + (k - (lines.length - 1) / 2) * 15 + 4}>{t}</text>)}</g>; })}
    <circle r={R0 - 8} />
  </svg><p>{!cur ? 'Мышью — выбрать, отпустить — показать' : ok ? cur.name : <>Закрыто. Заслуга<br />«{achById(cur.ach!)?.name}»</>}</p></div>;
}
