// Строительство базы: каталог деталей, сетка 2×2×2,5 м, проверка места, опора, чертежи, столкновения и путь врагов.
// Одни и те же функции считает сервер (решает, можно ли) и клиент (цвет призрака). Описание — docs/systems/building.md.
// Из world.ts берём только типы: world.ts сам подключает этот файл (построенные стены входят в WORLD.boxes).
import { terrainAt } from './ground.ts';
import { STATION, STATION_WAS, bySt } from './anchors.ts';
import { STAIRS, rampY } from './ramps.ts';
import type { Box } from './world.ts';
import type { Inv } from './items.ts';

/** Зона базы «Атом-Ойл»: северо-западный угол, клеток в стороне, предел нагрузки */
export const BASE = { name: 'База «Атом-Ойл»', x0: STATION.x + 7, z0: STATION.z - 10, size: 10, budget: 1200 };
export const CELL = 2, LEVEL = 2.5, SLAB = 0.15, WALL_T = 0.14, MAX_LV = 3;
export const BASE_CX = BASE.x0 + BASE.size, BASE_CZ = BASE.z0 + BASE.size;
/** Верстак строителя (склад компонентов), кучи завала и площадка заправки — вне сетки, их не убрать */
export const BUILDER: [number, number] = bySt(4.2, 4.2);
export const PILES: { id: string; name: string; x: number; z: number; give: Inv }[] = [
  { id: 'pile0', name: 'Завал: доски и листы', x: STATION.x + 30, z: STATION.z - 6, give: { wood: 14, steel: 6, screw: 6 } },
  { id: 'pile1', name: 'Завал: бетон и арматура', x: STATION.x + 29.5, z: STATION.z + 6, give: { concrete: 12, steel: 8 } },
  { id: 'pile2', name: 'Куча хлама', x: STATION.x + 13, z: STATION.z + 13.5, give: { cloth: 6, copper: 4, glue: 3, elec: 2, screw: 8 } },
  { id: 'pile3', name: 'Завал: доски и листы', x: STATION.x + 19, z: STATION.z - 14, give: { wood: 14, steel: 6, screw: 6 } },
];
export const PILE_HOLD = 4, PILE_BACK = 180;   // разбирать 4 с, новая куча — через 3 мин
/** Что уже лежит на складе базы в начале */
export const BASE_STOCK: Inv = { steel: 90, wood: 50, concrete: 40, screw: 60, copper: 10, cloth: 12, elec: 4, glue: 8 };

export type Mat = 'metal' | 'wood' | 'concrete';
export const MATS: Record<Mat, { name: string; res: string; hp: number }> = {
  metal: { name: 'Ржавый металл', res: 'steel', hp: 240 }, wood: { name: 'Доски', res: 'wood', hp: 140 }, concrete: { name: 'Бетон', res: 'concrete', hp: 420 },
};
export const MAT_IDS = Object.keys(MATS) as Mat[];
export type BuildCat = 'frame' | 'fence' | 'furn' | 'power' | 'plan';
export const BUILD_CATS: [BuildCat, string][] = [['frame', 'КОНСТРУКТИВ'], ['fence', 'ОБОРОНА'], ['furn', 'МЕБЕЛЬ'], ['power', 'СВЕТ И ТОК'], ['plan', 'ЧЕРТЕЖИ']];
export interface PieceDef {
  id: string; name: string; cat: BuildCat
  /** cell — клетка, edge — ребро клетки, free — мебель, sign — вывеска на стене */ kind: 'cell' | 'edge' | 'free' | 'sign'
  cost: Inv; load: number
  /** столько основного материала (сталь, доски или бетон — по выбору) */ mat?: number
  /** габарит мебели: ширина, глубина, высота */ size?: [number, number, number]
  power?: number; unique?: boolean; use?: string; note?: string
}
const D = (cat: BuildCat, kind: PieceDef['kind'], id: string, name: string, load: number, cost: Inv, o: Partial<PieceDef> = {}): PieceDef => ({ id, name, cat, kind, load, cost, ...o });
export const PIECES: Record<string, PieceDef> = Object.fromEntries([
  D('frame', 'cell', 'foundation', 'Фундамент', 4, { concrete: 3, steel: 1 }),
  D('frame', 'edge', 'wall', 'Стена', 3, { screw: 2 }, { mat: 3 }),
  D('frame', 'edge', 'door', 'Дверной проём', 3, { screw: 2 }, { mat: 2 }),
  D('frame', 'edge', 'window', 'Стена с окном', 3, { screw: 2, glue: 1 }, { mat: 3 }),
  D('frame', 'edge', 'half', 'Полустена', 2, { screw: 1 }, { mat: 2 }),
  D('frame', 'cell', 'floor', 'Перекрытие', 3, { screw: 2 }, { mat: 2, note: 'Пол этажа или плоская крыша: до двух клеток без стены под краем' }),
  D('frame', 'cell', 'roof', 'Крыша из профлиста', 2, { steel: 2, screw: 2 }, { note: 'Легче перекрытия, но ходить по ней не выйдет' }),
  D('frame', 'cell', 'stairs', 'Лестница', 3, { wood: 4, screw: 2 }, { note: 'Над лестницей нужен проём' }),
  D('fence', 'edge', 'barricade', 'Баррикада', 2, { steel: 2 }, { note: 'Ставится прямо на землю' }),
  D('fence', 'edge', 'fence', 'Сетка-рабица', 1, { steel: 1, screw: 1 }, { note: 'Ставится прямо на землю; сквозь неё стреляют' }),
  D('fence', 'free', 'block', 'Бетонный блок', 2, { concrete: 3 }, { size: [1.55, 0.65, 0.85] }),
  D('fence', 'free', 'turret', 'Пулемётная турель', 6, { steel: 6, elec: 3, copper: 2 }, { size: [0.7, 0.7, 1.3], power: -2, note: 'Стреляет сама, если хватает тока' }),
  D('fence', 'free', 'bell', 'Сигнальный колокол', 2, { steel: 3, wood: 2 }, { size: [0.5, 0.5, 2.2], unique: true, use: 'ударить в колокол: вызвать налёт', note: 'Созывает налёт — проверка обороны за награду' }),
  D('furn', 'free', 'bed', 'Кровать', 2, { steel: 2, cloth: 3 }, { size: [1, 2, 0.55], use: 'спать здесь: своя точка возрождения', note: 'Личная точка возрождения' }),
  D('furn', 'free', 'beacon', 'Маяк банды', 3, { steel: 4, elec: 2, copper: 2 }, { size: [0.7, 0.7, 3.3], unique: true, note: 'Общая точка возрождения, один на базу' }),
  D('furn', 'free', 'chest', 'Сундук банды', 2, { steel: 3, screw: 2 }, { size: [0.75, 0.45, 0.65], use: 'склад базы', note: 'Склад компонентов под рукой' }),
  D('furn', 'free', 'bench', 'Верстак', 3, { wood: 4, steel: 2, screw: 3 }, { size: [1.6, 0.7, 0.85], use: 'верстак', note: 'Моды оружия и разборка хлама' }),
  D('furn', 'free', 'table', 'Стол', 2, { wood: 3 }, { size: [1.4, 0.65, 0.83] }),
  D('furn', 'free', 'sofa', 'Диван', 2, { cloth: 4, wood: 2 }, { size: [1.85, 0.85, 0.72] }),
  D('furn', 'free', 'armchair', 'Кресло', 1, { cloth: 2, wood: 1 }, { size: [0.9, 0.85, 1.05] }),
  D('furn', 'free', 'chair', 'Стул', 1, { wood: 2 }, { size: [0.6, 0.7, 1] }),
  D('furn', 'free', 'shelf', 'Стеллаж', 1, { steel: 2, screw: 1 }, { size: [0.95, 0.6, 1.9] }),
  D('furn', 'free', 'tv', 'Телевизор', 1, { elec: 2, wood: 1 }, { size: [0.65, 0.55, 0.95] }),
  D('furn', 'free', 'plant', 'Растение в горшке', 1, { concrete: 1 }, { size: [0.7, 0.7, 0.85] }),
  D('furn', 'free', 'campfire', 'Костёр', 2, { wood: 4, concrete: 2 }, { size: [1.3, 1.3, 0.5], use: 'привал и готовка', note: 'Постоянный костёр базы: лечение, жарка, отдых' }),
  D('power', 'free', 'generator', 'Генератор', 3, { steel: 5, copper: 3, elec: 1 }, { size: [0.85, 0.6, 0.6], power: 10 }),
  D('power', 'free', 'lamp', 'Торшер', 1, { copper: 1, glue: 1, steel: 1 }, { size: [0.4, 0.4, 1.7], power: -1 }),
  D('power', 'sign', 'neon', 'Неоновая вывеска', 1, { copper: 2, glue: 2, elec: 1 }, { power: -1, use: 'сменить надпись', note: 'Вешается на стену; свой текст до 12 букв' }),
  D('power', 'free', 'radio', 'Радиола', 1, { elec: 2, wood: 1 }, { size: [0.7, 0.45, 0.95], power: -1 }),
].map(d => [d.id, d]));
export const pieceCost = (d: PieceDef, m: Mat): Inv => d.mat ? { ...d.cost, [MATS[m].res]: (d.cost[MATS[m].res] ?? 0) + d.mat } : d.cost;
export const pieceHp = (d: PieceDef, m: Mat) => d.id === 'foundation' ? 900 : d.mat ? MATS[m].hp : d.kind === 'free' ? 120 : 110;

/** Деталь. Клетка/ребро: gx, gz, lv (dir 0 — северное ребро клетки, 1 — западное). Мебель и вывески: x, z в мире, lv — этаж, rot — радианы */
/** Краски базы: 0 — без краски. Краска ложится поверх материала: ржавчина и щербины остаются видны */
export const PAINTS: [name: string, hex: string][] = [['без краски', '#ffffff'], ['синяя, как пижама', '#5f8fd0'], ['жёлтая дорожная', '#f0c040'], ['красная «Атом-Ойл»', '#d8553c'], ['мятная', '#8fd0b0'], ['кремовая', '#f2e2bc'], ['песочная', '#cfa870'], ['тёмная', '#6a6a70']];
export interface Piece { /** номер краски в PAINTS */ c?: number; id: number; t: string; m: Mat; gx: number; gz: number; lv: number; dir: number; x: number; z: number; rot: number; hp: number; by?: string; text?: string }
export type NewPiece = Omit<Piece, 'id' | 'hp' | 'by' | 'c'>;
export const isSlab = (t: string) => t === 'foundation' || t === 'floor' || t === 'roof';
const WALLS = ['wall', 'door', 'window', 'half'];
/** Высота пола этажа: 0-й — верх фундамента */
export const levelY = (lv: number) => SLAB + lv * LEVEL;
export const cellCenter = (gx: number, gz: number): [number, number] => [BASE.x0 + (gx + 0.5) * CELL, BASE.z0 + (gz + 0.5) * CELL];
export const cellAt = (x: number, z: number): [number, number] => [Math.floor((x - BASE.x0) / CELL), Math.floor((z - BASE.z0) / CELL)];
export const inZone = (x: number, z: number, m = 0) => x > BASE.x0 - m && z > BASE.z0 - m && x < BASE.x0 + BASE.size * CELL + m && z < BASE.z0 + BASE.size * CELL + m;
const cellIn = (gx: number, gz: number) => gx >= 0 && gz >= 0 && gx < BASE.size && gz < BASE.size;

/** Ключ места: в одном месте — одна деталь. Пол, крыша и фундамент делят место «плита» */
export function slotKey(p: NewPiece): string { const k = PIECES[p.t].kind; return k === 'edge' ? `e${p.gx},${p.gz},${p.dir},${p.lv}` : k === 'cell' ? `c${p.gx},${p.gz},${p.lv}:${isSlab(p.t) ? 'slab' : p.t}` : ''; }
/** Быстрый поиск деталей по месту */
export class Grid {
  map = new Map<string, Piece>(); list: Piece[];
  constructor(list: Iterable<Piece>) { this.list = [...list]; for (const p of this.list) { const k = slotKey(p); if (k) this.map.set(k, p); } }
  slab(gx: number, gz: number, lv: number) { return this.map.get(`c${gx},${gz},${lv}:slab`); }
  edge(gx: number, gz: number, dir: number, lv: number) { return this.map.get(`e${gx},${gz},${dir},${lv}`); }
  stairs(gx: number, gz: number, lv: number) { return this.map.get(`c${gx},${gz},${lv}:stairs`); }
}
const edgeCells = (gx: number, gz: number, dir: number): [number, number][] => dir === 0 ? [[gx, gz], [gx, gz - 1]] : [[gx, gz], [gx - 1, gz]];
const cellEdges = (gx: number, gz: number): [number, number, number][] => [[gx, gz, 0], [gx, gz + 1, 0], [gx, gz, 1], [gx + 1, gz, 1]];
const walkable = (p?: Piece) => p && p.t !== 'roof' ? p : undefined;

/** Опора детали: 3 — прочно, 1 — на пределе, 0 — держаться не за что. sup — уже посчитанные опоры */
function supportFor(p: NewPiece, g: Grid, sup: Map<number, number>): number {
  const s = (q?: Piece) => q ? sup.get(q.id) ?? 0 : 0, d = PIECES[p.t];
  if (p.t === 'foundation') return p.lv === 0 ? 3 : 0;
  if (d.kind === 'edge') {
    if (p.lv === 0 && !WALLS.includes(p.t)) return 3;
    const below = g.edge(p.gx, p.gz, p.dir, p.lv - 1);
    return Math.max(...edgeCells(p.gx, p.gz, p.dir).map(([x, z]) => s(walkable(g.slab(x, z, p.lv)))), below && below.t !== 'half' && WALLS.includes(below.t) ? s(below) : 0);
  }
  if (p.t === 'stairs') return s(walkable(g.slab(p.gx, p.gz, p.lv)));
  if (p.t === 'floor' || p.t === 'roof') {
    let best = 0;
    for (const [x, z, dir] of cellEdges(p.gx, p.gz)) { const w = g.edge(x, z, dir, p.lv - 1); if (w && w.t !== 'half' && WALLS.includes(w.t)) best = Math.max(best, s(w)); }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) best = Math.max(best, s(walkable(g.slab(p.gx + dx, p.gz + dz, p.lv))) - 1);
    return best;
  }
  if (d.kind === 'sign') return signWall(p, g) ? 3 : 0;
  return p.lv === 0 || walkable(g.slab(...cellAt(p.x, p.z), p.lv)) ? 3 : 0;
}
/** Опора всех деталей — волной от земли */
export function supports(g: Grid): Map<number, number> {
  const sup = new Map<number, number>(), frame = g.list.filter(p => PIECES[p.t].kind === 'cell' || PIECES[p.t].kind === 'edge');
  for (let i = 0; i < 30; i++) { let ch = false; for (const p of frame) { const v = supportFor(p, g, sup); if (v > (sup.get(p.id) ?? 0)) { sup.set(p.id, v); ch = true; } } if (!ch) break; }
  for (const p of g.list) if (!frame.includes(p)) sup.set(p.id, supportFor(p, g, sup));
  return sup;
}
/** Стена, на которой висит вывеска */
function signWall(p: { x: number; z: number; lv: number }, g: Grid): Piece | undefined {
  const [gx, gz] = cellAt(p.x, p.z), [cx, cz] = cellCenter(gx, gz);
  for (const [x, z, dir] of cellEdges(gx, gz)) { const w = g.edge(x, z, dir, p.lv); if (!w || w.t !== 'wall' && w.t !== 'door') continue;
    const wx = BASE.x0 + x * CELL, wz = BASE.z0 + z * CELL; if (dir === 0 ? Math.abs(p.z - wz) < 0.3 && Math.abs(p.x - cx) < 0.6 : Math.abs(p.x - wx) < 0.3 && Math.abs(p.z - cz) < 0.6) return w; }
}

// ——— столкновения ———
/** Коробки детали: y — низ, h — верх. У мебели — по осям мира (поворот округлён до 90°) */
export function pieceBoxes(p: NewPiece & { id?: number }): Box[] {
  const d = PIECES[p.t], out: Box[] = [], y0 = p.lv === 0 ? 0 : levelY(p.lv), pid = p.id;
  const add = (x: number, z: number, w: number, dd: number, y: number, h: number, slab = false) => out.push({ x, z, w, d: dd, y, h, kind: 'build', pid, ...(slab ? { slab } : {}) });
  if (d.kind === 'cell') {
    const [x, z] = cellCenter(p.gx, p.gz);
    if (p.t === 'foundation') add(x, z, CELL, CELL, 0, SLAB, true);
    else if (p.t === 'floor') add(x, z, CELL, CELL, levelY(p.lv) - 0.14, levelY(p.lv), true);
    else if (p.t === 'roof') add(x, z, CELL, CELL, levelY(p.lv) - 0.1, levelY(p.lv) + 0.3);
  } else if (d.kind === 'edge') {
    const x = BASE.x0 + p.gx * CELL + (p.dir === 0 ? 1 : 0), z = BASE.z0 + p.gz * CELL + (p.dir === 0 ? 0 : 1), b = levelY(p.lv), top = b + LEVEL - 0.14;
    const part = (o: number, l: number, y: number, h: number, t = WALL_T) => p.dir === 0 ? add(x + o, z, l, t, y, h) : add(x, z + o, t, l, y, h);
    if (p.t === 'wall') part(0, CELL, y0, top);
    else if (p.t === 'half') part(0, CELL, y0, b + 1.1);
    else if (p.t === 'window') { part(0, CELL, y0, b + 0.95); part(0, CELL, b + 2, top); part(-0.8, 0.4, b + 0.95, b + 2); part(0.8, 0.4, b + 0.95, b + 2); }
    else if (p.t === 'door') { part(-0.75, 0.5, y0, top); part(0.75, 0.5, y0, top); part(0, 1, b + 2.1, top); }
    else if (p.t === 'barricade') part(0, CELL, y0, b + 1.1, 0.3);
    else if (p.t === 'fence') part(0, CELL, y0, b + 1.8, 0.06);
  } else if (d.kind === 'free') { const [w, l, h] = d.size!, turn = Math.abs(Math.sin(p.rot)) > 0.707; add(p.x, p.z, turn ? l : w, turn ? w : l, y0, (p.lv === 0 ? 0 : y0) + h); }
  return out;
}
/** Построенное: столкновения, плиты и лестницы. Обновляет world.ts setBuilt — на сервере и у клиента */
export const BUILT = { boxes: [] as Box[], stairs: [] as Piece[], rev: 0, grid: new Grid([]) };
/** Подъём лестницы под ногами: высота ступени, если она не выше колена от y */
export function stairsAt(x: number, z: number, y: number): number {
  let best = 0;
  for (const r of STAIRS) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) { const h = rampY(r, x, z); if (y >= h - 0.5) best = Math.max(best, h); }
  for (const s of BUILT.stairs) {
    const [cx, cz] = cellCenter(s.gx, s.gz), dx = x - cx, dz = z - cz, sn = Math.sin(s.rot), cs = Math.cos(s.rot);
    const u = -dx * sn - dz * cs, v = dx * cs - dz * sn; if (Math.abs(v) > 0.75 || Math.abs(u) > 1) continue;
    const h = levelY(s.lv) + LEVEL * Math.min(1, (u + 1) / 1.9); if (y >= h - 0.5) best = Math.max(best, h);
  }
  return best;
}
/** Уровень фундамента в точке: 0 или SLAB (для врагов, машин и теней) */
/** На чём стоят в этой точке: плита базы, иначе земля */
export const floorAt = (x: number, z: number) => inZone(x, z) && BUILT.grid.slab(...cellAt(x, z), 0) ? SLAB : terrainAt(x, z);
/** Где у жителя ноги: у стоящих на крыше, гребне или мосту высота записана в самом жителе (y), иначе — пол под ним */
export const dwellerFoot = (d: { y?: number }, x: number, z: number) => d.y ?? floorAt(x, z);

// ——— можно ли поставить ———
export interface Place { ok: boolean; /** держится на пределе */ weak?: boolean; why: string }
const no = (why: string): Place => ({ ok: false, why });
const hitBoxes = (a: Box[], b: Box[], gap = 0.04) => a.some(p => b.some(q => Math.abs(p.x - q.x) < (p.w + q.w) / 2 - gap && Math.abs(p.z - q.z) < (p.d + q.d) / 2 - gap && (p.y ?? 0) < q.h - gap && (q.y ?? 0) < p.h - gap));
export const usedLoad = (list: Iterable<Piece>) => { let n = 0; for (const p of list) n += PIECES[p.t].load; return n; };
export function powerOf(list: Iterable<Piece>) { let make = 0, need = 0; for (const p of list) { const w = PIECES[p.t].power ?? 0; if (w > 0) make += w; else need -= w; } return { make, need }; }
export const lacking = (cost: Inv, have: Inv[]) => Object.entries(cost).map(([r, n]) => [r, n - have.reduce((s, h) => s + (h[r] ?? 0), 0)] as [string, number]).filter(([, n]) => n > 0);

export function checkPlace(p: NewPiece, g: Grid, have?: Inv[], sup = supports(g)): Place {
  const d = PIECES[p.t]; if (!d || !MATS[p.m] || !Number.isInteger(p.lv) || p.lv < 0 || p.lv > MAX_LV) return no('Выше строить нельзя');
  if (d.kind === 'cell' && !cellIn(p.gx, p.gz)) return no('Вне базы');
  if (d.kind === 'edge' && !edgeCells(p.gx, p.gz, p.dir).some(([x, z]) => cellIn(x, z))) return no('Вне базы');
  const boxes = pieceBoxes(p);
  if (d.kind === 'free' && boxes.some(b => b.x - b.w / 2 < BASE.x0 || b.z - b.d / 2 < BASE.z0 || b.x + b.w / 2 > BASE.x0 + BASE.size * CELL || b.z + b.d / 2 > BASE.z0 + BASE.size * CELL)) return no('Вне базы');
  const k = slotKey(p); if (k && g.map.has(k)) return no('Место занято');
  if (p.t === 'floor' || p.t === 'roof') { if (p.lv === 0) return no('Перекрытие кладут на стены'); if (g.stairs(p.gx, p.gz, p.lv - 1)) return no('Над лестницей нужен проём'); }
  if (p.t === 'stairs' && g.slab(p.gx, p.gz, p.lv + 1)) return no('Над лестницей нужен проём');
  if (d.unique && g.list.some(q => q.t === p.t)) return no(`${d.name} на базе уже есть`);
  const s = supportFor(p, g, sup);
  if (s <= 0) return no(d.kind === 'sign' ? 'Вывеске нужна стена' : p.t === 'stairs' ? 'Лестнице нужен пол' : p.t === 'floor' || p.t === 'roof' ? 'Нет опоры: нужна стена под краем' : 'Нет опоры: нужен фундамент или пол');
  // мебель не стоит в стене, в другой мебели и на лестнице; стены — не сквозь мебель
  if (d.kind === 'free' || d.kind === 'edge' || p.t === 'stairs') for (const q of g.list) {
    const qd = PIECES[q.t]; if (qd.kind === 'cell' && q.t !== 'stairs') continue; if (d.kind === 'edge' && qd.kind === 'edge') continue;
    if ((q.t === 'stairs' && d.kind === 'free' || p.t === 'stairs' && qd.kind === 'free') && q.lv === p.lv) { const st = q.t === 'stairs' ? q : p, f = q.t === 'stairs' ? p : q, [cx, cz] = cellCenter(st.gx, st.gz); if (Math.abs(f.x - cx) < 1.1 && Math.abs(f.z - cz) < 1.1) return no('Мешает лестница или мебель на её месте'); continue; }
    if (q.t === 'stairs' || p.t === 'stairs') continue;
    if (hitBoxes(boxes, pieceBoxes(q))) return no(`Мешает: ${qd.name.toLowerCase()}`);
  }
  if (d.kind === 'sign' && g.list.some(q => q.t === p.t && q.lv === p.lv && Math.hypot(q.x - p.x, q.z - p.z) < 0.5)) return no('Место занято');
  if (usedLoad(g.list) + d.load > BASE.budget) return no('Предел нагрузки базы');
  if (have) { const miss = lacking(pieceCost(d, p.m), have); if (miss.length) return no('Не хватает материалов'); }
  return { ok: true, weak: s === 1, why: s === 1 ? 'Держится на пределе' : '' };
}
/** Что рухнет без опоры: после сноса или пролома */
export function unsupported(g: Grid): Piece[] { const s = supports(g); return g.list.filter(p => !s.get(p.id)); }

// ——— чертежи ———
// c — [dx, dz, деталь, этаж, поворот?], e — [dx, dz, сторона n/s/w/e, деталь, этаж], f — [метры x, z от центра первой клетки, деталь, этаж, поворот]
type Plan = { name: string; note: string; c: [number, number, string, number, number?][]; e: [number, number, string, string, number][]; f: [number, number, string, number, number][] };
const box4 = (w: number, h: number, t = 'foundation', lv = 0): Plan['c'] => Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w), t, lv]);
export const BLUEPRINTS: Record<string, Plan> = {
  shed: { name: 'Сарай-склад', note: 'Одна клетка: сундук и крыша', c: [[0, 0, 'foundation', 0], [0, 0, 'floor', 1]],
    e: [[0, 0, 'n', 'wall', 0], [0, 0, 'e', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 0, 's', 'door', 0]], f: [[0, -0.55, 'chest', 0, 0]] },
  bedroom: { name: 'Спальня на двоих', note: 'Две кровати — две точки возрождения', c: [...box4(2, 2), ...box4(2, 2, 'floor', 1)],
    e: [[0, 0, 'n', 'wall', 0], [1, 0, 'n', 'window', 0], [0, 0, 'w', 'wall', 0], [0, 1, 'w', 'window', 0], [1, 0, 'e', 'wall', 0], [1, 1, 'e', 'wall', 0], [0, 1, 's', 'door', 0], [1, 1, 's', 'window', 0]],
    f: [[-0.3, 0.15, 'bed', 0, 0], [2.3, 0.15, 'bed', 0, 0], [1, -0.6, 'plant', 0, 0]] },
  tower: { name: 'Сторожевая вышка', note: 'Два этажа, внутри лестница, наверху стрелковая площадка', c: [...box4(1, 2), [0, 0, 'floor', 1], [0, 1, 'stairs', 0, 0]],
    e: [[0, 0, 'n', 'wall', 0], [0, 0, 'e', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 1, 'e', 'wall', 0], [0, 1, 'w', 'wall', 0], [0, 1, 's', 'door', 0],
      [0, 0, 'n', 'half', 1], [0, 0, 'e', 'half', 1], [0, 0, 'w', 'half', 1], [0, 1, 'e', 'half', 1], [0, 1, 'w', 'half', 1], [0, 1, 's', 'half', 1]], f: [] },
  bar: { name: 'Бар под крышей', note: 'Столы, радиола и место для вывески', c: [...box4(3, 2), ...box4(3, 2, 'floor', 1)],
    e: [[0, 0, 'n', 'wall', 0], [1, 0, 'n', 'window', 0], [2, 0, 'n', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 1, 'w', 'window', 0], [2, 0, 'e', 'wall', 0], [2, 1, 'e', 'window', 0], [0, 1, 's', 'half', 0], [1, 1, 's', 'door', 0], [2, 1, 's', 'half', 0]],
    f: [[0.15, 1.1, 'table', 0, 0], [4.3, -0.5, 'radio', 0, 0], [4, 1.6, 'armchair', 0, Math.PI], [2, -0.55, 'shelf', 0, 0]] },
  garage: { name: 'Гараж', note: 'Навес на три стены: машина заезжает внутрь', c: [...box4(2, 3), ...box4(2, 3, 'roof', 1)],
    e: [[0, 0, 'n', 'wall', 0], [1, 0, 'n', 'wall', 0], [0, 0, 'w', 'wall', 0], [0, 1, 'w', 'window', 0], [0, 2, 'w', 'wall', 0], [1, 0, 'e', 'wall', 0], [1, 1, 'e', 'window', 0], [1, 2, 'e', 'wall', 0]], f: [] },
  fort: { name: 'Линия баррикад', note: 'Четыре баррикады в ряд, прямо на землю', c: [], e: [0, 1, 2, 3].map(i => [i, 0, 'n', 'barricade', 0] as [number, number, string, string, number]), f: [] },
};
const NEXT: Record<string, string> = { n: 'e', e: 's', s: 'w', w: 'n' };
/** Чертёж → детали: угол (gx, gz), поворот r по 90° */
export function expandPlan(id: string, gx: number, gz: number, r: number, m: Mat): NewPiece[] {
  const bp = BLUEPRINTS[id]; if (!bp) return [];
  const out: NewPiece[] = [], turn = (x: number, z: number) => { for (let i = 0; i < r; i++) [x, z] = [-z, x]; return [x, z]; }, [cx, cz] = cellCenter(gx, gz);
  const base = { m, gx: 0, gz: 0, lv: 0, dir: 0, x: 0, z: 0, rot: 0 };
  const order = [...bp.c.filter(c => c[3] === 0 && c[2] === 'foundation').map(c => ({ c })), ...[0, 1, 2].flatMap(lv => [...bp.c.filter(c => c[3] === lv && c[2] !== 'foundation').map(c => ({ c })), ...bp.e.filter(e => e[4] === lv).map(e => ({ e }))])] as { c?: Plan['c'][0]; e?: Plan['e'][0] }[];
  for (const { c, e } of order) {
    if (c) { const [x, z] = turn(c[0], c[1]); out.push({ ...base, t: c[2], gx: gx + x, gz: gz + z, lv: c[3], rot: (c[4] ?? 0) - r * Math.PI / 2 }); }
    if (e) { const [x, z] = turn(e[0], e[1]); let s = e[2]; for (let i = 0; i < r; i++) s = NEXT[s]; out.push({ ...base, t: e[3], gx: gx + x + (s === 'e' ? 1 : 0), gz: gz + z + (s === 's' ? 1 : 0), dir: s === 'n' || s === 's' ? 0 : 1, lv: e[4] }); }
  }
  for (const [fx, fz, t, lv, rot] of bp.f) { const [x, z] = turn(fx, fz); out.push({ ...base, t, x: cx + x, z: cz + z, lv, rot: rot - r * Math.PI / 2 }); }
  return out;
}
export const planCost = (list: NewPiece[]) => { const c: Inv = {}; for (const p of list) for (const [r, n] of Object.entries(pieceCost(PIECES[p.t], p.m))) c[r] = (c[r] ?? 0) + n; return c; };
/** Чертёж ставится целиком или никак: каждая деталь проверяется вместе с уже «поставленными» */
export function checkPlan(list: NewPiece[], g: Grid, have?: Inv[]): Place {
  if (!list.length) return no('Нет такого чертежа');
  const all = [...g.list]; let i = -1, weak = false;
  for (const p of list) { const r = checkPlace(p, new Grid(all)); if (!r.ok) return no(`${PIECES[p.t].name}: ${r.why.toLowerCase()}`); weak ||= !!r.weak; all.push({ ...p, id: i--, hp: 1 }); }
  if (have && lacking(planCost(list), have).length) return no('Не хватает материалов');
  return { ok: true, weak, why: '' };
}

// ——— путь врагов через базу ———
const N = BASE.size + 2;   // сетка базы и клетка земли вокруг
const BREAK = 14;          // обойти дальше 14 клеток — проще ломать стену
const idx = (gx: number, gz: number) => (gz + 1) * N + gx + 1;
let fields = new Map<number, Float32Array>(), fieldsRev = -1;
const sideEdge = (gx: number, gz: number, dx: number, dz: number): [number, number, number] => dx === 1 ? [gx + 1, gz, 1] : dx === -1 ? [gx, gz, 1] : dz === 1 ? [gx, gz + 1, 0] : [gx, gz, 0];
const blockAt = (gx: number, gz: number, dx: number, dz: number) => { const w = BUILT.grid.edge(...sideEdge(gx, gz, dx, dz), 0); return w && w.t !== 'door' ? w : undefined; };
/** Расстояния до клетки цели (со сносом стен как дорогим шагом); одно поле на клетку, пока база не изменилась */
function field(tx: number, tz: number) {
  if (fieldsRev !== BUILT.rev) { fields = new Map(); fieldsRev = BUILT.rev; }
  const key = idx(tx, tz); let f = fields.get(key); if (f) return f;
  f = new Float32Array(N * N).fill(Infinity); f[key] = 0; const open: [number, number][] = [[tx, tz]];
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (f[idx(...open[i])] < f[idx(...open[bi])]) bi = i;
    const [x, z] = open.splice(bi, 1)[0], c = f[idx(x, z)];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < -1 || nz < -1 || nx > BASE.size || nz > BASE.size) continue;
      const v = c + 1 + (blockAt(x, z, dx, dz) ? BREAK : 0), k = idx(nx, nz); if (v < f[k] - 1e-6) { f[k] = v; open.push([nx, nz]); } }
  }
  fields.set(key, f); return f;
}
const clampCell = (x: number, z: number): [number, number] => { const [a, b] = cellAt(x, z); return [Math.max(-1, Math.min(BASE.size, a)), Math.max(-1, Math.min(BASE.size, b))]; };
/** Шаг врага через базу: куда идти и какую стену ломать, если она на пути. null — база не мешает */
export function basePath(x: number, z: number, tx: number, tz: number): { to: [number, number]; wall?: Piece } | null {
  if (!BUILT.grid.map.size) return null;
  const here = inZone(x, z, CELL), there = inZone(tx, tz, CELL);
  if (!here) { // снаружи: мешает, только если прямая задевает базу
    const x0 = BASE.x0 - 1, x1 = BASE.x0 + BASE.size * CELL + 1, z0 = BASE.z0 - 1, z1 = BASE.z0 + BASE.size * CELL + 1; let a = 0, b = 1;
    for (const [o, d, lo, hi] of [[x, tx - x, x0, x1], [z, tz - z, z0, z1]]) { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return null; continue; } const p = (lo - o) / d, q = (hi - o) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); }
    if (a > b) return null; return { to: [x + (tx - x) * Math.max(a, 0.02), z + (tz - z) * Math.max(a, 0.02)] };
  }
  const [cx, cz] = clampCell(x, z), [gx, gz] = clampCell(tx, tz);
  if (cx === gx && cz === gz) return there ? { to: [tx, tz] } : null;
  const f = field(gx, gz); let best: [number, number] | null = null, bv = Infinity;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, nz = cz + dz; if (nx < -1 || nz < -1 || nx > BASE.size || nz > BASE.size) continue;
    const v = f[idx(nx, nz)] + (blockAt(cx, cz, dx, dz) ? BREAK : 0); if (v < bv - 1e-4) { bv = v; best = [dx, dz]; } }
  if (!best) return null;
  const [dx, dz] = best, wall = blockAt(cx, cz, dx, dz), [mx, mz] = cellCenter(cx, cz), side = dx ? z - mz : x - mx;
  const door = BUILT.grid.edge(...sideEdge(cx, cz, dx, dz), 0);
  if (door && Math.abs(side) > 0.12) { const back = dx ? (x - mx) * dx : (z - mz) * dz; if (back > 0.35) return { to: dx ? [mx + dx * 0.3, z] : [x, mz + dz * 0.3] }; return { to: dx ? [x, mz] : [mx, z], wall: undefined }; }   // к проёму — по центру клетки
  return { to: [mx + dx * CELL, mz + dz * CELL], wall };
}

// ——— сеть ———
/** 'base' — вся база (full) или изменения; stock — склад; turret — какие турели без тока */
export interface MsgBase { rev: number; full?: boolean; add?: Piece[]; del?: number[]; stock?: Inv; raid?: { left: number; t: number } | null; piles?: string[] }
/** at — где стояла заправка, когда сохраняли; нет — старое место у Холмов */
export interface BaseSave { pieces: Piece[]; stock: Inv; nextId: number; at?: [number, number] }
/** Заправка переехала — постройки едут вместе с ней: клетки те же, а у деталей вне сетки сдвигаются x и z */
export function moveBase(b: BaseSave): BaseSave {
  const [x, z] = b.at ?? [STATION_WAS.x, STATION_WAS.z], dx = STATION.x - x, dz = STATION.z - z; if (!dx && !dz) return b;
  return { ...b, at: [STATION.x, STATION.z], pieces: b.pieces.map(q => (q.x || q.z ? { ...q, x: q.x + dx, z: q.z + dz } : q)) };
}
