// Убежище 156 «Тихий Эфир» в мире (В1): своя полоса x 1100–1400, уровень 6, три яруса.
// Ярус 1 — тайный ход (труба), архив, кабинет и радиорубка смотрителя, атриум с кафе и Доской почёта, пост охраны, шлюз с гермоворотами;
// ярус 2 — жилые блоки А/Б/В, класс, медотсек, сад, парикмахерская, клуб, спортзал, покои смотрителя; ярус 3 — реактор, мастерская, склад, техтоннель.
// Здесь всё общее для сервера и клиента: стены и мебель (столкновения), помещения для пути ИИ, точки E, жители с распорядком и их диалоги.
// Механики — apps/server/src/vaults/VaultsController.ts, вид — apps/client/src/Vault156.tsx. Дизайн — docs/vaults/vault-156.md.
// Из world.ts ничего не импортировать (он импортирует нас через places.ts): только типы.
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, NpcLook, DlgNode } from '../mission.ts';
import { S } from '../stages.ts';

const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];

/** Границы и ключевые точки */
export const V156 = {
  x0: 1100, x1: 1350,
  /** Ярусы по X: 1 — вход и атриум, 2 — жилой, 3 — технический */
  tier: (x: number) => x < 1205 ? 1 : x < 1300 ? 2 : 3,
  atrium: { x0: 1154, x1: 1182, z0: -12, z1: 12 },
  /** Куда выходят: из трубы в овраг, через вентшахту в овраг, из ниши за гермоворотами к двери на поверхности */
  ravine: [369.2, 147.8] as [number, number],
  ventOut: [365.4, 147.2] as [number, number],
  surfaceDoor: [374, 142.6] as [number, number],
  /** Куда попадают изнутри: люк → начало трубы, дверь с поверхности → шлюз */
  pipeIn: [1102.6, 0] as [number, number],
  gateIn: [1198.5, 0] as [number, number],
  /** Лестницы между ярусами: точка E → куда попадаешь */
  stairs: {
    vault_156_down1: { at: [1168, 15.2], to: [1217.4, 0] },
    vault_156_up2: { at: [1215.2, 0], to: [1168, 13.4] },
    vault_156_down2: { at: [1291.2, 0], to: [1307.6, 0] },
    vault_156_up3: { at: [1305.8, 0], to: [1289.4, 0] },
  } as Record<string, { at: [number, number]; to: [number, number] }>,
  /** Окно, в которое надо нажать кнопку под столом архива и выключатель лампы (соло — шире) */
  portraitWindow: 2.5, portraitWindowSolo: 4,
  /** Вечер новостей: только в эти часы работает тумблер эфира */
  newsFrom: '19:00', newsTo: '23:30',
  /** «Тамара зовёт» — сколько секунд Юры нет у пульта */
  yuraAway: 60,
  /** Летучие мыши в трубе при первом входе */
  bats: [[1111, 0.6], [1117, -0.5], [1124, 0.4]] as [number, number][],
  /** Где копать живую землю для Оли (овраг у люка) */
  soil: [366, 149.4] as [number, number],
};
export const in156 = (x: number) => x >= V156.x0 && x < V156.x1;
/** Потолок: атриум выше остальных помещений */
export const ceil156 = (x: number, z: number) => x > V156.atrium.x0 && x < V156.atrium.x1 && Math.abs(z) < V156.atrium.z1 ? 6.5 : x > 1308 && x < 1324 && z < -2 ? 6 : 4.4;

// ——— стены ———
const T = 0.5, H = 7;
const B = (x: number, z: number, w: number, d: number, kind: BoxKind = 'wall', h = H): Box => ({ x, z, w, d, h, kind });
/** Стена вдоль X на линии z от x0 до x1 с проёмами [центр, ширина] */
function hw(z: number, x0: number, x1: number, gaps: [number, number][] = []): Box[] {
  const out: Box[] = []; let from = x0 - T / 2;
  for (const [c0, c1] of [...gaps.map(([c, w]) => [c - w / 2, c + w / 2]).sort((a, b) => a[0] - b[0]), [x1 + T / 2, x1 + T / 2]]) { if (c0 - from > 0.05) out.push(B((from + c0) / 2, z, c0 - from, T)); from = c1; }
  return out;
}
/** Стена вдоль Z на линии x */
function vw(x: number, z0: number, z1: number, gaps: [number, number][] = []): Box[] {
  return hw(0, z0, z1, gaps).map(b => ({ ...b, x, z: b.x, w: T, d: b.w }));
}

/** Комнаты ярусов 2 и 3: id, имя, x0, x1, сторона (n — к северу от коридора), глубина. Дверь — посередине стены коридора */
export interface Room156 { id: string; name: string; x0: number; x1: number; side: 'n' | 's'; z: number; door: number }
const row = (side: 'n' | 's', z: number, list: [string, string, number, number][]): Room156[] => list.map(([id, name, x0, x1]) => ({ id, name, x0, x1, side, z, door: (x0 + x1) / 2 }));
export const ROOMS2: Room156[] = [
  ...row('n', -9, [['class', 'Класс', 1218, 1226], ['a1', 'А1 · Ремизовы', 1226, 1234], ['a2', 'А2 · Ксения', 1234, 1242], ['a3', 'А3 · Оля Ким', 1242, 1250], ['a4', 'А4 · Дед Захар', 1250, 1258],
    ['v1', 'В1 · Тамара', 1258, 1266], ['v2', 'В2 · Людочка', 1266, 1274], ['v3', 'В3 · Юра', 1274, 1282], ['gym', 'Спортзал', 1282, 1290]]),
  ...row('s', 9, [['med', 'Медотсек', 1218, 1226], ['b1', 'Б1 · Дымов', 1226, 1234], ['b3', 'Б3 · Щербак', 1234, 1242], ['b4', 'Б4 · Пестовы', 1242, 1250], ['garden', 'Сад гидропоники', 1250, 1262],
    ['salon', 'Парикмахерская', 1262, 1270], ['club', 'Клуб «Звёздочка»', 1270, 1282], ['suite', 'Покои смотрителя', 1282, 1290]]),
];
export const ROOMS3: Room156[] = [
  ...row('n', -12, [['reactor', 'Реактор', 1308, 1324]]), ...row('n', -9, [['water', 'Водоочистка', 1324, 1336]]),
  ...row('s', 9, [['shop', 'Мастерская Щербака', 1308, 1320], ['store', 'Склад и НЗ', 1320, 1332], ['tunnel', 'Техтоннель', 1332, 1344]]),
];
const DOOR = 1.8;
/** Коридор с рядами комнат: стены коридора с проёмами, перегородки, задние стены */
function wing(cx0: number, cx1: number, rooms: Room156[], ends: { w?: [number, number][]; e?: [number, number][] }): Box[] {
  const n = rooms.filter(r => r.side === 'n'), s = rooms.filter(r => r.side === 's'), out: Box[] = [];
  out.push(...hw(-2, cx0, cx1, n.map(r => [r.door, r.id === 'garden' || r.id === 'club' || r.id === 'reactor' ? 2.6 : DOOR] as [number, number])));
  out.push(...hw(2, cx0, cx1, s.map(r => [r.door, r.id === 'garden' || r.id === 'club' || r.id === 'reactor' ? 2.6 : DOOR] as [number, number])));
  out.push(...vw(cx0, -2, 2, ends.w ?? []), ...vw(cx1, -2, 2, ends.e ?? []));
  for (const list of [n, s]) {
    const xs = [...new Set(list.flatMap(r => [r.x0, r.x1]))];
    for (const x of xs) { const deep = Math.max(...list.filter(r => r.x0 === x || r.x1 === x).map(r => Math.abs(r.z))) * Math.sign(list[0].z); out.push(...(deep < 0 ? vw(x, deep, -2) : vw(x, 2, deep))); }
    for (const r of list) out.push(...hw(r.z, r.x0, r.x1));
  }
  return out;
}

const TIER1: Box[] = [
  // труба тайного хода: 31 м бетона, западный торец — люк наверх
  ...hw(-1.6, 1100, 1131), ...hw(1.6, 1100, 1131), ...vw(1100, -1.6, 1.6),
  // архив: западная стена с проходом в трубу, восточная — с портретом (проём закрывает V156_PORTRAIT_BOX)
  ...hw(-5, 1131, 1142), ...hw(5, 1131, 1142), ...vw(1131, -5, 5, [[0, 3.2]]), ...vw(1142, -5, 5, [[0, 1.6]]),
  // кабинет и радиорубка за ним (одна перегородка), дверь кабинета и радиорубки — в атриум
  ...hw(-5, 1142, 1154), ...hw(5, 1142, 1154), ...hw(11, 1142, 1154), ...vw(1142, 5, 11),
  // атриум: западная стена с дверями кабинета (z 0) и рубки (z 8), восточная — проход на пост, южная — клетка лестницы
  ...hw(-12, 1154, 1182), ...hw(12, 1154, 1182, [[1168, 6]]), ...vw(1154, -12, 12, [[0, 2.2], [8, 1.6]]), ...vw(1182, -12, 12, [[0, 3]]),
  ...vw(1165, 12, 16), ...vw(1171, 12, 16), ...hw(16, 1165, 1171),
  // пост охраны и шлюз; за гермоворотами — ниша со скелетом и выход наверх
  ...hw(-6, 1182, 1194), ...hw(6, 1182, 1194), ...vw(1194, -6, 6, [[0, 2.4]]),
  ...hw(-3, 1194, 1205), ...hw(3, 1194, 1205), ...vw(1202, -3, 3, [[0, 3.6]]), ...vw(1205, -3, 3),
];
const FURN1: Box[] = [
  // архив: стеллажи с папками вдоль стен, стол, сейф в стене, терминал
  B(1133.6, -4.4, 3.2, 0.7, 'locker', 2.4), B(1139.2, 4.4, 3.4, 0.7, 'locker', 2.4), B(1133.6, 4.4, 2.4, 0.7, 'locker', 2.4), B(1137, 3.2, 2.2, 1.0, 'desk', 0.8),
  B(1136.8, -4.65, 0.9, 0.5, 'safe', 1.4), B(1140.4, -4.4, 1.0, 0.7, 'terminal', 1.2),
  // кабинет: деревянный стол, шкаф, сейф, аквариум
  B(1148.6, -2.1, 2.8, 1.1, 'desk', 0.85), B(1143.3, -4.4, 0.8, 0.8, 'safe', 1.3), B(1153.3, -3.8, 0.8, 1.8, 'locker', 2.1), B(1146, 4.4, 2.0, 0.6, 'desk', 1.1),
  // радиорубка: стена магнитофонов, пульт «ЭФИР», приёмник под тряпкой
  B(1147, 10.5, 7, 0.6, 'tape', 2.2), B(1144.3, 7.6, 1.0, 2.6, 'console', 1.0), B(1152.6, 10.2, 1.2, 0.9, 'desk', 0.8),
  // атриум: стол совета, стойка кафе, столики, скамьи, Доска почёта, ящик доносов, колонны
  B(1168, -3.4, 4.4, 1.6, 'desk', 0.8), B(1159.5, 8.4, 4, 0.8, 'desk', 1.05), B(1163, 6.2, 1.2, 1.2, 'desk', 0.75),   // стойка кафе — не у двери радиорубки, столик — не в колонне
  B(1164.4, 8.6, 1.2, 1.2, 'desk', 0.75),
  B(1176, 6.4, 2.6, 0.5, 'bench2', 0.45), B(1160, -6.4, 2.6, 0.5, 'bench2', 0.45),
  B(1168, -11.6, 6, 0.3, 'board', 2.6), B(1176, -11.55, 0.8, 0.4, 'locker', 1.3),
  B(1161, -5, 0.9, 0.9, 'pillar'), B(1175, -5, 0.9, 0.9, 'pillar'), B(1161, 5, 0.9, 0.9, 'pillar'), B(1175, 5, 0.9, 0.9, 'pillar'),
  // пост: клетка-оружейная, стол дежурного
  B(1186, -5.5, 3.6, 0.7, 'locker', 2.2), B(1189, 3.6, 2.6, 1.0, 'desk', 0.85),
  // шлюз: душ дезактивации; ниша: скелет у стены
  B(1196, -2.6, 1.0, 0.6, 'locker', 2.2),
];
const ROOMS2_BOXES: Box[] = wing(1214, 1292, ROOMS2, {});
const FURN2: Box[] = [
  // жилые блоки: койка у задней стены, тумба; в Б4 — двухъярусная
  ...ROOMS2.filter(r => /^[abv]\d$/.test(r.id)).flatMap(r => { const zb = r.z - Math.sign(r.z) * 1.2; return [B(r.x0 + 1.4, zb, 1.0, 2.0, 'bed', r.id === 'b4' ? 1.6 : 0.6), B(r.x1 - 1.0, r.z - Math.sign(r.z) * 0.6, 0.9, 0.6, 'desk', 0.75)]; }),
  // класс: парты и доска
  B(1220.5, -5, 1.2, 0.7, 'desk', 0.75), B(1223.5, -5, 1.2, 0.7, 'desk', 0.75), B(1220.5, -7, 1.2, 0.7, 'desk', 0.75), B(1223.5, -7, 1.2, 0.7, 'desk', 0.75), B(1222, -8.6, 4, 0.3, 'board', 2.2),
  // медотсек: кушетки и кресло проверки
  B(1219.4, 7.6, 1.0, 2.0, 'bed', 0.6), B(1224.6, 7.6, 1.0, 2.0, 'bed', 0.6), B(1222, 8.4, 1.0, 1.0, 'desk', 1.2),
  // сад: грядки
  B(1253, 6.4, 1.2, 4.4, 'crate', 0.7), B(1256, 6.4, 1.2, 4.4, 'crate', 0.7), B(1259, 6.4, 1.2, 4.4, 'crate', 0.7),
  // парикмахерская: кресло и стиральные машины; клуб: ряды кресел и экран; покои: кровать и стол
  B(1264, 7.8, 1.0, 1.0, 'desk', 0.9), B(1268.8, 8.3, 1.6, 0.8, 'locker', 1.0),
  B(1273.2, 5, 3.4, 0.6, 'bench2', 0.5), B(1278.8, 5, 3.4, 0.6, 'bench2', 0.5), B(1273.2, 6.6, 3.4, 0.6, 'bench2', 0.5), B(1278.8, 6.6, 3.4, 0.6, 'bench2', 0.5),   // проход к экрану посередине
  B(1276, 8.7, 8, 0.2, 'board', 2.6),
  B(1288.6, 7.8, 1.4, 2.0, 'bed', 0.6), B(1284.2, 8.2, 1.8, 0.9, 'desk', 0.8),
  // спортзал: тренажёры
  B(1284.5, -7, 1.2, 1.8, 'frame', 1.6), B(1288, -7, 1.2, 1.8, 'frame', 1.6),
];
const ROOMS3_BOXES: Box[] = wing(1305, 1345, ROOMS3, {});
const FURN3: Box[] = [
  B(1316, -7.5, 3.4, 3.4, 'reactor', 6), B(1310, -10.6, 1.4, 1.4, 'terminal', 1.2), B(1322, -10.6, 1.6, 1.6, 'tank', 4),
  B(1328, -6.5, 2.0, 2.0, 'tank', 3.4), B(1332.5, -6.5, 2.0, 2.0, 'tank', 3.4),
  B(1313, 8.2, 3.4, 1.0, 'desk', 0.95), B(1309, 7, 0.8, 1.8, 'locker', 2.0),
  B(1322.5, 8.3, 3, 0.8, 'locker', 2.4), B(1327.5, 8.3, 3, 0.8, 'locker', 2.4), B(1330.8, 4.2, 0.8, 1.6, 'crate', 1.2),
  B(1340, 8.4, 1.4, 0.4, 'vent', 1.8),
];
/** Неподвижные стены и мебель Убежища 156 */
/** Обжитость: шкаф и столик в каждом жилом блоке, кадки в атриуме и коридоре, бочки и ящики внизу. Проход от двери к койке и к точкам E свободен */
export const LIVING156 = ROOMS2.filter(r => /^[abv]\d$/.test(r.id));
const PROPS: Box[] = [
  ...LIVING156.flatMap(r => { const sg = r.side === 'n' ? -1 : 1; return [B(r.x1 - 0.45, sg * 3.6, 0.6, 1.6, 'locker', 2.0), B(r.x0 + 1.3, sg * 4.0, 1.0, 1.0, 'desk', 0.75)]; }),
  // атриум: кадки с фикусами по углам (в коридоре кадки — только вид: жители и враги ходят по прямой и цеплялись бы за них)
  ...([[1157, -11.1], [1180.4, -11.1], [1180.4, 11.1], [1156.6, 5.2]] as [number, number][]).map(([x, z]) => B(x, z, 0.7, 0.7, 'tub', 0.9)),
  // технический ярус: бочки в техтоннеле, ящики на складе, верстак с тисками уже есть — стеллаж инструмента у стены мастерской
  B(1334, 8.1, 0.8, 0.8, 'barrel', 1.0), B(1335, 8.1, 0.8, 0.8, 'barrel', 1.0), B(1334.5, 7.2, 0.8, 0.8, 'barrel', 1.0),
  B(1323.5, 4.2, 1.0, 1.0, 'crate', 0.9), B(1323.5, 4.2, 0.8, 0.8, 'crate', 1.6), B(1328.6, 4.2, 1.2, 1.0, 'crate', 0.7),
  B(1317.6, 8.5, 2.4, 0.4, 'locker', 2.2),
  // класс: стол учителя Пыжова у доски
  B(1224.8, -7.9, 1.0, 0.6, 'desk', 0.8),
];
export const V156_BOXES: Box[] = [...TIER1, ...FURN1, ...ROOMS2_BOXES, ...FURN2, ...ROOMS3_BOXES, ...FURN3, ...PROPS];
/** Поворотный портрет первого смотрителя: закрыт, пока засов в архиве не снят */
export const V156_PORTRAIT_BOX: Box = B(1142, 0, 0.5, 1.6, 'door', 3);
/** Гермоворота «156» изнутри шлюза */
export const V156_GATE_BOX: Box = B(1202, 0, 0.6, 3.6, 'door', 4.2);

/** Помещения для пути ИИ: коридоры и атриум — общее пространство (хаб) */
export const V156_REGIONS: { id: string; x0: number; x1: number; z0: number; z1: number; door?: [number, number]; out?: [number, number]; in?: string }[] = [
  { id: 'v156_pipe', x0: 1100, x1: 1131, z0: -1.6, z1: 1.6, door: [1131, 0], out: [1, 0], in: 'v156_archive' },
  { id: 'v156_archive', x0: 1131, x1: 1142, z0: -5, z1: 5, door: [1142, 0], out: [1, 0], in: 'v156_office' },
  { id: 'v156_office', x0: 1142, x1: 1154, z0: -5, z1: 5, door: [1154, 0], out: [1, 0] },
  { id: 'v156_radio', x0: 1142, x1: 1154, z0: 5, z1: 11, door: [1154, 8], out: [1, 0] },
  { id: 'v156_cage', x0: 1165, x1: 1171, z0: 12, z1: 16, door: [1168, 12], out: [0, -1] },
  { id: 'v156_post', x0: 1182, x1: 1194, z0: -6, z1: 6, door: [1182, 0], out: [-1, 0] },
  { id: 'v156_airlock', x0: 1194, x1: 1202, z0: -3, z1: 3, door: [1194, 0], out: [-1, 0], in: 'v156_post' },
  ...[...ROOMS2, ...ROOMS3].map(r => ({ id: `v156_${r.id}`, x0: r.x0, x1: r.x1, z0: r.side === 'n' ? r.z : 2, z1: r.side === 'n' ? -2 : r.z, door: [r.door, r.side === 'n' ? -2 : 2] as [number, number], out: [0, r.side === 'n' ? 1 : -1] as [number, number] })),
];

// ——— точки E (id vault_156_* — их перехватывает Towns и отдаёт VaultsController.onInteract) ———
const P = (id: string, name: string, x: number, z: number, r = 1.6, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const V156_INTERACT: Interactable[] = [
  // ярус 1
  P('vault_156_pipe_hatch', 'Люк наверх, в овраг', 1101.2, 0, 1.6, 0.8),
  P('vault_156_archive_button', 'Кнопка под столом архива', 1137, 2.3, 1.2),
  P('vault_156_archive_lamp', 'Выключатель зелёной лампы', 1133, -3.6, 1.2),
  P('vault_156_portrait', 'Портрет первого смотрителя', 1143.2, 0, 1.4),
  P('vault_156_t_archive', 'Терминал архива', 1140.4, -3.5, 1.4),
  P('vault_156_s_archive', 'Сейф «Купол-Строя» в стене', 1136.8, -4, 1.3),
  P('vault_156_t_overseer', 'Терминал смотрителя', 1149.6, -1.0, 1.4),
  P('vault_156_s_overseer', 'Сейф смотрителя', 1143.6, -3.6, 1.3),
  P('vault_156_t_radio', 'Пульт «Голоса Поверхности»', 1145.2, 6.8, 1.3),
  P('vault_156_c_reel', 'Ящик бобин', 1148.6, 9.6, 1.2),
  P('vault_156_receiver', 'Приёмник под тряпкой', 1152.4, 9.4, 1.2),
  P('vault_156_toggle', 'Тумблер эфира атриума', 1145.2, 9.0, 1.1),
  P('vault_156_board', 'Доска почёта (три пустые рамки)', 1168, -10.8, 2.2),
  P('vault_156_c_denounce', 'Ящик «Сигнал смотрителю»', 1176, -10.8, 1.2),
  P('vault_156_c_fridge', 'Холодильник кафе', 1155.2, 10.8, 1.2),
  P('v156c_council', 'Созвать совет (улики на стол)', 1168, -1.9, 2.4, 0, { npc: 'v156_council', needs: 'v156_evidence' }),
  P('vault_156_down1', 'Лестница вниз · жилой ярус', V156.stairs.vault_156_down1.at[0], V156.stairs.vault_156_down1.at[1], 1.6),
  P('vault_156_c_armory', 'Клетка-оружейная', 1186, -4.6, 1.3),
  P('vault_156_gate', 'Пульт гермоворот «156»', 1200.6, -1.6, 1.4),
  P('vault_156_exit', 'Наверх, к двери на поверхности', 1204, 0, 1.4),
  // ярус 2
  P('vault_156_up2', 'Лестница вверх · атриум', V156.stairs.vault_156_up2.at[0], V156.stairs.vault_156_up2.at[1], 1.6),
  P('vault_156_down2', 'Лестница вниз · технический ярус', V156.stairs.vault_156_down2.at[0], V156.stairs.vault_156_down2.at[1], 1.6),
  P('vault_156_c_class_desk', 'Стол учителя Пыжова', 1224.8, -7.1, 1.2),
  P('vault_156_c_zahar_chest', 'Коробка значков деда Захара', 1256.4, -7.8, 1.2),
  P('vault_156_c_tamara_stash', 'Мешок с мукой', 1264.4, -7.8, 1.2),
  P('vault_156_mirror', 'Зеркало парикмахерской (сменить причёску)', 1264, 6.6, 1.4, 0, { mirror: true }),
  // ярус 3
  P('vault_156_up3', 'Лестница вверх · жилой ярус', V156.stairs.vault_156_up3.at[0], V156.stairs.vault_156_up3.at[1], 1.6),
  P('vault_156_c_workshop', 'Шкафчик Щербака', 1309.6, 5.6, 1.2),
  P('vault_156_c_nz_store', 'Кладовая «НЗ смотрителя»', 1325, 7.4, 1.4),
  P('vault_156_vent', 'Вентшахта с решёткой в овраг', 1340, 7.6, 1.4, 1.5),
  // поверхность: живая земля для сада
  P('vault_156_soil', 'Набрать живой земли в мешок', V156.soil[0], V156.soil[1], 1.8, 2),
];
/** Точка E → контейнер / терминал / сейф В0 */
export const V156_LINKS: Record<string, { container?: string; terminal?: string; safe?: string }> = {
  vault_156_t_archive: { terminal: 'term_156_archive' }, vault_156_t_overseer: { terminal: 'term_156_overseer' }, vault_156_t_radio: { terminal: 'term_156_radio' },
  vault_156_s_archive: { safe: 'safe_156_archive' }, vault_156_s_overseer: { safe: 'safe_156_overseer' },
  vault_156_c_reel: { container: 'c156_reel_crate' }, vault_156_c_denounce: { container: 'c156_denounce' }, vault_156_c_fridge: { container: 'c156_cafe_fridge' },
  vault_156_c_armory: { container: 'c156_armory' }, vault_156_c_class_desk: { container: 'c156_class_desk' }, vault_156_c_zahar_chest: { container: 'c156_zahar_chest' },
  vault_156_c_tamara_stash: { container: 'c156_tamara_stash' }, vault_156_c_workshop: { container: 'c156_workshop' }, vault_156_c_nz_store: { container: 'c156_nz_store' },
};
/** Где стоят терминалы, сейфы и контейнеры 156 (vaultsData берёт координаты отсюда) */
export const v156At = (target: string): [number, number] | null => {
  const e = Object.entries(V156_LINKS).find(([, l]) => l.container === target || l.terminal === target || l.safe === target); if (!e) return null;
  const p = V156_INTERACT.find(i => i.id === e[0])!; return [p.x, p.z];
};

// ——— жители ———
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit: '#1f5a66', trim: '#e88234', beard: false, height: 1, build: 0.5, dirt: 0.15, ...o });
export interface Dweller156 { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk?: boolean; pockets?: Record<string, number>; show?: string; gone?: string }
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;   // лицом: на север (−z) — N, на юг — 0
export const V156_DWELLERS: Dweller156[] = [
  { id: 'v156_vershinin', name: 'Смотритель Платон Вершинин', x: 1147.6, z: -3.4, yaw: 0, talk: true, pockets: { caps: 40, v156_talon: 10 },
    look: L('m', 1, 'Hair_SimpleParted', '#8a8a8a', { suit: '#16424c', mood: 'stern', build: 0.6, height: 1.02 }) },
  { id: 'v156_ksenia', name: 'Ксения Вершинина', x: 1222, z: -3.4, yaw: N, talk: true, pockets: { v156_talon: 6 },
    look: L('f', 1, 'Hair_Long', '#4a2a1a', { mood: 'worried', build: 0.35 }) },
  { id: 'v156_dymov', name: 'Начальник охраны Карп Дымов', x: 1189, z: 2.4, yaw: W, talk: true, pockets: { ammo10: 10, caps: 15 },
    look: L('m', 2, 'Hair_Buzzed', '#2a2a2a', { suit: '#2a3a40', mood: 'stern', build: 0.8, height: 1.04 }) },
  { id: 'v156_belova', name: 'Доктор Ирина Белова', x: 1222, z: 6.2, yaw: N, talk: true, pockets: { stim: 1, bandage: 1 },
    look: L('f', 0, 'Hair_BuzzedFemale', '#d8d0c0', { suit: '#d8d4c8', trim: '#e88234', mood: 'calm', build: 0.4, height: 0.96 }) },
  { id: 'v156_ogarkov', name: 'Радист Юра Огарков', x: 1145.6, z: 8.2, yaw: W, talk: true, pockets: { v156_talon: 8 },
    look: L('m', 3, 'Hair_SimpleParted', '#3a2a1a', { mood: 'smile', build: 0.3 }) },
  { id: 'v156_bukina', name: 'Повар Тамара Букина', x: 1158, z: 9.6, yaw: N, talk: true, pockets: { v156_talon: 12, stew: 1 },
    look: L('f', 2, 'Hair_Long', '#a8642a', { suit: '#e0d8c8', trim: '#e88234', mood: 'smile', build: 0.85, height: 0.95 }) },
  { id: 'v156_kim', name: 'Садовница Оля Ким', x: 1254.5, z: 3.7, yaw: 0, talk: true, pockets: { v156_seeds: 1 },
    look: L('f', 4, 'Hair_BuzzedFemale', '#1a1a1a', { suit: '#3f6a4a', mood: 'smile', build: 0.3, dirt: 0.4 }) },
  { id: 'v156_lapin', name: 'Дед Захар Лапин', x: 1176, z: 5.6, yaw: N, talk: true, gone: 'v156_gate_open',
    look: L('m', 0, 'Hair_Long', '#e8e8e8', { mood: 'calm', beard: true, height: 0.92, build: 0.3 }) },
  { id: 'v156_shcherbak', name: 'Механик Борис Щербак', x: 1312, z: -4, yaw: N, talk: true, pockets: { spring: 1, v156_talon: 5 },
    look: L('m', 2, 'Hair_Buzzed', '#5a3a1a', { suit: '#3a4a4a', mood: 'stern', build: 0.75, dirt: 0.7 }) },
  { id: 'v156_zueva', name: 'Парикмахер Людочка Зуева', x: 1265.4, z: 4.6, yaw: N, talk: true, pockets: { v156_talon: 9 },
    look: L('f', 1, 'Hair_Long', '#d8a050', { suit: '#7a3a5a', mood: 'smile', build: 0.45 }) },
  { id: 'v156_gosha', name: 'Гоша Пестов', x: 1285, z: -4, yaw: 0, talk: true,
    look: L('m', 1, 'Hair_Buzzed', '#6a4a2a', { mood: 'stern', build: 0.85, height: 1.05 }) },
  { id: 'v156_grisha', name: 'Гриша Пестов', x: 1287.6, z: -4.4, yaw: 0, talk: true, pockets: { v156_talon: 4 },
    look: L('m', 1, 'Hair_Buzzed', '#6a4a2a', { mood: 'smile', build: 0.85, height: 1.05 }) },
  { id: 'v156_remizov', name: 'Тёма Ремизов', x: 1221, z: -6, yaw: E, talk: true,
    look: L('m', 1, 'Hair_Buzzed', '#c8a060', { mood: 'smile', height: 0.7, build: 0.2 }) },
  // после совета: Захар выходит первым — стоит у двери снаружи; Тамара открывает столовую в Сухом Ключе
  { id: 'v156_zahar_out', name: 'Дед Захар Лапин', x: 375.8, z: 144.2, yaw: 0, talk: true, show: 'v156_gate_open',
    look: L('m', 0, 'Hair_Long', '#e8e8e8', { mood: 'smile', beard: true, height: 0.92, build: 0.3 }) },
  { id: 'v156_tamara_klyuch', name: 'Повар Тамара Букина', x: 332, z: 117.4, yaw: N, talk: true, show: 'v156_door_open',
    look: L('f', 2, 'Hair_Long', '#a8642a', { suit: '#e0d8c8', trim: '#e88234', mood: 'smile', build: 0.85, height: 0.95 }) },
];
/** Распорядок: день — на месте работы (x, z жителя), вечер новостей — в атриуме, ночь — в блоках (как IzSchedule) */
const at = (from: string, to: string, x: number, z: number, yaw: number) => ({ from, to, x, z, yaw });
const EVE = (x: number, z: number, yaw = N) => at('19:50', '21:00', x, z, yaw), NIGHT = (x: number, z: number, yaw = 0) => at('22:00', '07:00', x, z, yaw);
export const V156_SCHEDULES: Record<string, { from: string; to: string; x: number; z: number; yaw: number }[]> = {
  v156_vershinin: [EVE(1149, 7.6, W), NIGHT(1287.6, 6.4)],
  v156_ksenia: [EVE(1164, 3.4), NIGHT(1238, -6.4, N)],
  v156_dymov: [EVE(1178.6, -2, W), NIGHT(1230, 6.4)],
  v156_belova: [EVE(1162, -2.6, E), NIGHT(1220.6, 4.6)],
  v156_ogarkov: [EVE(1145.4, 7.4, W), NIGHT(1278, -6.4, N)],
  v156_bukina: [EVE(1160, 7.4), NIGHT(1262, -6.4, N)],
  v156_kim: [EVE(1166, -6.4), NIGHT(1246, -6.4, N)],
  v156_lapin: [EVE(1170, -6.4), NIGHT(1254, -6.4, N)],
  v156_shcherbak: [EVE(1176, -2.4, W), NIGHT(1238, 6.4)],
  v156_zueva: [EVE(1162.4, -0.4, E), NIGHT(1270, -6.4, N)],
  v156_gosha: [EVE(1174, 3.4, W), NIGHT(1244.2, 6.4)],
  v156_grisha: [EVE(1177, 3.6, W), NIGHT(1247.6, 6.4)],
  v156_remizov: [EVE(1165.6, 2.4), NIGHT(1230, -6.4, N)],
};

// ——— диалоги (концовки v156_* — VaultsController.v156DialogEnd) ———
const D = (who: string) => (text: string, options?: DlgNode['options'], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const VER = D('Смотритель Платон Вершинин'), KS = D('Ксения Вершинина'), DY = D('Карп Дымов'), BEL = D('Доктор Белова'), YU = D('Радист Юра'), TAM = D('Повар Тамара'),
  OLY = D('Садовница Оля'), ZAH = D('Дед Захар'), SHC = D('Механик Щербак'), LYU = D('Людочка Зуева'), GO = D('Гоша Пестов'), GR = D('Гриша Пестов'), TE = D('Тёма'), CO = D('Совет Убежища 156');
export const V156_DIALOGS: Record<string, Record<string, DlgNode>> = {
  v156_vershinin: {
    start: VER('Вы… сверху? Тише. Для вашей же безопасности — ни шагу в атриум. Люди не готовы. Поверхность заражена, это все знают.', [
      { text: 'Мы только что оттуда. Живые, как видите.', ok: 'alive' },
      { text: '[Наказ] Мы читали «Наказ смотрителю». Весь.', ok: 'decree', needFlag: 'v156_clue_decree' },
      { text: 'Уходим.', ok: 'bye' },
    ]),
    alive: VER('Живые — пока. Двести двадцать лет порядок держится на одном: никто не хочет наружу. Не ломайте то, чего не понимаете.', [{ text: 'Посмотрим.', ok: 'bye' }]),
    decree: VER('…Значит, знаете. Тогда давайте по-деловому. Отдайте бумаги мне — и раз в год у люка вас будет ждать хорошая плата. Подумайте до совета.', [{ text: 'Подумаем.', ok: 'bye' }]),
    bye: VER('И закройте за собой портрет.', undefined, 'bye'),
  },
  v156_ksenia: {
    start: KS('Вы правда оттуда? Я знала! Папа ходит в архив по ночам, а утром от него пахнет чем-то… не нашим.', [
      { text: 'Что ты знаешь про архив?', ok: 'archive' },
      { text: 'Если дверь откроют — кто поведёт людей?', ok: 'lead', needFlag: 'v156_clue_decree' },
      { text: 'Мы ещё зайдём.', ok: 'bye' },
    ]),
    archive: KS('За портретом в кабинете — засов. Папа открывает его так: кнопка под столом и выключатель лампы, разом. Пароль терминала в архиве — имя мамы. Зинаида.', [{ text: 'Спасибо, Ксения.', ok: 'bye' }]),
    lead: KS('…Я. Если совет скажет. Открывать постепенно, по дню в неделю, чтобы никто не сошёл с ума от неба.', [{ text: 'Поддержим тебя на совете.', ok: 'bye' }]),
    bye: KS('Только папе не говорите, что я вам помогала.', undefined, 'v156_ksenia_hint'),
  },
  v156_dymov: {
    start: DY('Посторонние на посту. Устав, пункт первый: дверь не открывается. Пункт второй: см. пункт первый.', [
      { text: 'А если смотритель врёт?', check: { skill: 'Красноречие', req: 50 }, ok: 'doubt', fail: 'no' },
      { text: 'Понял, начальник.', ok: 'bye' },
    ]),
    doubt: DY('…Я тоже слышу, как он по ночам ходит в архив. Принесите бумаги на совет. Если там правда — я встану у двери, а не против вас.', undefined, 'v156_dymov_ok'),
    no: DY('Разговорчики. Отойдите от оружейной.', undefined, 'bye'),
    bye: DY('Вольно.', undefined, 'bye'),
  },
  v156_belova: {
    start: BEL('Проверка на заражение? Садитесь… Шучу. Лампа ничего не измеряет, смотритель велел, чтобы она мигала. Что вам?', [
      { text: 'Мы ищем имена разведчиков 2237 года.', ok: 'scouts' },
      { text: 'Ничего, доктор.', ok: 'bye' },
    ]),
    scouts: BEL('Ветров Илья. Его карту я хранила тридцать лет: прививка от столбняка перед выходом наверх. Перепишу вам. Пусть его имя вернётся на Доску.', undefined, 'v156_medcard'),
    bye: BEL('Пейте воду. Нашу — можно.', undefined, 'bye'),
  },
  v156_ogarkov: {
    start: YU('Тсс! Я в эфире. Ну, почти. По воскресеньям крутим «Голос Поверхности», хрипы с бобин. А в наушниках… ничего у меня в наушниках!', [
      { text: 'Ты слушаешь Лёню, да?', ok: 'leo' },
      { text: '[Красноречие 30] Юра, тебя Тамара зовёт — пирог стынет!', check: { skill: 'Красноречие', req: 30 }, ok: 'away', fail: 'stay' },
      { text: 'Не мешаем.', ok: 'bye' },
    ]),
    leo: YU('«Волна Пустоши», DJ Кривой Лёня! Если бы атриум хоть раз его услышал… Пульт рядом, тумблер под тряпкой. Но если я отойду — смотритель меня съест.', [
      { text: 'Мы поговорим с тобой, а кто-то из наших…', ok: 'bye' },
      { text: 'Понятно.', ok: 'bye' },
    ]),
    away: YU('Пирог? Сейчас вернусь! Минутку!', undefined, 'v156_yura_away'),
    stay: YU('Тамара в это время спит. Хорошая попытка.', undefined, 'bye'),
    bye: YU('Приём окончен.', undefined, 'bye'),
  },
  v156_bukina: {
    start: TAM('Ой, новенькие! Садитесь, каша есть, тушёнка есть. А настоящего кофе у нас не бывает. Не бывает, говорю!', [
      { text: '[Отдать банку кофе «Утро»] Держите, это вам.', ok: 'coffee' },
      { text: 'Как тут у вас с едой?', ok: 'food' },
      { text: 'Спасибо, Тамара.', ok: 'bye' },
    ]),
    coffee: TAM('Это… это же «Утро»! Ох. Сейчас испеку вам «Купольный» в дорогу.', undefined, 'v156_coffee_give'),
    food: TAM('Помидоры, салат, каша. Оля говорит, если бы ей живой земли — был бы и лук. Земли! Сверху!', [{ text: 'Понятно.', ok: 'bye' }]),
    bye: TAM('Заходите поесть.', undefined, 'bye'),
  },
  v156_kim: {
    start: OLY('Вы видели солнце? Какого оно цвета? Дед Захар говорит — жёлтое, Тёма рисует с лицом. Я рисую оранжевым, на всякий случай.', [
      { text: '[Отдать мешок живой земли] Вот, с поверхности.', ok: 'soil' },
      { text: 'Чем помочь саду?', ok: 'help' },
      { text: 'Оно белое, если честно.', ok: 'bye' },
    ]),
    soil: OLY('Пахнет… дождём? Я не знаю, как пахнет дождь. Спасибо! Сад зацветёт, я обещаю.', undefined, 'v156_soil_give'),
    help: OLY('Принесите мешок настоящей земли. В овраге за люком, говорят, она живая.', [{ text: 'Принесём.', ok: 'bye' }]),
    bye: OLY('Я пока порисую.', undefined, 'bye'),
  },
  v156_lapin: {
    start: ZAH('Видите пустую рамку слева? Там была моя мама. Мария Лапина. Ушла наверх в 2237-м, вернулась, сказала «можно жить» — и её стёрли.', [
      { text: 'Мы вернём её имя.', ok: 'badge' },
      { text: 'Сочувствую, дед.', ok: 'bye' },
    ]),
    badge: ZAH('Её значок у меня в коробке, в блоке А4. Коробка заела, сам не открою. Возьмите — повесьте на Доску.', undefined, 'v156_zahar_hint'),
    bye: ZAH('Я тут посижу.', undefined, 'bye'),
  },
  v156_shcherbak: {
    start: SHC('Реактор держится на честном слове и на мне. Хорошие детали куда-то «списываются». Не спрашивайте куда.', [
      { text: 'Куда?', ok: 'where' },
      { text: 'Не спрашиваем.', ok: 'bye' },
    ]),
    where: SHC('Я сказал — не спрашивайте. …Наверх. По списку «для П. В.». Всё, разговор окончен.', undefined, 'bye'),
    bye: SHC('Гаечный ключ не трогать.', undefined, 'bye'),
  },
  v156_zueva: {
    start: LYU('Постричь? Причёска как в журнале 2077-го — у зеркала. А если хотите сплетню — Гриша Пестов пишет доносы. Каждую неделю. Тсс.', [{ text: 'Спасибо, Людочка.', ok: 'bye' }]),
    bye: LYU('Заходите к зеркалу!', undefined, 'bye'),
  },
  v156_gosha: {
    start: GO('О, чужаки. Рисунок Тёмы? Ну у меня. И что?', [
      { text: '[Красноречие 25] Гоша, а свет-то сейчас выключат…', check: { skill: 'Красноречие', req: 25 }, ok: 'scared', fail: 'laugh' },
      { text: '[Сила 6] Отдай по-хорошему.', check: { skill: 'СИЛ', req: 6 }, ok: 'gave', fail: 'laugh' },
      { text: 'Ладно, ладно.', ok: 'bye' },
    ]),
    scared: GO('Не надо свет! Ладно! Держите ваш рисунок, только свет не трогайте.', undefined, 'v156_bullies'),
    gave: GO('Ай, пусти! На, забирай.', undefined, 'v156_bullies'),
    laugh: GO('Ха. Иди отсюда.', undefined, 'bye'),
    bye: GO('Гуляй.', undefined, 'bye'),
  },
  v156_grisha: {
    start: GR('Я всё вижу. И всё запишу. Смотритель любит, когда пишут красиво.', [{ text: 'Пиши, писатель.', ok: 'bye' }]),
    bye: GR('Обязательно.', undefined, 'bye'),
  },
  v156_remizov: {
    start: TE('А правда, что наверху небо? А можно с вами? Гоша отобрал мой рисунок — я его для вас рисовал. Солнце, которое видел дед!', [
      { text: '[Отдать рисунок] Держи, Тёма. Пестовы больше не тронут.', ok: 'back', needFlag: 'v156_drawing_held' },
      { text: 'Вернём твой рисунок.', ok: 'bye' },
      { text: 'Наверху опасно, Тёма.', ok: 'bye' },
    ]),
    back: TE('Мой рисунок! Это вам. Ну, то есть… покажите его солнцу, ладно?', undefined, 'v156_drawing_give'),
    bye: TE('Я буду ждать у класса!', undefined, 'bye'),
  },
  v156_council: {
    start: CO('Совет собран. Смотритель у стола, Дымов с охраной у двери, жители — на ступенях. Говорите.', [
      { text: '[Наказ] Вот подлинник «Наказа»: вас заперли по договору.', ok: 'decree', needFlag: 'v156_clue_decree' },
      { text: '[Живой эфир] Вы же слышали Лёню! Наверху живут!', check: { skill: 'Красноречие', req: 40 }, ok: 'open', fail: 'doubt', needFlag: 'v156_news' },
      { text: '[Портреты] Лапина, Ветров, Гаранин вернулись живыми в 2237-м.', check: { skill: 'Красноречие', req: 40 }, ok: 'open', fail: 'doubt', needFlag: 'v156_portraits' },
      { text: '[Красноречие 60] Наверху можно жить. Мы — доказательство.', check: { skill: 'Красноречие', req: 60 }, ok: 'open', fail: 'doubt' },
      { text: '[Ксения] Пусть смотрителем станет Ксения.', ok: 'ksenia', needFlag: 'v156_clue_decree' },
      { text: '[Отдать улики Вершинину] Пусть тайна останется тайной.', ok: 'secret' },
    ]),
    decree: CO('Зал молчит. Потом Дед Захар встаёт первым: «Открывай, Платон». Дымов опускает дубинку.', undefined, 'v156_council_open'),
    open: CO('Шум, крики, кто-то плачет. Совет голосует: дверь открыть.', undefined, 'v156_council_open'),
    ksenia: CO('Вершинин снимает значок смотрителя и кладёт его перед дочерью. «По дню в неделю», — говорит Ксения.', undefined, 'v156_council_ksenia'),
    secret: CO('Вершинин забирает бумаги. Совет расходится, ничего не поняв. Ксения смотрит на вас так, что лучше бы кричала.', undefined, 'v156_council_secret'),
    doubt: CO('Совет сомневается. Нужны улики, живой эфир или имена с Доски почёта.', undefined, 'bye'),
  },
  v156_zahar_out: {
    start: ZAH('Небо! Мама не врала. Оно и правда… большое.', undefined, 'bye'),
  },
  v156_tamara_klyuch: {
    start: TAM('Столовая «Купол» в Сухом Ключе открыта! Каша — по-человечески, кофе — по праздникам.', undefined, 'bye'),
  },
};
/** Реплика деда Митрича в Сухом Ключе о голосах из оврага */
export const V156_MITRICH: Record<string, DlgNode> = {
  v156: { who: 'Дед Митрич', text: 'По воскресеньям вечером в овраге за деревней из-под земли кто-то говорит о конце света. Призраки, говорят. А я там люк в кустах видел. И окурки свежие.', end: 'v156_mitrich_hint' },
};
