// Парк Чудес и всё, что в городе «Прогресс» течёт, крутится и растёт: фонтаны (круглые чаши — круглые столкновения), колесо
// обозрения с кассой, лестницей и кабинами, карусель с лошадками, качели детской площадки, песочница, деревья и стриженые кусты.
// Владелец 19.12.2026 (#134, #164, #099): «фонтан круглый, а не пройти — квадрат», «подъём на колесо с кассой, зайти и прокатиться»,
// «на карусели — покататься». Здесь — числа и положения сидений по времени сервера: одно описание для сервера (apps/server/src/ParkRides.ts)
// и клиента (apps/client/src/PlateauPark.tsx). Местные координаты сектора, как в plateau.ts (мир x = 2400 + x).
// Документ: docs/locations/progress-audit/park.md
import type { Box, BoxKind } from '../world.ts';
import type { ItemDef } from '../items.ts';
import { ramp } from '../ramps.ts';

const X0 = 2400;
const TAU = Math.PI * 2;

// ——— круглые столкновения ———
/** Круг из коробок: полосы поперёк z, у каждой ширина — хорда круга у дальнего от центра края полосы (вписаны в круг).
 *  Углы не торчат за борт — не упираешься в невидимый угол; внутрь круг проседает меньше чем на 0,1 м, в чашу не войти.
 *  Мировые координаты: cx — уже с X0 */
export function discBoxes(cx: number, cz: number, r: number, kind: BoxKind, h: number, step = 0.45): Box[] {
  const n = Math.max(3, Math.ceil(2 * r / step)), d = 2 * r / n, out: Box[] = [];
  for (let i = 0; i < n; i++) { const z0 = -r + d * i, z1 = z0 + d, zf = Math.max(Math.abs(z0), Math.abs(z1)) * (z0 < 0 && z1 > 0 ? 0 : 1), hw = Math.sqrt(Math.max(0, r * r - zf * zf)); if (hw < 0.05) continue; out.push({ x: cx, z: cz + (z0 + z1) / 2, w: 2 * hw, d: d + 0.02, h, kind }); }
  return out;
}

// ——— фонтаны ———
/** Фонтан «Дружба» на аллее: чаша ⌀15,6 м с широким гранитным бортом, в середине — колонна с атомом и шесть позолоченных фигур
 *  кольцом, вокруг — площадь-круг (#135: ёлочка аллеи резала круглую чашу прямой кромкой). Борт и чаша — в настоящий рост */
export const DRUZHBA = { x: 0, z: 86, r: 7.8, rim: 0.7, rimH: 0.62, water: 0.42, square: 11.5, col: 1.3, colH: 6.6 };
/** Фонтаны Проспекта: чаша ⌀9 м на газоне посередине, ваза на тумбе, струи с борта внутрь */
export const PROSPECT_FOUNTAIN = { r: 4.5, rim: 0.45, rimH: 0.55, water: 0.36 };
/** Струи с борта внутрь: сколько и под каким углом — общее для вида и звука */
export const JETS = { druzhba: 16, prospect: 10 };

// ——— колесо обозрения ———
/** Колесо: ось на высоте hub, обод радиуса r, n кабин, оборот за period секунд. Ось подвеса кабины выше её пола на hang,
 *  поэтому нижняя кабина стоит полом вровень с посадочной площадкой (deck). Обод ужат до 11 м (был 15): иначе кабины на западе
 *  проходили сквозь угол крыши «Авроры» и задевали восточную стену. Ось колеса — вдоль z, кабины смотрят на Проспект (+z) */
export const FERRIS = { x: 58, z: 19, r: 11, hub: 14.9, n: 12, period: 150, hang: 2.3, cabW: 1.7, cabD: 1.36, cabH: 2.05, rimZ: 0.86 };
/** Высота пола нижней кабины и площадки */
export const WHEEL_DECK_Y = FERRIS.hub - FERRIS.r - FERRIS.hang;
/** Посадочная площадка на сваях к югу от нижней кабины: x0, x1, z0, z1. Лестница спускается с неё на юг, касса — у подножия */
export const WHEEL_DECK = { x0: 55, x1: 61, z0: FERRIS.z + FERRIS.cabD / 2 + 0.06, z1: 23 };
export const WHEEL_STAIRS = { x0: 59.1, x1: 60.9, z0: WHEEL_DECK.z1, z1: WHEEL_DECK.z1 + 4 };
/** Ограда под колесом: внутрь, где проходит нижняя кабина, с земли не попасть. x0, x1, z0 (север); с юга её замыкает площадка */
export const WHEEL_FENCE = { x0: 52.4, x1: 63.6, z0: 13.6 };
/** Будка кассы колеса у подножия лестницы: центр, окошко на юг */
export const WHEEL_KASSA: [number, number] = [55.6, 25.4];
/** Кабины, заколоченные на ремонт (в них не сажают): Парк полумёртвый, как и его лампочки */
export const WHEEL_BROKEN = [4, 9];
/** Окно посадки: кабина ближе этого (рад) к нижней точке — дверь у площадки */
export const WHEEL_WINDOW = 0.085;
/** Цена билета на колесо, жетонов Выставки */
export const WHEEL_FARE = 3;
/** Тока нет (Открытие сорвано блэкаутом, «Солнце-1» погашено): колесо, карусель и качели стоят. flag — флаг мира по имени */
export const parkDark = (flag: (k: string) => unknown) => flag('opening_outcome') === 'blackout' || flag('m11_sun') === 'dark';
/** Время аттракционов: секунды сервера, а без тока — стоит на нуле (у сервера и клиента одинаково) */
export const parkClock = (t: number, dark: boolean) => dark ? 0 : t;
/** Поворот колеса в момент t (секунды сервера) */
export const wheelTurn = (t: number) => ((t / FERRIS.period) % 1) * TAU;
/** Угол оси подвеса кабины i (0 — восток, π/2 — верх, −π/2 — низ) */
export const cabinAngle = (i: number, t: number) => wheelTurn(t) + i / FERRIS.n * TAU;
/** Ось подвеса кабины i: местные x, y, z */
export const cabinPivot = (i: number, t: number): [number, number, number] => { const a = cabinAngle(i, t); return [FERRIS.x + Math.cos(a) * FERRIS.r, FERRIS.hub + Math.sin(a) * FERRIS.r, FERRIS.z]; };
/** На сколько радиан кабина i от нижней точки (знак — подходит или уже ушла) */
export const fromBottom = (i: number, t: number) => { let d = (cabinAngle(i, t) + Math.PI / 2) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
/** Кабина у площадки сейчас (−1 — нет) */
export const cabinAtDeck = (t: number) => { for (let i = 0; i < FERRIS.n; i++) if (Math.abs(fromBottom(i, t)) < WHEEL_WINDOW) return i; return -1; };
/** Через сколько секунд к площадке придёт следующая кабина, в которую сажают */
export const nextCabin = (t: number) => { let best = Infinity, id = -1; for (let i = 0; i < FERRIS.n; i++) { if (WHEEL_BROKEN.includes(i)) continue; const d = -fromBottom(i, t); const s = ((d % TAU) + TAU) % TAU / TAU * FERRIS.period; if (s < best) { best = s; id = i; } } return { id, s: best }; };

// ——— карусель ———
/** Карусель Парка Чудес: платформа ⌀10 м, 12 лошадок по внешнему кругу и 6 по внутреннему, оборот за ~16 с.
 *  Лошадка ходит вверх-вниз на латунном шесте дважды за оборот */
export const CAROUSEL = { x: 33, z: 79.5, r: 5.0, deck: 0.42, outer: 3.95, inner: 2.55, nOut: 12, nIn: 6, omega: 0.4, bob: 0.22, roofH: 5.6 };
export const carouselTurn = (t: number) => (t * CAROUSEL.omega) % TAU;
/** Лошадка i (0…nOut−1 — внешний круг, дальше — внутренний): угол, радиус, подъём */
export function horse(i: number, t: number) {
  const C = CAROUSEL, out = i < C.nOut, k = out ? i / C.nOut : (i - C.nOut + 0.5) / C.nIn, a = carouselTurn(t) + k * TAU, rr = out ? C.outer : C.inner;
  return { a, r: rr, x: C.x + Math.cos(a) * rr, z: C.z + Math.sin(a) * rr, lift: Math.sin(a * 2 + i * 1.7) * C.bob, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) };
}
export const HORSES = CAROUSEL.nOut + CAROUSEL.nIn;
/** Вход на карусель — главная точка с юга и 7 дополнительных точек вокруг всей платформы (#196: удобно сесть с любой стороны) */
export const CAROUSEL_GATE: [number, number] = [CAROUSEL.x, CAROUSEL.z + CAROUSEL.r + 0.9];
export const CAROUSEL_GATES: [number, number][] = Array.from({ length: 8 }, (_, i) => {
  const a = Math.PI / 2 + i / 8 * TAU, r = CAROUSEL.r + 0.9;
  return [CAROUSEL.x + Math.cos(a) * r, CAROUSEL.z + Math.sin(a) * r];
});

// ——— электродром ———
/** Электродром Парка Чудес (#166 «поприкольнее»): арена 18 × 13 м под навесом с сеткой токосъёма, вокруг — сетка-рабица до крыши
 *  (столкновение арены — коробка павильона, теперь видно, обо что упираешься). Сеанс 44 с, потом 16 с машинки стоят.
 *  Восемь машинок ходят по общей дорожке-эллипсу, виляя и крутясь, — друг в друга не въезжают (расставлены по кругу поровну).
 *  Центр и размер — те же, что PLATEAU.electrodrome (plateau.ts, проверка в park.test.ts) */
export const ELECTRO = { x: 56, z: 97, w: 18, d: 13, floor: 0.3, n: 8, a: 6.2, b: 3.9, weave: 0.16, lap: 13, session: 60, run: 44, carL: 1.9, carW: 1.3 };
/** Вход на электродром — калитка в сетке с севера, к детской площадке */
export const ELECTRO_GATE: [number, number] = [ELECTRO.x, ELECTRO.z - ELECTRO.d / 2 - 0.9];
/** Сколько проехала дорожка к моменту t (рад): между сеансами стоит */
export const electroRun = (t: number) => { const E = ELECTRO, c = Math.floor(t / E.session), w = t - c * E.session; return (c * E.run + Math.min(w, E.run)) / E.lap * TAU; };
/** Идёт ли сеанс (машинки едут) */
export const electroMoving = (t: number) => t % ELECTRO.session < ELECTRO.run;
/** Машинка i: местные x, z и куда смотрит (по ходу, с заносом) */
export function electroCar(i: number, t: number) {
  const E = ELECTRO, at = (th: number) => { const k = 1 + E.weave * Math.sin(3 * th + i * 1.3); return [E.x + E.a * k * Math.cos(th), E.z + E.b * k * Math.sin(th)]; };
  const th = electroRun(t) + i / E.n * TAU, [x, z] = at(th), [x1, z1] = at(th + 0.01);
  return { x, z, yaw: Math.atan2(x1 - x, z1 - z) + 0.35 * Math.sin(5 * th + i * 2.1) };
}

// ——— тир ———
/** Тир (#197): пять пулек за жетон Выставки, по уткам на рейке. Лимит игр в игровой день на жителя (нельзя бесконечно фармить).
 *  Награды: 3 попадания — возврат 1 жетона, 4 — 2 жетона, 5 из 5 — 3 жетона и плюшевый медведь. Без тока утки стоят — попасть легче */
export const TIR_SHOTS = 5, TIR_FARE = 1, TIR_DAILY_LIMIT = 5;
export const TIR_PRIZES: Record<number, number> = { 3: 1, 4: 2, 5: 3 };
export const tirHit = (dark: boolean) => dark ? 0.72 : 0.52;

// ——— детская площадка: песочница с грибком, качели, горка ———
/** Площадка на газоне Парка между «Кометой» и электродромом (#098): песочница с бортиком, грибок над ней, двое качелей, горка.
 *  Песок привозной и просеянный — за стеной его по колено, а тут за него платят (табличка у бортика) */
export const PLAYGROUND = { x: 48.6, z: 86.4, sand: [4.2, 4.2] as [number, number], swing: [55.2, 86.4] as [number, number], swingH: 2.45, chain: 1.75, amp: 0.5, period: 3.1, slide: [60.6, 85.0] as [number, number] };
/** Сиденье качелей s (0, 1): отклонение и место. Качели смотрят на +z, качаются вдоль z */
export function swingAt(s: number, t: number) {
  const G = PLAYGROUND, ph = s ? 1.9 : 0, ang = Math.sin(t / G.period * TAU + ph) * G.amp, x = G.swing[0] + (s ? 0.75 : -0.75);
  return { ang, x, y: G.swingH - Math.cos(ang) * G.chain, z: G.swing[1] + Math.sin(ang) * G.chain };
}

// ——— «Комета»: руина американских горок ———
/** Ось пути «Кометы» (местные x, y, z): подъём от посадки на запад к гребню, спуск, поворот на юг, путь обрывается над землёй —
 *  дальше рельсы свисают, а вагонетка лежит на боку у стены. Раньше — ржавая балка на стойках, читалась навесом */
export const KOMETA_PATH: [number, number, number][] = [[46.5, 0.35, 76], [49, 0.9, 76], [51.5, 1.7, 76], [54, 2.7, 76], [56.5, 3.4, 76], [59, 3.15, 76], [61.5, 2.6, 76], [63.6, 2.35, 76.6], [64.6, 2.1, 78.4], [64.6, 1.75, 80.5], [64.5, 1.5, 82]];
/** Опоры-эстакады под путём: x, z, высота (до низа шпал) */
export const KOMETA_POSTS: [number, number, number][] = [[51.5, 76, 1.55], [54, 76, 2.55], [56.5, 76, 3.25], [59, 76, 3.0], [61.5, 76, 2.45], [64.4, 77.6, 2.05], [64.5, 82, 1.35]];
/** Насыпь под низким началом пути (ниже головы — сквозь рельсы не пройти): x середины метрового отрезка, высота до низа шпал */
export const KOMETA_BANK: [number, number][] = [[47, 0.36], [48, 0.58], [49, 0.8], [50, 1.12], [51, 1.44]];
/** Сошедшая вагонетка: центр, поворот */
export const KOMETA_CAR: [number, number, number] = [67.6, 84.6, 0.5];

// ——— сиденья аттракционов ———
/** Код сиденья: «w:кабина:место», «c:лошадка», «s:качели», «e:машинка». Сиденье: мировые x, z, y пола под седоком, высота сиденья, куда лицом */
export interface ParkSeat { x: number; y: number; z: number; h: number; yaw: number }
export function parkSeat(code: string, t: number): ParkSeat | null {
  const [k, a, b] = code.split(':'), i = Number(a), j = Number(b ?? 0);
  if (!Number.isInteger(i) || i < 0) return null;
  if (k === 'w' && i < FERRIS.n) { const [px, py, pz] = cabinPivot(i, t); return { x: X0 + px + (j ? 0.4 : -0.4), y: py - FERRIS.hang, z: pz - FERRIS.cabD / 2 + 0.36, h: 0.44, yaw: 0 }; }
  if (k === 'c' && i < HORSES) { const h = horse(i, t); return { x: X0 + h.x, y: CAROUSEL.deck + 0.35 + h.lift, z: h.z, h: 0.62, yaw: h.yaw }; }
  if (k === 's' && i < 2) { const s = swingAt(i, t); return { x: X0 + s.x, y: s.y - 0.42, z: s.z, h: 0.42, yaw: 0 }; }
  if (k === 'e' && i < ELECTRO.n) { const e = electroCar(i, t), c = Math.cos(e.yaw), sn = Math.sin(e.yaw); return { x: X0 + e.x - sn * 0.25, y: ELECTRO.floor + 0.12, z: e.z - c * 0.25, h: 0.38, yaw: e.yaw }; }
  return null;
}
/** Где встаёт сошедший: колесо — на площадку перед дверью, карусель — на край платформы снаружи, качели — перед ними,
 *  электродром — у калитки снаружи сетки */
export function parkExit(code: string, t: number): [number, number, number] {
  const [k, a] = code.split(':'), i = Number(a);
  if (k === 'w') return [X0 + FERRIS.x + (Number(code.split(':')[2]) ? 0.6 : -0.6), WHEEL_DECK_Y, WHEEL_DECK.z0 + 1.2];
  if (k === 'c') { const h = horse(i, t), r = CAROUSEL.r + 0.55; return [X0 + CAROUSEL.x + Math.cos(h.a) * r, 0, CAROUSEL.z + Math.sin(h.a) * r]; }
  if (k === 'e') return [X0 + ELECTRO_GATE[0] + (i % 3 - 1) * 0.7, 0, ELECTRO_GATE[1] - 0.6];
  const G = PLAYGROUND; return [X0 + G.swing[0] + (i ? 0.75 : -0.75), 0, G.swing[1] + 2.4];
}
/** Колесо: сойти можно только у площадки */
export const canLeave = (code: string, t: number) => !code.startsWith('w:') || Math.abs(fromBottom(Number(code.split(':')[1]), t)) < WHEEL_WINDOW * 1.6;

// ——— деревья и стриженые кусты ———
/** Порода дерева у точки (#192): ряды у фасадов, аллея и парк — раскидистые липы и многоярусные клёны (без круглых деревьев-яиц),
 *  у стен — стройные пирамидальные тополя */
export type TreeKind = 'linden' | 'poplar' | 'maple';
export const treeKind = (x: number, z: number): TreeKind => Math.abs(x) > 68 || z > 99 ? 'poplar' : Math.abs(x) < 22 && z > 70 && z < 98 ? 'maple' : 'linden';

// ——— новые осмысленные объекты Парка Чудес (#192) ———
/** Беседка-ротонда в северо-восточном уголке парка: ступенчатый подиум, колонны, купол со шпилем и круговая скамья */
export const PARK_GAZEBO = { x: 67.8, z: 71.8, r: 2.3 };
/** Уличные парковые часы-башенка на парадном входе в Парк Чудес (четыре циферблата на 09:47) */
export const PARK_CLOCK: [number, number] = [22.8, 66.2];
/** Питьевые фонтанчики (гранитная чаша, латунный кран и струйка воды): у западного партера и между Тиром и Электродромом */
export const DRINK_FOUNTAINS: [number, number][] = [[-13.15, 72.6], [44.9, 95.5]];
/** Перголы с вьющейся зеленью и скамейкой внутри: в северном партере у парка и в тихом сквере за электродромом */
export const PARK_PERGOLAS: [number, number, number][] = [[17.35, 74.0, 0], [69.5, 96.5, Math.PI / 2]];

// ——— сквер Дирекции за Шпилем ———
/** Сквер Дирекции (#166: «поприкольнее»): посередине газона — памятник Главному конструктору Выставки на гранитном постаменте
 *  (поднял над головой модель Шпиля), вокруг — круглая клумба, гранитное кольцо дорожки с четырьмя скамьями, от проходов в
 *  изгороди к кольцу — дорожки. По углам — липы (были шары на палочке). Центр и радиусы */
export const DIRECTOR_SQ = { x: -13, z: -13, plinth: 1.5, plinthH: 1.9, bed: 2.3, ring: 3.7, gap: 1.8 };
/** Скамьи у кольца: x, z, куда смотрит сидящий (на памятник) */
export const DIRECTOR_BENCHES: [number, number, number][] = [0, 1, 2, 3].map(i => { const a = (i + 0.5) * Math.PI / 2, r = DIRECTOR_SQ.ring - 0.5; return [DIRECTOR_SQ.x + Math.cos(a) * r, DIRECTOR_SQ.z + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]; });
/** Клумбы посередине партеров аллеи у «Дружбы» (#136, #192): выровнены точно по центрам обновлённых партеров (западный z=83, южный восточный z=88) */
export const FLOWER_BEDS: [number, number, number, number][] = [[-20.6, 83, 3.2, 5.2], [17.35, 88, 1.5, 3.4]];
/** Ствол дерева — столкновение по ширине ствола, крона над головой */
export const TREE_TRUNK = { linden: 0.5, poplar: 0.45, maple: 0.48 } as const;

/** Билет на колесо: одна поездка, отрывается у двери кабины. Медведь — приз тира за пять из пяти */
export const PARK_ITEMS: Record<string, ItemDef> = {
  zavtra_wheel_ticket: { id: 'zavtra_wheel_ticket', name: 'Билет на колесо обозрения', cat: 'key', w: 0, price: 0, desc: 'Розовый корешок «Один оборот — вся Выставка». Отрывают у двери кабины.' },
  zavtra_bear: { id: 'zavtra_bear', name: 'Плюшевый медведь из тира', cat: 'junk', w: 0.3, price: 5, desc: 'Приз тира Парка Чудес за пять из пяти. Набит опилками, один глаз пришит ниткой другого цвета.' },
};

/** Коробки столкновений Парка (мировые координаты): чаши фонтанов кругом, ноги колеса, площадка на сваях, лестница, касса, карусель кругом */
export function parkBoxes(fountainsX: number[], prospectZ: number): Box[] {
  const out: Box[] = [], D = DRUZHBA, F = PROSPECT_FOUNTAIN, Wh = FERRIS, dk = WHEEL_DECK, st = WHEEL_STAIRS;
  // фонтаны: чаша — круг; борт по пояс, воду не перейти (кроме прыжка на борт, как у настоящего фонтана)
  out.push(...discBoxes(X0 + D.x, D.z, D.r, 'water', D.rimH + 0.25));
  for (const x of fountainsX) out.push(...discBoxes(X0 + x, prospectZ, F.r, 'water', F.rimH + 0.25));
  // колесо: четыре ноги-фермы (пятки на бетонных подушках), площадка на сваях со стенкой-перилами, лестница, будка кассы
  for (const s of [-1, 1]) for (const f of [-1, 1]) out.push({ x: X0 + Wh.x + s * 5, z: Wh.z + f * 3, w: 1.2, d: 1.2, h: 3.2, kind: 'frame' });
  out.push({ x: X0 + (dk.x0 + dk.x1) / 2, z: (dk.z0 + dk.z1) / 2, w: dk.x1 - dk.x0, d: dk.z1 - dk.z0, h: WHEEL_DECK_Y, kind: 'prop', slab: true });
  const rail = WHEEL_DECK_Y + 1.05;
  out.push({ x: X0 + dk.x0 + 0.05, z: (dk.z0 + dk.z1) / 2, w: 0.1, d: dk.z1 - dk.z0, h: rail, kind: 'frame' }, { x: X0 + dk.x1 - 0.05, z: (dk.z0 + dk.z1) / 2, w: 0.1, d: dk.z1 - dk.z0, h: rail, kind: 'frame' });
  out.push({ x: X0 + (dk.x0 + st.x0) / 2, z: dk.z1 - 0.05, w: st.x0 - dk.x0, d: 0.1, h: rail, kind: 'frame' }, { x: X0 + (st.x1 + dk.x1) / 2, z: dk.z1 - 0.05, w: dk.x1 - st.x1, d: 0.1, h: rail, kind: 'frame' });
  // северный край площадки открыт только напротив двери нижней кабины; по бокам от неё — перила
  out.push({ x: X0 + (dk.x0 + Wh.x - 1.1) / 2, z: dk.z0 + 0.05, w: Wh.x - 1.1 - dk.x0, d: 0.1, h: rail, kind: 'frame' }, { x: X0 + (Wh.x + 1.1 + dk.x1) / 2, z: dk.z0 + 0.05, w: dk.x1 - Wh.x - 1.1, d: 0.1, h: rail, kind: 'frame' });
  out.push(...ramp({ x0: X0 + st.x0, x1: X0 + st.x1, z0: st.z0, z1: st.z1, axis: 'z', a: WHEEL_DECK_Y, b: 0 }));
  for (const sx of [st.x0, st.x1]) out.push({ x: X0 + sx, z: (st.z0 + st.z1) / 2 + 0.6, w: 0.08, d: st.z1 - st.z0 - 1.2, h: 1.1, kind: 'frame' });   // поручни лестницы: с боков на неё не залезть
  out.push({ x: X0 + WHEEL_KASSA[0], z: WHEEL_KASSA[1], w: 2.4, d: 2, h: 2.9, kind: 'kiosk' });
  { const f = WHEEL_FENCE, zs = dk.z0 + 0.05;   // ограда по пояс вокруг низа колеса
    out.push({ x: X0 + f.x0, z: (f.z0 + zs) / 2, w: 0.1, d: zs - f.z0, h: 1.1, kind: 'frame' }, { x: X0 + f.x1, z: (f.z0 + zs) / 2, w: 0.1, d: zs - f.z0, h: 1.1, kind: 'frame' }, { x: X0 + (f.x0 + f.x1) / 2, z: f.z0, w: f.x1 - f.x0, d: 0.1, h: 1.1, kind: 'frame' },
      { x: X0 + (f.x0 + dk.x0) / 2, z: zs, w: dk.x0 - f.x0, d: 0.1, h: 1.1, kind: 'frame' }, { x: X0 + (dk.x1 + f.x1) / 2, z: zs, w: f.x1 - dk.x1, d: 0.1, h: 1.1, kind: 'frame' }); }
  // карусель: платформа кругом (раньше — крест из двух прямоугольников, у краёв невидимые углы)
  out.push(...discBoxes(X0 + CAROUSEL.x, CAROUSEL.z, CAROUSEL.r, 'pavilion', 3.4));
  for (const [x, z] of FLOWER_BEDS) out.push({ x: X0 + x, z, w: 0.8, d: 0.8, h: 1.3, kind: 'prop' });   // ваза посреди клумбы
  // сквер Дирекции: постамент памятника
  out.push({ x: X0 + DIRECTOR_SQ.x, z: DIRECTOR_SQ.z, w: DIRECTOR_SQ.plinth, d: DIRECTOR_SQ.plinth, h: DIRECTOR_SQ.plinthH + 2.2, kind: 'pillar' });
  // «Комета»: опоры (под путём проходят), посадочный помост и сошедшая вагонетка
  for (const [x, z, h] of KOMETA_POSTS) out.push({ x: X0 + x, z, w: 0.6, d: 0.6, h: h + 0.2, kind: 'frame' });
  for (const [x, h] of KOMETA_BANK) out.push({ x: X0 + x, z: KOMETA_PATH[0][2], w: 1.02, d: 1.3, h: h + 0.2, kind: 'prop' });
  { const [x, z, a] = KOMETA_CAR, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); out.push({ x: X0 + x, z, w: 0.85 * c + 1.9 * s, d: 0.85 * s + 1.9 * c, h: 1.0, kind: 'prop' }); }
  // детская площадка: бортик песочницы — сесть можно, перешагнуть нет; стойки качелей и горка
  const G = PLAYGROUND, [sw, sd] = G.sand;
  for (const s of [-1, 1]) { out.push({ x: X0 + G.x + s * (sw / 2 - 0.12), z: G.z, w: 0.24, d: sd, h: 0.4, kind: 'bench' }, { x: X0 + G.x, z: G.z + s * (sd / 2 - 0.12), w: sw - 0.48, d: 0.24, h: 0.4, kind: 'bench' }); }
  out.push({ x: X0 + G.x, z: G.z, w: 0.18, d: 0.18, h: 2.4, kind: 'pillar' });   // ножка грибка
  for (const s of [-1, 1]) for (const f of [-1, 1]) out.push({ x: X0 + G.swing[0] + s * 1.6, z: G.swing[1] + f * 0.45, w: 0.24, d: 0.5, h: G.swingH + 0.1, kind: 'frame' });   // ноги А-стоек: между ними не пролезть
  out.push({ x: X0 + G.slide[0], z: G.slide[1] - 0.6, w: 1.1, d: 1.1, h: 2.2, kind: 'frame' }, { x: X0 + G.slide[0], z: G.slide[1] + 1.3, w: 0.7, d: 2.6, h: 0.5, kind: 'prop' });
  // новые парковые объекты (#192): колонны беседки-ротонды, башенка часов, питьевые фонтанчики, стойки пергол
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; out.push({ x: X0 + PARK_GAZEBO.x + Math.cos(a) * (PARK_GAZEBO.r - 0.2), z: PARK_GAZEBO.z + Math.sin(a) * (PARK_GAZEBO.r - 0.2), w: 0.3, d: 0.3, h: 3.1, kind: 'pillar' }); }
  out.push({ x: X0 + PARK_CLOCK[0], z: PARK_CLOCK[1], w: 0.75, d: 0.75, h: 4.5, kind: 'pillar' });
  for (const [fx, fz] of DRINK_FOUNTAINS) out.push({ x: X0 + fx, z: fz, w: 0.6, d: 0.6, h: 1.05, kind: 'prop' });
  for (const [px, pz, ry] of PARK_PERGOLAS) {
    const c = Math.cos(ry), s2 = Math.sin(ry);
    for (const sx of [-1.45, 1.45]) for (const sz of [-0.9, 0.9]) out.push({ x: X0 + px + sx * c + sz * s2, z: pz - sx * s2 + sz * c, w: 0.24, d: 0.24, h: 2.8, kind: 'pillar' });
  }
  return out;
}
