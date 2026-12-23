// Куда может перенести админка: все места из таблицы docs/progress.md. Ключ — название места в таблице, слово в слово.
// Проценты, заметки и «проверял владелец» страница берёт из самой таблицы, поэтому здесь только точки.
import { CAMPS, DAM, DREAM, HOTEL, T12, KUPOL, ZENIT, FORT, HALL13, HALL_LIST, PATHS, PLACES, PLATEAU, POST, ROAD, STATION, V12, V156, V163, V174, V189, VOLNA, WORLD, floorAt, levelAt, pushOut, pw } from '@db/shared';

type P = [number, number];
/** name — подпись кнопки; look — куда повернуть игрока лицом; dream — лечь в капсулу Убежища 163; y — высота настила, если точка не на земле */
export interface Spot { name: string; at: P; look?: P; dream?: boolean; y?: number }

/** Ближайшая к месту точка дороги: там свободно и видно место целиком */
function byRoad(x: number, z: number): P {
  let best: P = [x, z], bd = Infinity;
  for (const line of [...PATHS, ROAD as unknown as P[]]) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = [px, pz]; }
  }
  return best;
}
/** Места, где у дороги стоять неудобно: дверь, ворота, середина посёлка */
const OWN: Record<string, Spot[]> = {
  hills: [{ name: 'К месту', at: [470, 98] }],
  arsenal: [{ name: 'К воротам', at: [FORT.gate.x + 8, FORT.gate.z], look: [FORT.x, FORT.z] }],
  volna: [{ name: 'К студии', at: [VOLNA.studio[0], VOLNA.studio[1] + 6.4], look: VOLNA.studio }],
  elevator: [{ name: 'К воротам', at: [POST.gate.x - 7, POST.gate.z], look: [776, 344] }],   // внутрь без пропуска всё равно выставят
  school1: [{ name: 'К месту', at: [586, 238], look: [620, 230] }],
  vault12: [{ name: 'К порталу', at: [V12.surfaceOut[0], V12.surfaceOut[1]], look: [1244, -172] }],
  zavtra: [{ name: 'К вратам', at: byRoad(1446, 350), look: [1446, 350] }],
};
const vault = (inside: P, outside: P): Spot[] => [{ name: 'Внутрь', at: inside }, { name: 'Ко входу', at: outside }];

export const SPOTS_OF: Record<string, Spot[]> = {
  'Убежище 67': [{ name: 'Уровень 1', at: [0, -2] }, { name: 'Уровень 2', at: [161, 0] }, { name: 'Уровень 3', at: [92.6, 5.6] }, { name: 'Водоочистка', at: [88, 20.4] }],
  'Ржавый Брод': [{ name: 'На мост', at: [500, -273], look: [500, -300] }],
  ...Object.fromEntries(PLACES.map(p => [p.name, OWN[p.id] ?? [{ name: 'К месту', at: byRoad(p.x, p.z), look: [p.x, p.z] as P }]])),
  'База «Атом-Ойл»': [{ name: 'К месту', at: byRoad(STATION.x, STATION.z), look: [STATION.x, STATION.z] }],
  'Лагеря рейдеров и раскопки у дорог': CAMPS.map((c, i) => ({ name: `${c.kind === 'nest' ? 'Логово' : 'Лагерь'} ${i + 1}`, at: byRoad(c.x, c.z), look: [c.x, c.z] as P })),
  '«Прогресс»: улицы': [{ name: 'Аллея у Арки', at: pw(0, PLATEAU.wall.z1 - 6), look: pw(0, PLATEAU.prospect.z) }, { name: 'Проспект', at: pw(0, PLATEAU.prospect.z + 14), look: pw(0, PLATEAU.spire.z) }, { name: 'Сто первый километр', at: pw(PLATEAU.arriveSerp[0] + 4, PLATEAU.road.z), look: pw(0, PLATEAU.road.z) }],
  '«Прогресс»: залы': HALL_LIST.map(h => ({ name: h.name.replace('Казино ', '').replace('Театр ', '').replace('Бар ', ''), at: [h.cx, h.z1 - 3.6] as P, look: [h.cx, 0] as P })),
  'Убежище 156': vault(V156.gateIn, V156.surfaceDoor),
  'Убежище 163': vault(V163.inside, V163.surfaceOut),
  'Сон Убежища 163': [{ name: 'Заснуть в капсуле', at: DREAM.wake[0], dream: true }],
  'Убежище 174': vault(V174.inside, V174.surfaceOut),
  'Убежище 12': [...vault(V12.inside, V12.surfaceOut), { name: 'Лаборатория', at: V12.lift2 }, { name: 'Третий ярус', at: V12.lift3 }],
  'Башня «Купол-Строй»': [{ name: 'У входа', at: KUPOL.out, look: KUPOL.door as P }, { name: 'Этаж 10', at: T12.lift as P }, { name: 'Архив', at: T12.lift22 as P }, { name: 'Леса', at: T12.start as P }, { name: 'Крыша', at: T12.roof as P }],
  'Отель «Зенит»': [{ name: 'У входа', at: ZENIT.out, look: ZENIT.door as P }, { name: 'Вестибюль', at: HOTEL.inside as P }, { name: 'Подвал', at: HOTEL.lift0 as P }, { name: 'Номер 404', at: HOTEL.inside404 as P }],
  'Плотина «Ясное»': [{ name: 'Лагерь Веры', at: [DAM.camp[0], DAM.camp[1] - 4] as P, look: DAM.gate as P }, { name: 'Гребень', at: [1460, -276] as P, y: 9 }, { name: 'Машинный зал', at: HALL13.inside as P }],
  'Убежище 189': [{ name: 'Внутрь', at: V189.metroIn }, { name: 'Ко входу', at: V189.surfaceOut }],
};

const R = 0.35;
const free = (x: number, z: number, y = floorAt(x, z)) => { const s = { x, z, y }; pushOut(s, WORLD.boxes, R); return Math.hypot(s.x - x, s.z - z) < 0.02; };
/** Свободная точка рядом с целью: сначала сама цель, потом кругами до 8 м, не переходя на другой уровень */
export function freeNear([x, z]: P, taken: P[] = [], y?: number): P {
  const ok = (a: number, b: number) => levelAt(a) === levelAt(x) && free(a, b, y) && !taken.some(t => Math.hypot(t[0] - a, t[1] - b) < 0.9);
  if (ok(x, z)) return [x, z];
  for (let r = 0.8; r <= 8; r += 0.8) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, q: P = [x + Math.sin(a) * r, z + Math.cos(a) * r]; if (ok(...q)) return q; }
  return [x, z];
}
