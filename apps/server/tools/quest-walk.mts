// npm run quest-walk -- [стадия] [шаг м] — обход мира ногами без врагов: игрок проходит всю поверхность змейкой,
// и после каждого шага видно, какие флаги сюжета и легенд сменились, какие задания появились и кто что сказал.
// Нужен, чтобы ловить задания, которые запускаются «просто мимо проходя», раньше своего начала или не в том месте.
// Отчёт — reports/quest-walk-<стадия>.md; в конце — кто что сказал по дороге и кто ранил ходока: для каждого флага — где он сработал впервые и ближайшее место на карте.
import { writeFileSync } from 'node:fs';
import { WorldRoom } from '../src/WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, SURF, PLACES, sideQuests, terrainAt } from '@db/shared';

WorldRoom.saveDir = null;
const stageName = process.argv[2] ?? 'hub', step = +(process.argv[3] ?? 10);
const start = (S as Record<string, number>)[stageName]; if (start === undefined) throw new Error(`нет стадии ${stageName}: ${Object.keys(S).join(', ')}`);
const r = new WorldRoom() as any, said: string[] = [];
// слышно ли реплику там, где стоит ходок (как в MissionHud: near — x, z, радиус)
r.broadcast = (t: string, m: any) => { if (t === 'fx') for (const f of m.fx ?? []) if (f.k === 'say' && f.text) { const pl = r.players?.get('a'); if (f.near && pl && Math.hypot(pl.s.x - f.near[0], pl.s.z - f.near[1]) > f.near[2]) continue; said.push(`${f.who ?? f.name ?? '?'}: ${String(f.text).slice(0, 90)}`); } };
r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
r.onJoin({ sessionId: 'a', send: () => {} }, { name: 'Ходок', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
const p = r.players.get('a');
const snap = () => {
  const out: Record<string, string> = { stage: String(r.mission.stage) };
  for (const [k, v] of Object.entries(r.mission.flags ?? {})) if (v) out[`флаг ${k}`] = String(v);
  for (const [k, v] of Object.entries(r.legends.flags ?? {})) if (v !== undefined && v !== false) out[`легенда ${k}`] = typeof v === 'object' ? JSON.stringify(v).slice(0, 40) : String(v);
  try { for (const q of sideQuests({ flags: r.mission.flags, legends: r.legends.flags })) out[`задание ${q.id}`] = q.step; } catch { /* задания без своих окон */ }
  return out;
};
const place = (x: number, z: number) => { let best = '', d = Infinity; for (const pl of PLACES as { name: string; x: number; z: number }[]) { const k = Math.hypot(pl.x - x, pl.z - z); if (k < d) { d = k; best = pl.name; } } return `${best} (${Math.round(d)} м)`; };
// сначала мир «просыпается» на месте: флаги, которые ставятся при первом тике, — не находки
p.s = { ...p.s, x: SURF.x0 + 4, z: SURF.z0 + 4, y: terrainAt(SURF.x0 + 4, SURF.z0 + 4) };
for (let t = 0; t < SERVER_HZ * 2; t++) r.update(); said.length = 0;
const heard = new Map<string, { x: number; z: number; n: number }>();
const hurts: string[] = []; let lastHp = p.hp;
let prev = snap(); const hits: { key: string; from: string; to: string; x: number; z: number; said: string[] }[] = [];
const base = { ...prev }; let row = 0;
for (let z = SURF.z0 + 4; z < SURF.z1; z += step, row++) {
  for (let i = 0; ; i++) {
    const x = row % 2 ? SURF.x1 - 4 - i * step : SURF.x0 + 4 + i * step; if (x < SURF.x0 || x > SURF.x1) break;
    p.s = { ...p.s, x, z, y: terrainAt(x, z) }; said.length = 0;
    for (let t = 0; t < Math.ceil(SERVER_HZ * 0.15); t++) r.update();
    if (p.hp < lastHp - 0.5) { const e = (r.enemies as any[]).reduce((b, e) => { const d = Math.hypot(e.x - x, e.z - z); return d < b.d ? { d, t: e.def?.name ?? '?' } : b; }, { d: Infinity, t: 'никого' }); hurts.push(`\`${x} ${z}\` −${Math.round(lastHp - p.hp)} hp, ближе всех: ${e.t} (${Math.round(e.d)} м), ${place(x, z)}`); }
    lastHp = p.hp;
    for (const l of said) { const h = heard.get(l); if (h) h.n++; else heard.set(l, { x, z, n: 1 }); }
    const now = snap();
    for (const k of new Set([...Object.keys(prev), ...Object.keys(now)])) if (prev[k] !== now[k]) hits.push({ key: k, from: prev[k] ?? '—', to: now[k] ?? '—', x, z, said: [...said] });
    prev = now;
  }
}
const md = [`# Обход мира ногами: стадия ${stageName}, шаг ${step} м`, '', `Без врагов, один игрок, змейкой по всей поверхности. Сменилось ${hits.length} раз.`, '', '| что | было → стало | где | ближайшее место | кто что сказал |', '|---|---|---|---|---|',
  ...hits.map(h => `| ${h.key} | ${h.from} → ${h.to} | \`${h.x} ${h.z}\` | ${place(h.x, h.z)} | ${h.said.slice(0, 2).join(' / ').replace(/\|/g, '/')} |`),
  '', '## Что было слышно по дороге', '', 'Реплика, услышанная далеко от того, кто говорит, — признак объявления на весь мир.', '', '| реплика | где впервые | ближайшее место | сколько раз |', '|---|---|---|---|',
  ...(hurts.length ? ['', '## Ходока ранили', '', 'Врагов в мире нет, так что любая рана — ловушка, охрана или среда.', '', ...hurts.slice(0, 40).map(h => `- ${h}`)] : []),
  ...[...heard].map(([l, h]) => `| ${l.replace(/\|/g, '/')} | \`${h.x} ${h.z}\` | ${place(h.x, h.z)} | ${h.n} |`)].join('\n');
writeFileSync(`reports/quest-walk-${stageName}.md`, md + '\n');
console.log(`reports/quest-walk-${stageName}.md: ${hits.length} смен; было флагов ${Object.keys(base).length}, стало ${Object.keys(prev).length}`);
process.exit(0);
