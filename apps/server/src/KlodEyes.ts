// Глаза Клода: что вокруг и на что показывает игрок. «Иди к этой вышке», «проверь ту машину», «встань вон там» — всё это
// превращается в конкретный предмет или точку земли. Точку под прицелом присылает клиент вместе с фразой (chat.at).
import { RED_BARRELS, barrelsDown, STATION, DWELLERS, ES, INTERACT, PLACES, PS, VOLNA, WORLD, dwellerPosAt, floorAt, levelAt, type Interactable } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';
import type { Klod } from './Klod.ts';

export type SightKind = 'tower' | 'place' | 'car' | 'person' | 'player' | 'enemy' | 'loot' | 'use' | 'fire' | 'prop' | 'point';
/** r — на сколько подойти; big — видно издалека: м */
export interface Sight { id: string; name: string; kind: SightKind; x: number; z: number; r: number; big: number; also?: RegExp }

const ALSO: Record<string, RegExp> = { zeppelin: /дирижабл/, izdelie: /воронк|издели/, gora: /город|свалк|мусор/, klyuch: /деревн|ключ/, wheel: /колес|логов/, hmyr: /застав|шлагбаум/, zavtra: /ворот|выставк|завтра/, arsenal: /форт|крепост/, harbor: /трейлер|гаван/, s_aero: /самолет|аэродром|ангар/, s_kino: /экран|кинотеатр/, s_azs: /заправк/, s_pogost: /кладбищ|часовн|погост/, s_poezd: /поезд|вагон|состав/, s_depo: /автобаз|автобус/, s_karier: /карьер|экскаватор/, s_lager: /лагер|турбаз/, hills: /пригород|посел|холм/ };
const TOWERS = new Set(['s_ferma', 's_meteo', 'elevator']);
const LAND: Sight[] = [
  { id: 'volna', name: 'вышка «Волна»', kind: 'tower', x: VOLNA.mast[0] + 3.4, z: VOLNA.mast[1], r: 1.6, big: 900, also: /волн|радио|антенн|мачт/ },
  { id: 'volna_home', name: 'студия «Волны»', kind: 'place', x: VOLNA.studio[0], z: VOLNA.studio[1] + 5.4, r: 1.6, big: 160, also: /студи|лен[яеи]/ },
  { id: 'station', name: 'база у заправки «Атом-Ойл»', kind: 'place', x: STATION.x + 4, z: STATION.z + 1, r: 2.5, big: 300, also: /заправк|баз[аеуы]|атом/ },
  { id: 'gate', name: 'ворота Моста', kind: 'place', x: 500, z: -254, r: 3, big: 400, also: /ворот|мост/ },
  { id: 'cave', name: 'пещера у выхода из убежища', kind: 'place', x: 500, z: 152, r: 2.5, big: 200, also: /пещер|выход/ },
  ...PLACES.map(p => ({ id: p.id, name: p.name, kind: (TOWERS.has(p.id) ? 'tower' : 'place') as SightKind, x: p.x, z: p.z, r: Math.min(6, p.r * 0.3), big: 700, also: ALSO[p.id] })),
];
/** Дела, которые он может сделать руками вместо игрока: подержать, заварить, залить, включить, вскрыть. Разговоры, торговля и лестницы — сами */
export const handy = (it: Interactable) => !it.npc && !it.to && !it.shop && !it.board && !it.bench && !it.mirror && !it.lever && !it.y && (it.hold > 0 || !!it.pick || !!it.hack || it.id.startsWith('rustdoor_'));
/** Луч из камеры игрока через точку снимка (проценты слева и сверху): во что упёрся — земля или стена. Небо — 60 м в ту сторону */
export function castScreen(cam: number[], px: number, py: number): [number, number] {
  const [ox, oy, oz, qx, qy, qz, qw, fov, k] = cam, f = Math.tan(fov * Math.PI / 360), v = [(px / 50 - 1) * f * k, (1 - py / 50) * f, -1], l = Math.hypot(...v), [x, y, z] = v.map(a => a / l);
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), dx = x + qw * tx + qy * tz - qz * ty, dy = y + qw * ty + qz * tx - qx * tz, dz = z + qw * tz + qx * ty - qy * tx;
  const near = WORLD.boxes.filter(b => b.kind !== 'bound' && b.kind !== 'water' && b.h - (b.y ?? 0) > 0.3 && ((b.x - ox) * dx + (b.z - oz) * dz) > -6 && Math.abs((b.x - ox) * dz - (b.z - oz) * dx) < Math.max(b.w, b.d) + 1); let last: [number, number] = [ox, oz];
  for (let t = 2.2; t < 600; t += Math.max(0.2, t * 0.012)) {
    const X = ox + dx * t, Y = oy + dy * t, Z = oz + dz * t, g = floorAt(X, Z); if (Y <= g) return [X, Z];
    if (near.some(b => Math.abs(X - b.x) < b.w / 2 && Math.abs(Z - b.z) < b.d / 2 && Y - g < b.h && Y - g > (b.y ?? 0))) return last; last = [X, Z];
  }
  const h = Math.hypot(dx, dz) || 1; return [ox + dx / h * 60, oz + dz / h * 60];
}

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const CLASS: [RegExp, SightKind][] = [[/вышк|башн|мачт|антенн/, 'tower'], [/машин|тачк|багги|пикап|седан|автомобил/, 'car'], [/человек|мужик|тетк|женщин|парн|торгов|жител|(^|\s)(к )?(нему|ней)(\s|$)/, 'person'], [/ящик|сундук|шкаф|сумк|тумбоч|мешок|труп|тело/, 'loot'], [/костер|костр/, 'fire']];
export const POINTING = /эт(а|у|от|ой|ом|и|о)(?![а-я])|(^|\s)(т(а|у|от|ой|ом)|туда|там|вон|здесь|сюда|куда я|на что я|смотрю|показываю|прицел)(?![а-я])/;

/** Всё, что он видит и может назвать */
export function sights(r: WorldRoom, p: Player, body: Klod | null): Sight[] {
  const out: Sight[] = [], lvl = levelAt(p.s.x), add = (s: Sight, far: number) => { if (levelAt(s.x) === lvl && Math.hypot(s.x - p.s.x, s.z - p.s.z) < far) out.push(s); };
  for (const l of LAND) add(l, l.big);
  for (const c of r.garage.cars) if (!c.gone) add({ id: `car:${c.id}`, name: c.def.name, kind: 'car', x: c.s.x, z: c.s.z, r: c.def.hl + 0.7, big: 0, also: /машин/ }, 130);
  for (const e of r.enemies) if (e.state !== ES.Dead && !e.ally) add({ id: `e${e.id}`, name: e.def.name, kind: e.def.civil ? 'person' : 'enemy', x: e.x, z: e.z, r: 3, big: 0 }, 70);
  for (const o of r.players.values()) if (o !== p) add({ id: `p${o.slot + 1}`, name: o.name, kind: 'player', x: o.s.x, z: o.s.z, r: 1.8, big: 0 }, 90);
  if (r.mission?.lisa) add({ id: 'lisa', name: 'Лиза', kind: 'person', x: r.mission.lisa.s.x, z: r.mission.lisa.s.z, r: 1.8, big: 0, also: /лиз/ }, 90);
  for (const d of DWELLERS) { if (d.gone && r.mission?.knows(d.gone) || d.show && !r.mission?.knows(d.show)) continue; const at = dwellerPosAt(d, r.worldTime); add({ id: `npc:${d.id}`, name: d.name, kind: 'person', x: at.x, z: at.z, r: 1.7, big: 0 }, 55); }
  const m = r.mission; if (m) for (const it of INTERACT) if (handy(it) && it.stages.includes(m.stage) && !(it.gone && m.knows(it.gone)) && !(it.needs && !m.knows(it.needs))) add({ id: `use:${it.id}`, name: it.name, kind: 'use', x: it.x, z: it.z, r: Math.min(1.2, it.r * 0.6), big: 0 }, 45);
  if (body) for (const l of body.lootNear(45)) out.push({ id: l.id, name: l.name, kind: 'loot', x: l.x, z: l.z, r: 1.6, big: 0 });
  for (const f of r.camp.fires.values()) add({ id: `fire:${f.id}`, name: 'костёр', kind: 'fire', x: f.x, z: f.z, r: 2, big: 0 }, 80);
  for (const [i, [name, x, z]] of (p.see ?? []).entries()) add({ id: `prop:${i}`, name, kind: 'prop', x, z, r: 1.3, big: 0 }, 90);
  for (const b of RED_BARRELS) if (!barrelsDown.has(b.id) && Math.hypot(b.x - p.s.x, b.z - p.s.z) < 70 && off(p, b) < 0.8) add({ id: `rb:${b.id}`, name: 'красная бочка', kind: 'prop', x: b.x, z: b.z, r: 1.6, big: 0 }, 70);
  const at = pointOf(p); if (at) out.push({ id: 'point', name: 'точка, куда показал', kind: 'point', x: at[0], z: at[1], r: 0.8, big: 0 });
  return out;
}
/** Куда смотрит прицел: точка с клиента, а без неё — 15 м по взгляду */
export function pointOf(p: Player): [number, number] | null { if (p.aimAt) return p.aimAt; if (p.state !== PS.Ok) return null; return [p.s.x - Math.sin(p.s.yaw) * 15, p.s.z - Math.cos(p.s.yaw) * 15]; }
/** Угол между взглядом и предметом, рад */
export const off = (p: Player, s: { x: number; z: number }) => { const dx = s.x - p.s.x, dz = s.z - p.s.z, d = Math.hypot(dx, dz); return d < 0.5 ? 0 : Math.acos(Math.max(-1, Math.min(1, (-Math.sin(p.s.yaw) * dx - Math.cos(p.s.yaw) * dz) / d))); };
/** Основа слова: «генератора» → «генерато» */
const stems = (name: string) => norm(name).split(/[^а-я]+/).filter(w => w.length > 3).map(w => w.slice(0, Math.max(4, w.length - 2)));
const SMALL = new Set(['подн', 'осмо', 'вклю', 'запу', 'взят', 'подо', 'забр', 'стар', 'ящик', 'ржав']);

/** Предметы обстановки: слово во фразе → слово в имени. Цвет, если назван, должен совпасть: «синяя бочка» — не красная */
const THINGS: [RegExp, RegExp][] = [[/бочк/, /бочка/], [/ящик|короб/, /ящик|коробка/], [/стол(?!б)/, /стол/], [/стул|табурет/, /стул|табурет/], [/диван/, /диван/], [/кресл/, /кресло/], [/шин|покрыш|колес/, /покрышка|обод/], [/генератор/, /генератор/], [/канистр/, /канистра/], [/фонар|столб/, /фонарь/], [/тележк/, /тележка/],
  [/аптечк/, /аптечка/], [/тумбоч/, /тумбочка/], [/стеллаж|полк/, /стеллаж|полка/], [/баллон/, /баллон/], [/щиток|щитк/, /щиток/], [/бревн/, /бревно/], [/блок/, /блок/], [/телевизор/, /телевизор/], [/куст/, /куст/], [/камн|камен|валун/, /камень/], [/огнетуш/, /огнетушитель/], [/гидрант/, /гидрант/], [/рац/, /рация/]];
const COLORS: [RegExp, RegExp][] = [[/син|голуб/, /син/], [/красн/, /красн/], [/зелен/, /зел/], [/ржав|рыж/, /ржав/], [/черн/, /чёрн/], [/желт/, /ж[её]лт/], [/бел(ы|о|ая)/, /бел/]];
/** Назван предмет обстановки. null — не о нём речь; none — назван, но в кадре его нет: тогда решает модель по снимку, а не прицел */
export function findThing(text: string, p: Player, all: Sight[]): Sight | 'none' | null {
  const t = norm(text), th = THINGS.filter(([re]) => re.test(t)); if (!th.length) return null;
  const col = COLORS.filter(([re]) => re.test(t)), fit = all.filter(s => (s.kind === 'prop' || s.kind === 'loot' || s.kind === 'use') && th.some(([, n]) => n.test(s.name.toLowerCase())) && col.every(([, n]) => n.test(s.name.toLowerCase())));
  const rank = (s: Sight) => off(p, s) * 1.4 + Math.hypot(s.x - p.s.x, s.z - p.s.z) / 60; return fit.sort((a, b) => rank(a) - rank(b))[0] ?? 'none';
}
/** О чём речь во фразе: сначала по имени и виду, ближе к взгляду — вернее; «это», «туда» — то, что под прицелом. kinds — только такие */
export function findSight(text: string, p: Player, all: Sight[], kinds?: SightKind[]): Sight | null {
  const t = norm(text), words = t.split(/[^а-я]+/), thing = kinds ? null : findThing(t, p, all.filter(s => s.kind === 'prop')), kind = CLASS.find(([re]) => re.test(t))?.[1], list = kinds ? all.filter(s => kinds.includes(s.kind)) : all;
  const rank = (s: Sight) => off(p, s) * 1.4 + Math.hypot(s.x - p.s.x, s.z - p.s.z) / 260, best = (a: Sight[]) => a.sort((x, y) => rank(x) - rank(y))[0] ?? null;
  if (thing && thing !== 'none') return thing;
  const named = list.filter(s => s.kind !== 'point' && s.kind !== 'prop' && (s.also?.test(t) || stems(s.name).some(q => !SMALL.has(q.slice(0, 4)) && words.some(w => w.startsWith(q))))), pointing = POINTING.test(t);
  if (named.length && !(pointing && kind && named.every(s => s.kind !== kind))) return best(named);
  if (kind) { const k = best(list.filter(s => s.kind === kind)); if (k) return k; }
  if (thing === 'none' && !pointing) return null;
  if (!pointing && !/(^|\s)(дом|здани|двер|стен|окн|камн|скал|дерев|забор|крыш|столб|сара|палатк|бочк|лестниц|дорог|угл|угол|куст|холм)/.test(t)) return null;
  // «это», «туда»: предмет почти точно под прицелом, иначе — сама точка
  const at = p.aimAt, near = list.filter(s => s.kind !== 'point' && s.kind !== 'place' && (at ? Math.hypot(s.x - at[0], s.z - at[1]) < 2.6 : off(p, s) < 0.12)).sort((a, b) => at ? Math.hypot(a.x - at[0], a.z - at[1]) - Math.hypot(b.x - at[0], b.z - at[1]) : off(p, a) - off(p, b))[0];
  return near ?? list.find(s => s.kind === 'point') ?? null;
}
