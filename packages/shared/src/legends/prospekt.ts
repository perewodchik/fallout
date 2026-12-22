// Проспект Республик и фасады павильонов снаружи (поток city/prospect, 20.12.2026): входы, тамбуры и закрытые двери, павильоны
// отдыха вместо трамвайных остановок (трамвай и рельсы убраны, #145, #163), рекламный щит у зала автоматов (#139), зазывалы (#140),
// портик Шпиля и парадная ось от аллеи (#154), подъезд «Космоса» (#147), поликлиника «Здоровье» (#168), кафе «Луна» и «Родник»
// с залом внутри (#153, #161). Здесь — числа и столкновения; вид — apps/client/src/Prospekt.tsx. Местные координаты сектора,
// как в plateau.ts (мир x = 2400 + x). Документ: docs/locations/progress-audit/prospekt.md
import type { Box, BoxKind } from '../world.ts';
import type { Interactable } from '../mission.ts';
import { S } from '../stages.ts';
import { PLATEAU as P, PLATEAU_X0, PROSPECT_SHOPS } from './plateau.ts';

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number, y?: number): Box => ({ x: PLATEAU_X0 + x, z, w, d, h, kind, ...(y !== undefined ? { y } : {}) });
const Pr = P.prospect;
/** Линия фасадов северного ряда (Изобилие, Космос, Луна, Шпиль, Родник, Аврора) */
export const FACADE_Z = 28;

// ——— павильоны отдыха на месте трамвайных остановок ———
/** [x, линия задней стенки z, куда смотрит скамья: +1 — на юг (+z), −1 — на север]. Задняя стенка — на прежней линии остановки:
 *  за ней идёт толпа, перед скамьёй — газон с фонтаном. На задней стенке снаружи — план Выставки «Вы здесь» */
export const REST_PAVILIONS: [number, number, 1 | -1][] = [[-44, Pr.z - 9, 1], [44, Pr.z + 9, -1]];
export const PAV = { w: 6, depth: 2.5, h: 2.9, bench: 3.6 };

// ——— «Космос»: парадный подъезд ———
export const COSMOS_DOOR = { x: P.cosmos.x, portalW: 4.7, portalH: 4.4, canopyZ: FACADE_Z + 4.6, canopyW: 7.4, posts: 3.3, rope: 1.75, rope0: FACADE_Z + 2.8, rope1: FACADE_Z + 6.2 };

// ——— Шпиль: портик, парадная лестница и ось от аллеи (#154) ———
/** Колонны портика: x (пилоны у двери — толще) */
export const SPIRE_COLS: [number, number][] = [[-3.15, 1.1], [3.15, 1.1], [-5.9, 0.85], [5.9, 0.85], [-8.6, 0.85], [8.6, 0.85]];
export const SPIRE_PORTICO = { z: FACADE_Z + 0.56, h: 6.6, top: 2.1 };   // колонны до 6,6 м, выше — фриз с вывеской до 8,7 м
/** Бронзовые торшеры вдоль подхода (x, z) — в проходе между партерами, путь к двери 5 м шириной */
export const SPIRE_TORCH: [number, number][] = [[-2.95, 31.2], [2.95, 31.2], [-2.95, 34.4], [2.95, 34.4]];
/** Парадная ось от аллеи до портика: гранитная дорожка поперёк Проспекта */
export const SPIRE_AXIS = { w: 4.4, z0: FACADE_Z + 2.6, z1: P.alley.z0 };

// ——— зал игровых автоматов: подъезд, зазывалы, рекламный щит ———
export const AUTO_FRONT_Z = P.automatics.z - P.automatics.d / 2;
export const AUTO_DOOR = { x: P.automatics.x, w: 5.4, h: 3.3, depth: 1.3 };   // проём; над козырьком — вывеска «ИГРОВЫЕ АВТОМАТЫ»
/** Рекламный щит на двух ногах: подальше от фасада (#139), лицом к Проспекту и к залу */
export const BILLBOARD = { x: -62, z: 66.6, w: 5.2, h: 2.6, y: 2.7, legs: 2.2 };

// ——— кафе «Луна» и «Родник»: зал первого этажа, в который входят ———
/** Глубина зала от фасада, высота первого этажа, толщина стен, проём двери */
export const CAFE_HALL = { depth: 6.4, h: 4.2, t: 0.25, door: 1.6 };
/** Прилавок: в 1,4 м от задней стены зала, во всю ширину кроме прохода за него */
export const cafeCounter = (sh: { x: number; w: number }): [number, number, number, number] => { const zb = FACADE_Z - CAFE_HALL.depth, len = sh.w - 2 * CAFE_HALL.t - 1.6; return [sh.x - 0.8 + 0, zb + 1.4, len, 0.6]; };
/** Столик у окна внутри (круглый, на двоих) */
export const cafeTables = (sh: { x: number; w: number }): [number, number][] => [[sh.x - sh.w / 2 + 1.3, FACADE_Z - 1.6], [sh.x + sh.w / 2 - 1.3, FACADE_Z - 1.6]];
/** Стулья у столиков: по два, с боков (x, z, куда смотрит сидящий) */
export const cafeChairs = (sh: { x: number; w: number }): [number, number, number][] => cafeTables(sh).flatMap(([tx, tz]) => [[tx - 0.7, tz, Math.PI / 2], [tx + 0.7, tz, -Math.PI / 2]] as [number, number, number][]);
/** «Родник»: два автомата газводы у западной стены зала, между прилавком и столиком */
export const RODNIK_SODA: [number, number][] = [0, 1].map(j => [PROSPECT_SHOPS[1].x - PROSPECT_SHOPS[1].w / 2 + 0.25 + 0.5, FACADE_Z - 3.8 + j * 1.0]);

// ——— «Здоровье»: поликлиника (#168) ———
export const HEALTH_FRONT_Z = P.health.z + P.health.d / 2;
/** Коляска у двери и ящик с красным крестом у бокса «Скорой» (модели Poly Haven; коробки — ниже) */
export const HEALTH_PROPS = { chair: [P.health.x + 4.2, P.health.z + P.health.d / 2 + 0.9] as [number, number], box: [P.health.x + P.health.w / 2 + 1.0, P.health.z + 3.5] as [number, number] };
/** Пандус для колясок вдоль фасада слева от двери: x0..x1, ширина; перила — столкновения */
export const HEALTH_RAMP = { x0: P.health.x - 9.6, x1: P.health.x - 3.4, w: 1.5 };

// ——— Котлован и свалка Выставки (#130, #131) ———
/** Котлован — «Дворец Труда», заложенный в 2077-м и брошенный на первом этаже: башенный кран, каркас, щит стройки на заборе.
 *  Рядом пустырь стал свалкой Выставки: что выкинули сверху, внизу разбирают. Кучи и остовы — SLUM_HEAPS и SLUM_WRECKS (plateau.ts) */
export const TRAM_WRECK: [number, number] = [124.2, 160.5];   // красный вагон с Проспекта (#145): сняли с линии, в нём живут
export const DUMP_SIGN: [number, number] = [114.6, 156.5];
export const CRANE: [number, number] = [P.kotlovan.x0 + 9, P.kotlovan.z0 + 9];

// ——— «Изобилие»: открытый гастроном-универмаг (#094, #129) ———
export const IZOB_DOOR = { x: P.izobilie.x, w: 2.6, h: 3.1 };
/** Торговый зал гастронома внутри барабана «Изобилия»: вход прямо с Проспекта через парадную дверь */
export const IZOB_HALL = {
  x: P.izobilie.x, w: 8.4, z0: 19.2, z1: 26.8, h: 3.9,
  counter: [P.izobilie.x, 21.3, 5.6, 0.8] as [number, number, number, number],
  island: [P.izobilie.x, 24.4, 1.4, 1.4] as [number, number, number, number],
  clerk: [P.izobilie.x, 20.15] as [number, number],
  shopAt: [P.izobilie.x, 22.35] as [number, number],
};

/** Всё, что в этом районе сталкивается */
export const PROSPEKT_BOXES: Box[] = (() => {
  const out: Box[] = [], b = (x: number, z: number, w: number, d: number, k: BoxKind, h: number, y?: number) => out.push(B(x, z, w, d, k, h, y));
  // павильоны отдыха: задняя стенка (стекло на гранитном парапете), скамья, две передние стойки навеса
  for (const [x, z, s] of REST_PAVILIONS) {
    b(x, z + s * 0.07, PAV.w, 0.14, 'frame', PAV.h - 0.2);
    b(x, z + s * 0.75, PAV.bench, 0.6, 'bench', 0.9);
    for (const sx of [-1, 1]) b(x + sx * (PAV.w / 2 - 0.25), z + s * (PAV.depth - 0.2), 0.24, 0.24, 'pillar', PAV.h);
  }
  // «Космос»: стойки козырька, канаты с латунными столбиками вдоль ковра, наличники портала
  const C = COSMOS_DOOR;
  for (const s of [-1, 1]) b(C.x + s * C.posts, C.canopyZ, 0.32, 0.32, 'pillar', 4.2);
  for (const s of [-1, 1]) b(C.x + s * C.rope, (C.rope0 + C.rope1) / 2, 0.12, C.rope1 - C.rope0, 'fence', 1.0);
  for (const s of [-1, 1]) b(C.x + s * (C.portalW / 2 + 0.32), FACADE_Z + 0.32, 0.64, 0.6, 'pillar', C.portalH + 0.6);
  b(C.x, FACADE_Z + 0.18, C.portalW, 0.36, 'door', 3.2);   // створки дверей выступают из стекла фасада
  // Шпиль: колонны портика, торшеры
  for (const [x, w] of SPIRE_COLS) b(x, SPIRE_PORTICO.z, w, w, 'pillar', SPIRE_PORTICO.h);
  for (const [x, z] of SPIRE_TORCH) b(x, z, 0.42, 0.42, 'pillar', 3.6);
  // зал автоматов: щёки подъезда; рекламный щит — две ноги
  for (const s of [-1, 1]) b(AUTO_DOOR.x + s * (AUTO_DOOR.w / 2 + 0.35), AUTO_FRONT_Z - AUTO_DOOR.depth / 2, 0.7, AUTO_DOOR.depth, 'pillar', AUTO_DOOR.h + 0.6);
  for (const s of [-1, 1]) b(BILLBOARD.x + s * BILLBOARD.legs, BILLBOARD.z, 0.3, 0.3, 'pillar', BILLBOARD.y + BILLBOARD.h);
  // кафе: зал первого этажа вместо глухой коробки — подсобка за задней стеной, стены, витрины с проёмом двери, прилавок, этажи сверху
  for (const sh of PROSPECT_SHOPS) {
    const S = CAFE_HALL, zb = FACADE_Z - S.depth, back = sh.z - sh.d / 2;
    b(sh.x, (back + zb) / 2, sh.w, zb - back, 'pavilion', sh.h);
    b(sh.x, (zb + FACADE_Z) / 2, sh.w, S.depth, 'pavilion', sh.h, S.h);
    for (const s of [-1, 1]) b(sh.x + s * (sh.w / 2 - S.t / 2), (zb + FACADE_Z) / 2, S.t, S.depth, 'wall', S.h);
    const half = (sh.w - S.door) / 2; for (const s of [-1, 1]) b(sh.x + s * (S.door / 2 + half / 2), FACADE_Z - 0.06, half, 0.12, 'frame', S.h);
    b(sh.x, FACADE_Z - 0.06, S.door, 0.12, 'frame', S.h, 2.4);   // фрамуга над дверью
    const [cx, cz, cw, cd] = cafeCounter(sh); b(cx, cz, cw, cd, 'desk', 1.05);
    for (const [tx, tz] of cafeTables(sh)) b(tx, tz, 0.8, 0.8, 'bench', 0.75);
    for (const [cx2, cz2] of cafeChairs(sh)) b(cx2, cz2, 0.4, 0.42, 'bench', 0.5);
  }
  for (const [x, z] of RODNIK_SODA) b(x, z, 0.7, 0.9, 'console', 1.7);
  // «Изобилие»: открытый торговый зал вместо глухой коробки — подсобка сзади, боковые крылья, верхний купол, стена с дверным проёмом, прилавок, стеллажи и витрина-островок (#094, #129)
  {
    const Iz = P.izobilie, H = IZOB_HALL, D = IZOB_DOOR;
    const xMin = Iz.x - Iz.w / 2, xMax = Iz.x + Iz.w / 2, zBack = Iz.z - Iz.d / 2;
    const hLeft = H.x - H.w / 2, hRight = H.x + H.w / 2, dLeft = D.x - D.w / 2, dRight = D.x + D.w / 2;
    b(Iz.x, (zBack + H.z0) / 2, Iz.w, H.z0 - zBack, 'pavilion', Iz.h);                                     // подсобка севернее зала
    b((xMin + hLeft) / 2, (H.z0 + FACADE_Z) / 2, hLeft - xMin, FACADE_Z - H.z0, 'pavilion', Iz.h);        // западное крыло
    b((hRight + xMax) / 2, (H.z0 + FACADE_Z) / 2, xMax - hRight, FACADE_Z - H.z0, 'pavilion', Iz.h);      // восточное крыло
    b(H.x, (H.z0 + FACADE_Z) / 2, H.w, FACADE_Z - H.z0, 'pavilion', Iz.h, H.h);                           // барабан и купол над залом
    b((hLeft + dLeft) / 2, (H.z1 + FACADE_Z) / 2, dLeft - hLeft, FACADE_Z - H.z1, 'wall', H.h);           // южная стена слева от входа
    b((dRight + hRight) / 2, (H.z1 + FACADE_Z) / 2, hRight - dRight, FACADE_Z - H.z1, 'wall', H.h);       // южная стена справа от входа
    b(D.x, (H.z1 + FACADE_Z) / 2, D.w, FACADE_Z - H.z1, 'frame', H.h, D.h);                               // фрамуга над дверью
    const [cx, cz, cw, cd] = H.counter; b(cx, cz, cw, cd, 'desk', 1.05);                                  // главный прилавок гастронома
    const [ix, iz, iw, id] = H.island; b(ix, iz, iw, id, 'prop', 1.15);                                   // центральный островок-витрина
    for (const s of [-1, 1]) b(H.x + s * (H.w / 2 - 0.4), 23.8, 0.7, 4.2, 'locker', 2.2);                 // боковые стеллажи с товарами
  }
  // «Здоровье»: перила пандуса и стойки навеса «Скорой» у восточного торца
  const R = HEALTH_RAMP; b((R.x0 + R.x1) / 2, HEALTH_FRONT_Z + R.w + 0.05, R.x1 - R.x0, 0.08, 'fence', 1.0);
  for (const s of [0, 1]) b(P.health.x + P.health.w / 2 + 3.6, P.health.z - 4 + s * 8, 0.22, 0.22, 'pillar', 3.6);
  b(HEALTH_PROPS.chair[0], HEALTH_PROPS.chair[1], 0.7, 0.9, 'prop', 0.95);   // аптечка у двери (0,4 м) — без коробки: мелочь, через неё перешагивают
  // Котлован и свалка: списанный трамвай Проспекта на шпалах, щит свалки, башенный кран — внутри забора, туда не попасть
  b(TRAM_WRECK[0], TRAM_WRECK[1], 2.7, 9.6, 'wreck', 3.6); b(DUMP_SIGN[0], DUMP_SIGN[1], 0.3, 0.3, 'pillar', 3.2);
  for (const sx of [-1, 1]) b((P.kotlovan.x0 + P.kotlovan.x1) / 2 + sx * 4.6, P.kotlovan.z0 + 0.6, 0.3, 0.3, 'pillar', 5);   // столбы щита стройки над забором Котлована (Prospekt.tsx makeKotlovan)
  return out;
})();

/** Точки E кафе: у прилавка, лицом к буфетчице */
export const CAFE_COUNTER_AT = (i: number): [number, number] => { const sh = PROSPECT_SHOPS[i], [cx, cz] = cafeCounter(sh); return [cx, cz + 1.1]; };
/** Что продают в кафе: цена в крышках, сколько лечит, кто отвечает */
export const CAFE_MENU: Record<string, { cost: number; hp: number; who: string; lines: string[] }> = {
  zp_cafe_luna: { cost: 6, hp: 18, who: 'Буфетчица Аглая', lines: ['Кофе из настоящих зёрен. Зёрна, правда, из Убежища, довоенные. Пейте не спеша.', 'Пломбир с орехом. Орехов нет, но вкус есть.', 'За столиком у окна видно Шпиль. Это входит в цену.'] },
  zp_cafe_rodnik: { cost: 0, hp: 6, who: 'Газировщик Тимофей', lines: ['Без сиропа — даром. Внизу за такую воду литр крышек берут, а тут — пей.', 'С сиропом — это за жетоны, с сиропом у нас для гостей Шпиля.', 'Стаканы гранёные, мыть за собой не надо. Я мою.'] },
};
/** Зазывалы у зала автоматов: что кричат прохожим (сервер, Plateau.ts) */
export const BARKER_LINES = [
  'Заходи, не стесняйся! «Спутник» сегодня щедрый — трое выиграли до обеда!',
  'Электроипподром! Рысаки на пятой дорожке! Ставки до свистка!',
  'Жетоны — в Сберкассе у Арки, удача — у нас!',
  'Ты не играешь — ты помогаешь Выставке! Каждый жетон — кирпич Будущего!',
  'Сыграл раз — уже не прохожий. Сыграл два — уже свой!',
];
/** Где кричат зазывалы и на каком расстоянии слышно */
export const BARKER_AT: [number, number, number] = [AUTO_DOOR.x, AUTO_FRONT_Z - 3, 9];
/** Точки E района: прилавки кафе (сервер — apps/server/src/Plateau.ts, CAFE_MENU) */
const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const PROSPEKT_INTERACT: Interactable[] = [
  { id: 'zp_cafe_luna', name: `Буфет «Луна»: кофе с пломбиром за ${CAFE_MENU.zp_cafe_luna.cost} крышек`, x: PLATEAU_X0 + CAFE_COUNTER_AT(0)[0], z: CAFE_COUNTER_AT(0)[1], r: 1.4, hold: 0, stages: ST, place: true },
  { id: 'zp_cafe_rodnik', name: 'Газировка без сиропа: стакан даром', x: PLATEAU_X0 + CAFE_COUNTER_AT(1)[0], z: CAFE_COUNTER_AT(1)[1], r: 1.4, hold: 0, stages: ST, place: true },
];
