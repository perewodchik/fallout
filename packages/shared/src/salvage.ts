// Добыча по дороге, за которую надо поработать: остовы машин, кучи хлама, брошенные стоянки, армейские ящики — и лагеря рейдеров
// с гнёздами гулей, где общак открывается, только когда хозяев не осталось. Места считаются от дорог один раз при загрузке:
// сервер и клиент получают одно и то же. Сервер — apps/server/src/Salvage.ts, вид — apps/client/src/Salvage.tsx
import { addWild, type Box } from './world.ts';
import { terrainAt } from './ground.ts';
import { ROAD, RIVER, SURF } from './surface.ts';
import { PATHS, PAVED } from './places.ts';
import { INTERACT, type Interactable } from './mission.ts';
import { HOLES, ROCKS, TREES, POLES, SCENES, WILD_BOXES, asphaltDist, contentDist, trackDist, wildRng } from './terrain.ts';
import { S } from './stages.ts';
import type { Work } from './work.ts';

export type DigKind = 'car' | 'trash' | 'stay' | 'army' | 'camp' | 'nest';
/** Строка добычи: предмет, шанс, от и до */
type Row = [string, number, number, number];
export interface DigDef { name: string; hold: number; work: Work; /** через сколько секунд снова есть что взять */ back: number; xp: number; loot: Row[]; /** шанс, что работа привлечёт гостей, и кого */ guests?: [number, string[]] }
export const DIGS: Record<DigKind, DigDef> = {
  car: { name: 'Остов машины: снять детали', hold: 6, work: 'fix', back: 1500, xp: 8, loot: [['steel', 1, 3, 6], ['screw', 1, 4, 8], ['spring', 0.7, 1, 3], ['copper', 0.6, 1, 3], ['elec', 0.35, 1, 1], ['fuse', 0.3, 1, 1]] },
  trash: { name: 'Куча хлама: перерыть', hold: 5, work: 'dig', back: 1200, xp: 6, loot: [['wood', 0.8, 3, 7], ['plastic', 0.8, 2, 5], ['cloth', 0.6, 2, 4], ['glue', 0.4, 1, 2], ['pipe', 0.4, 1, 2], ['can', 0.5, 1, 3], ['caps', 0.5, 3, 12], ['ammo10', 0.3, 5, 10]], guests: [0.22, ['ghoul']] },
  stay: { name: 'Брошенная стоянка: обыскать рюкзак', hold: 4, work: 'dig', back: 1800, xp: 8, loot: [['ammo10', 0.7, 6, 14], ['shell12', 0.4, 3, 7], ['ammo556', 0.35, 8, 16], ['bandage', 0.6, 1, 2], ['caps', 0.8, 6, 22], ['water', 0.4, 1, 1], ['stim', 0.2, 1, 1]] },
  army: { name: 'Армейский ящик: вскрыть', hold: 8, work: 'fix', back: 2400, xp: 14, loot: [['ammo556', 0.9, 15, 30], ['ammo10', 0.7, 12, 24], ['shell12', 0.5, 5, 10], ['ammo308', 0.25, 4, 8], ['nade', 0.35, 1, 1], ['stim', 0.3, 1, 1], ['steel', 0.8, 3, 6]], guests: [0.35, ['raider', 'raider_shot']] },
  camp: { name: 'Общак лагеря: вскрыть', hold: 5, work: 'fix', back: 1500, xp: 40, loot: [['caps', 1, 30, 65], ['ammo10', 0.8, 15, 30], ['ammo556', 0.8, 15, 30], ['shell12', 0.6, 6, 12], ['steel', 1, 8, 14], ['wood', 1, 10, 18], ['concrete', 0.8, 8, 14], ['screw', 1, 8, 14], ['stim', 0.6, 1, 2], ['nade', 0.5, 1, 2]] },
  nest: { name: 'Логово гулей: перерыть лежбище', hold: 5, work: 'dig', back: 1500, xp: 30, loot: [['caps', 0.9, 12, 35], ['cloth', 1, 5, 10], ['copper', 0.8, 3, 6], ['elec', 0.6, 1, 3], ['chem', 0.6, 1, 3], ['glue', 0.6, 1, 3], ['ammo10', 0.7, 10, 20], ['radaway', 0.35, 1, 1], ['clock', 0.3, 1, 1]] },
};
export interface Dig { id: string; kind: DigKind; x: number; z: number; yaw: number; v: number }
export const digFlag = (id: string) => `dug_${id}`;
type P = [number, number];
const obst: [number, number, number][] = [...ROCKS.map(o => [o.x, o.z, Math.max(o.w, o.d) / 2] as [number, number, number]), ...TREES.map(o => [o.x, o.z, 0.5] as [number, number, number]), ...POLES.map(o => [o.x, o.z, 0.5] as [number, number, number]), ...SCENES.map(o => [o.x, o.z, Math.max(o.r, 8)] as [number, number, number]), ...HOLES.map(o => [o[0], o[1], 5] as [number, number, number])];
/** Свободная ровная площадка радиуса r */
const free = (x: number, z: number, r: number, flat: number) => {
  if (x < SURF.x0 + 25 || x > SURF.x1 - 25 || z < RIVER.z1 + 12 || z > SURF.z1 - 25 || contentDist(x, z) < r + 3 || obst.some(o => Math.hypot(o[0] - x, o[1] - z) < o[2] + r)) return false;
  const y = terrainAt(x, z); for (let i = 0; i < 8; i++) if (Math.abs(terrainAt(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r) - y) > flat) return false;
  return Math.min(asphaltDist(x, z), trackDist(x, z)) > r;
};
const LINES: P[][] = [ROAD, ...PAVED, ...PATHS];
/** Точки вдоль дорог через step метров: место, нормаль */
const along = (step: number) => LINES.flatMap(l => { const out: [number, number, number, number][] = []; let rest = step * 0.6; for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], L = Math.hypot(bx - ax, bz - az); while (rest < L) { out.push([ax + (bx - ax) * rest / L, az + (bz - az) * rest / L, -(bz - az) / L, (bx - ax) / L]); rest += step; } rest -= L; } return out; });
export const CAMPS: Dig[] = (() => {
  const r = wildRng(6711), out: Dig[] = [];
  for (const [x, z, nx, nz] of along(24)) {
    for (const s of r() < 0.5 ? [1, -1] : [-1, 1]) {
      const o = 30 + r() * 14, cx = Math.round(x + nx * o * s), cz = Math.round(z + nz * o * s);
      if (out.some(c => Math.hypot(c.x - cx, c.z - cz) < 165) || !free(cx, cz, 8, 1.1)) continue;
      out.push({ id: `camp${out.length}`, kind: out.length % 3 === 1 ? 'nest' : 'camp', x: cx, z: cz, yaw: Math.atan2(x - cx, z - cz), v: out.length }); break;
    }
    if (out.length >= 12) break;
  }
  return out;
})();
export const DIGS_AT: Dig[] = (() => {
  const r = wildRng(4077), out: Dig[] = [], KINDS: DigKind[] = ['car', 'trash', 'stay', 'car', 'trash', 'army'];
  for (const [x, z, nx, nz] of along(62)) for (const s of r() < 0.5 ? [1, -1] : [-1, 1]) {
    const o = 8 + r() * 7, cx = Math.round((x + nx * o * s) * 10) / 10, cz = Math.round((z + nz * o * s) * 10) / 10;
    if ([...out, ...CAMPS].some(c => Math.hypot(c.x - cx, c.z - cz) < (c.kind === 'camp' || c.kind === 'nest' ? 24 : 42)) || !free(cx, cz, 2.8, 0.5)) continue;
    out.push({ id: `d${out.length}`, kind: KINDS[out.length % KINDS.length], x: cx, z: cz, yaw: r() * 6.28, v: Math.floor(r() * 4) }); break;
  }
  return out;
})();
export const ALL_DIGS: Dig[] = [...DIGS_AT, ...CAMPS];
/** Точка в осях лагеря: a — вправо, b — к дороге */
export const digPoint = (d: Dig, a: number, b: number): P => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return [d.x + a * c + b * s, d.z - a * s + b * c]; };
/** Где стоит то, что вскрывают: общак и лежбище — в глубине лагеря */
export const digSpot = (d: Dig): P => d.kind === 'camp' || d.kind === 'nest' ? digPoint(d, 0, -5) : [d.x, d.z];
/** Где встать: у машины — сбоку, у остального — со стороны дороги */
const standOf = (d: Dig): P => d.kind === 'car' ? digPoint(d, 1.75, 1.2) : d.kind === 'camp' || d.kind === 'nest' ? digPoint(d, 0, -3.9) : digPoint(d, 0, d.kind === 'trash' ? 1.75 : 1.05);
const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const DIG_INTERACT: Interactable[] = ALL_DIGS.map(d => { const k = DIGS[d.kind], st = standOf(d), f = digSpot(d), face: P = d.kind === 'car' ? digPoint(d, 0, 1.2) : f; return { id: `dig_${d.id}`, name: k.name, x: st[0], z: st[1], r: 1.9, hold: k.hold, stages: ST, gone: digFlag(d.id), stand: st, face, work: k.work }; });
INTERACT.push(...DIG_INTERACT);
const box = ([x, z]: P, w: number, h: number): Box => ({ x, z, w, d: w, h: terrainAt(x, z) + h, kind: 'prop' });
export const DIG_BOXES: Box[] = ALL_DIGS.flatMap(d => d.kind === 'car' ? [-1.3, 0, 1.3].map(b => box(digPoint(d, 0, b), 1.7, 1.4)) : d.kind === 'trash' ? [box([d.x, d.z], 1.8, 1)] : d.kind === 'army' ? [box([d.x, d.z], 0.9, 0.7)] : d.kind === 'stay' ? []
  : d.kind === 'camp' ? [box(digPoint(d, 0, -5), 1, 0.8), box(digPoint(d, -4.6, -2), 2.4, 1.8), box(digPoint(d, 4.6, -2), 2.4, 1.8), box(digPoint(d, -3, 5.6), 1.2, 1.1), box(digPoint(d, 3, 5.6), 1.2, 1.1)] : [box(digPoint(d, -3.6, -2.6), 1.8, 1.3), box(digPoint(d, 3.8, -1.4), 1.6, 1.2)]);
addWild([...WILD_BOXES, ...DIG_BOXES]);
/** Кто живёт в лагерях: группы, как в Fauna.ts; возвращаются вместе с добром */
export const CAMP_WILD: { id: string; type: string; at: P[]; respawn: number }[] = CAMPS.flatMap(d => d.kind === 'nest'
  ? [{ id: d.id, type: 'ghoul', at: ([[-2, 1], [2.2, 0.4], [0, -3.2], [-3.4, 3], [3.2, 3.2]] as P[]).slice(0, 3 + d.v % 3).map(([a, b]) => digPoint(d, a, b)), respawn: DIGS.nest.back }]
  : [{ id: d.id, type: 'raider', at: [digPoint(d, -2, 1), digPoint(d, 2, 1.4)], respawn: DIGS.camp.back }, { id: d.id + '_b', type: d.v % 2 ? 'raider_rifle' : 'raider_shot', at: [digPoint(d, 1.4, -3)], respawn: DIGS.camp.back }, ...(d.v % 4 === 2 ? [{ id: d.id + '_c', type: 'raider_smg', at: [digPoint(d, -2.6, 4)], respawn: DIGS.camp.back }] : [])]);
export function rollDig(kind: DigKind, rnd = Math.random): Record<string, number> { const out: Record<string, number> = {}; for (const [id, ch, a, b] of DIGS[kind].loot) if (rnd() < ch) out[id] = a + Math.floor(rnd() * (b - a + 1)); return out; }
