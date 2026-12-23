// «Стрекоза» (M12): башня «Купол-Строй» — этаж 10, архив на 22-м, стрела крана над пустотой, крыша с вертолётом; полёты между площадками.
// Общее для сервера и клиента. Ход — apps/server/src/legends/M12.ts, вид — apps/client/src/Tower.tsx.
// Документы — docs/missions/m12-dragonfly.md, docs/locations/kupol-tower.md. Из world.ts — только типы: он импортирует нас.
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, Interactable } from '../mission.ts';
import { S } from '../stages.ts';

type P2 = [number, number]; type Rect = [number, number, number, number];
export type Load12 = 'archive' | 'gun';
/** Башня на поверхности: вход с запада, от дороги */
export const KUPOL = { x: 970, z: 330, w: 16, d: 16, h: 62, door: [961, 330] as P2, out: [957.6, 330] as P2, roof: [970, 62.3, 330] as [number, number, number] };
/** Внутри: этаж 10 (провал посередине), этаж 22 (архив). Снаружи (уровень 16): площадки над пустотой и крыша */
export const T12 = {
  x0: 4520, x1: 4580, y0: 4595, y1: 4700, lift: [4522.4, 0] as P2, lift22: [4554, 0] as P2, card: [4546.6, -7.4] as P2, door: [4547, 3] as P2, hatch: [4575, 0] as P2, start: [4602, 0] as P2,
  roof: [4662.6, 0] as P2, heli: [4673, 0] as P2, board: [4670.4, 2.6] as P2, docs: [[4558, -7.6], [4566, 7.6], [4571, -7.6]] as P2[], fix: [[4673, -4.2], [4675.6, -0.6], [4670.4, -0.6]] as P2[],
};
export const in15 = (x: number) => x >= T12.x0 - 5 && x < T12.x1, in16 = (x: number) => x >= T12.y0 && x < T12.y1;
/** 1 — этаж 10, 2 — архив, 3 — кран, 4 — крыша */
export const part12 = (x: number) => x < 4550 ? 1 : x < T12.x1 ? 2 : x < 4660 ? 3 : 4;
/** По чему можно ходить над пустотой: x0, x1, z0, z1; beam — балка: в порыв на ней надо присесть */
export const PADS12: { r: Rect; beam?: boolean }[] = [
  { r: [4600, 4608, -5, 5] }, { r: [4608, 4620, -0.8, 0.8], beam: true }, { r: [4620, 4627, -4, 5] }, { r: [4627, 4641, 2.4, 4], beam: true }, { r: [4641, 4648, -5, 5] }, { r: [4648, 4660, -3.4, -1.8], beam: true }, { r: [4660, 4684, -12, 12] },
];
export const GAP12: Rect = [4533, 4537.6, -9, 9], PLANK12: Rect = [4533, 4537.6, 3.4, 5];
const inR = (x: number, z: number, [a, b, c, d]: Rect, m = 0) => x >= a - m && x <= b + m && z >= c - m && z <= d + m;
export const pad12 = (x: number, z: number) => PADS12.findIndex(p => inR(x, z, p.r, 0.25));
/** Под ногами пусто: провал этажа 10 или воздух между площадками */
export const void12 = (x: number, z: number) => in15(x) ? inR(x, z, GAP12) && !inR(x, z, PLANK12, 0.25) : in16(x) && pad12(x, z) < 0;
/** Порыв: период, предупреждение и сам порыв, с */
export const GUST12 = { every: 11, warn: 7.6, blow: 9.6, end: 10.6 };
/** Площадки «Стрекозы» в долине */
export const PADS: { id: string; name: string; to: string; x: number; z: number }[] = [
  { id: 'hills', name: 'Солнечные Холмы', to: 'к Солнечным Холмам', x: 459, z: 126 }, { id: 'brod', name: 'Ржавый Брод', to: 'к Ржавому Броду', x: 478, z: -208 }, { id: 'gora', name: 'Гора Мусора', to: 'к Горе Мусора', x: 1300, z: 114 }, { id: 'dam', name: 'Плотина «Ясное»', to: 'к плотине', x: 1428, z: -178 },
];
export const PAD_H = 0.14, FIRST_PAD = 2;

// ——— полёт: место — чистая функция времени, как у колеса обозрения. Код места: h:место:начало(дс):откуда:куда, откуда 9 — крыша башни ———
const SEATS: [number, number][] = [[-1.32, 0.7], [1.32, 0.7], [-1.32, -0.35], [1.32, -0.35]], UP = 6, DOWN = 7, SPEED = 24, ALT = 46;
const spot = (k: number): [number, number, number] => k === 9 ? KUPOL.roof : PADS[k] ? [PADS[k].x, PAD_H, PADS[k].z] : KUPOL.roof;
const ease = (k: number) => k * k * (3 - 2 * k);
export const flyTime = (a: number, b: number) => { const p = spot(a), q = spot(b); return UP + DOWN + Math.hypot(q[0] - p[0], q[2] - p[2]) / SPEED; };
export function heliAt(a: number, b: number, t: number): { x: number; y: number; z: number; yaw: number; tilt: number; done: boolean } {
  const p = spot(a), q = spot(b), dx = q[0] - p[0], dz = q[2] - p[2], all = flyTime(a, b), mid = all - UP - DOWN, top = Math.max(p[1], q[1]) + ALT, yaw = Math.atan2(dx, dz), u = Math.max(0, Math.min(all, t));
  const y = u < UP ? p[1] + (top - p[1]) * ease(u / UP) : u > all - DOWN ? q[1] + (top - q[1]) * ease((all - u) / DOWN) : top, k = ease(Math.max(0, Math.min(1, (u - UP * 0.5) / (mid + UP * 0.5 + DOWN * 0.5))));
  return { x: p[0] + dx * k, y, z: p[2] + dz * k, yaw, tilt: Math.sin(k * Math.PI) * 0.16, done: t >= all };
}
export const heliCode = (seat: number, now: number, a: number, b: number) => `h:${seat}:${Math.round(now * 10)}:${a}:${b}`;
export function heliParse(code: string | undefined) { const [h, s, t, a, b] = (code ?? '').split(':'); return h === 'h' ? { seat: +s, t0: +t / 10, a: +a, b: +b } : null; }
export function heliSeat(code: string, now: number) {
  const c = heliParse(code); if (!c) return null; const h = heliAt(c.a, c.b, now - c.t0), [r, f] = SEATS[c.seat % 4], sn = Math.sin(h.yaw), cs = Math.cos(h.yaw);
  return { x: h.x + cs * r + sn * f, y: h.y + 0.42, z: h.z - sn * r + cs * f, h: 0.46, yaw: h.yaw + (r > 0 ? 1 : -1) * Math.PI / 2 };   // сидят лицом наружу
}
export const heliExit = (code: string): [number, number, number] => { const c = heliParse(code)!, q = spot(c.b), s = c.seat % 4; return [q[0] + (s % 2 ? 3.4 : -3.4), q[1], q[2] + (s > 1 ? -1 : 1)]; };

const B = (x: number, z: number, w: number, d: number, h: number, kind = 'prop', o: Partial<Box> = {}): Box => ({ x, z, w, d, h, kind: kind as BoxKind, ...o }), T = 0.4;
const room = (x0: number, x1: number, z0: number, z1: number, h: number): Box[] => [B((x0 + x1) / 2, z0, x1 - x0 + T, T, h), B((x0 + x1) / 2, z1, x1 - x0 + T, T, h), B(x0, (z0 + z1) / 2, T, z1 - z0 + T, h), B(x1, (z0 + z1) / 2, T, z1 - z0 + T, h)];
export const KUPOL_BOXES: Box[] = [B(KUPOL.x, KUPOL.z, KUPOL.w + 0.6, KUPOL.d + 0.6, KUPOL.h), ...PADS.map(p => B(p.x, p.z, 10, 10, PAD_H, 'prop', { slab: true }))];
export const DESKS12: P2[] = [[4526, -5], [4530, -5], [4526, 5], [4530, 5.6], [4541, -5], [4541, 1], [4541, 6.4]], RACKS12: P2[] = [[4559, -3.4], [4559, 3.4], [4564, -3.4], [4564, 3.4], [4569, -3.4], [4569, 3.4]];
export const T12_BOXES: Box[] = [
  ...room(4520, 4548, -9, 9, 3.6), ...DESKS12.map(([x, z]) => B(x, z, 1.6, 0.8, 0.8)), B(4546.6, -8.2, 1.8, 0.8, 0.8),
  ...room(4552, 4576, -9, 9, 3.6), ...RACKS12.map(([x, z]) => B(x, z, 0.8, 5, 2.3)), ...T12.docs.map(([x, z]) => B(x, z + Math.sign(z) * 0.8, 1.6, 0.8, 1)),
  // улица: край уровня — невидимая стена далеко за площадками; корпус вертолёта, будки и ящики на площадках
  ...room(4597, 4687, -15, 15, 6).map(b => ({ ...b, kind: 'bound' as BoxKind })), B(4673, 0.6, 2.4, 6.4, 2.6), B(4665, 9.4, 4, 3, 2.6), B(4666, -8.6, 1.4, 1.4, 1.2), B(4680, 7.6, 1.4, 2.8, 1.2), B(4680.4, -7, 2.8, 1.4, 1.2), B(4624, -2.8, 1.4, 1.4, 1.1), B(4643, 3.6, 1.4, 1.4, 1.1),
];
export const REGIONS12T = [{ id: 'm12_f10', x0: 4520, x1: 4548, z0: -9, z1: 9 }, { id: 'm12_f22', x0: 4552, x1: 4576, z0: -9, z1: 9 }, { id: 'm12_open', x0: 4597, x1: 4687, z0: -15, z1: 15 }];

const ST = [S.hub], P = (id: string, name: string, [x, z]: P2, r = 1.6, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const FIX12 = ['Хвостовой вал: затянуть', 'Аккумулятор: поменять', 'Топливный кран: продуть'];
export const M12_INTERACT: Interactable[] = [
  P('m12_enter', 'Башня «Купол-Строй»: лифт', KUPOL.door, 2.2, 0.6, { needs: 'm12_call', gone: 'm12_done' }), P('m12_down1', 'Лифт вниз, на улицу', T12.lift, 1.7, 0.8), P('m12_down2', 'Лестница вниз, на улицу', [4553.2, -5], 1.7, 0.8), P('m12_down3', 'Люлька вниз, на улицу', [4601, 3.8], 1.7, 0.8),
  P('m12_card', 'Стол охраны: карта-пропуск', T12.card, 1.6, 0.8, { gone: 'm12_card' }), P('m12_door', 'Дверь на лестницу', T12.door, 1.7, 0, { npc: 'm12_door', gone: 'm12_up' }), P('m12_up', 'Лестница на двадцать второй', T12.door, 1.7, 0.5, { needs: 'm12_up' }),
  ...['Папка «ЖИВИЦА»', 'Журнал накладных', 'Магнитофон'].map((n, i) => P(`m12_doc${i}`, n, T12.docs[i], 1.6, 1, { gone: `m12_doc${i}` })),
  P('m12_hatch', 'Окно на леса', T12.hatch, 1.7, 0.5, { needs: 'm12_papers' }), ...FIX12.map((n, i) => P(`m12_fix${i}`, n, T12.fix[i], 1.6, 5, { gone: `m12_fix${i}`, work: 'hands' })),
  P('m12_load', 'Грузовой отсек «Стрекозы»', T12.board, 2, 0, { npc: 'm12_load', needs: 'm12_fixed', gone: 'm12_loaded' }), P('m12_board', 'Стрекоза: взлетаем', T12.board, 2.2, 1, { needs: 'm12_loaded', gone: 'm12_done' }),
  P('m12_note', 'Записка под дворником', [4675.4, 3.2], 1.2), ...PADS.map((p, i) => P(`m12_pad${i}`, 'Площадка «Стрекозы»', [p.x, p.z + 3.4], 2.6, 0, { npc: `m12_pad${i}`, needs: 'm12_done' })),
];
export const READ_TOWER: Record<string, [string, string]> = {
  m12_doc0: ['Папка «ЖИВИЦА»', '«Приказ от 20 октября 2077. Установку ЖИВИЦА разобрать. Чистая вода снаружи ставит под угрозу спрос на места в убежищах». Внизу карандашом: «А если не разберут?» И ответ: «Тогда ускорить продажи».'],
  m12_doc1: ['Журнал накладных', '«Регулятор потока. Выдан на Выставку, возврат 24 октября. Лучинская Г. С.» В графе «Фактически» стоит «хранится на этаже 22». Вот почему Вера искала его здесь.'],
  m12_doc2: ['Плёнка № 10', '«— Галина Сергеевна, люди заплатили за страх. Нельзя выдать им воду. — Можно. Кран поворачивается влево. — Вы не понимаете рынок. — Зато я понимаю кран».'],
  m12_note: ['Записка под дворником', '«Вылет 23 октября в 10:00. Правление, шесть мест. Просьба не опаздывать». Опоздали все.'],
};

// ——— разговоры ———
const K = (who: string) => (text: string, options?: DlgOption[], end = 'bye'): DlgNode => ({ who, text, ...(options ? { options } : { end }) }), BYE: DlgOption = { text: 'Потом.', ok: 'bye' };
const DOOR = K('Замок лестницы'), BAY = K('Крановщик Шуруп (рация)'), AUTO = K('Автопилот «Стрекозы»');
export const M12_DIALOGS: Record<string, Record<string, DlgNode>> = {
  m12_door: {
    start: DOOR('«Сотрудникам — карта. Посетителям — лифт. Лифт не работает».', [{ text: 'Приложить карту охраны.', ok: 'ok', needFlag: 'm12_card' }, { text: 'Замкнуть замок.', check: { skill: 'Наука', req: 50 }, ok: 'ok', fail: 'no' }, BYE]),
    ok: DOOR('«Добро пожаловать, сотрудник. Вы опоздали на восемьдесят тысяч дней».', undefined, 'm12_up'), no: DOOR('«Неверно. Сотрудник сделал бы это лучше». Карта должна быть у охраны, за провалом.'), bye: DOOR('«Рабочий день продолжается».'),
  },
  m12_load: {
    start: BAY('Вижу вас в бинокль! Слушай сюда: машина старая, лишнего не потянет. Или шкаф с бумагами, или пулемёт со станком. А что не заберёте, железки к утру растащат.', [{ text: 'Берём реестр убежищ.', ok: 'archive' }, { text: 'Берём пулемёт.', ok: 'gun' }, BYE]),
    archive: BAY('Бумагу? …Там фамилии, да? Кто в каком убежище. У меня бабка записана была. Грузи. Пулемётов я ещё насмотрюсь.', undefined, 'm12_v_archive'),
    gun: BAY('Понял. Сверху и плохой пулемёт хороший. Бумаги жалко. Ну, бумага никого не прикроет.', undefined, 'm12_v_gun'), bye: BAY('Думайте. Только винт не забудьте отвязать.'),
  },
  ...Object.fromEntries(PADS.map((p, i) => [`m12_pad${i}`, {
    start: AUTO('Готова. Скажите куда. Я летаю только туда, где уже была.', [...PADS.flatMap((q, k): DlgOption[] => k === i ? [] : [{ text: `Летим ${q.to}.`, ok: `to${k}` }]), BYE]),
    ...Object.fromEntries(PADS.flatMap((q, k) => k === i ? [] : [[`to${k}`, AUTO('Пристегнитесь. Ремней нет, но мысль вы поняли.', undefined, `m12_to${k}`)]])),
    call: AUTO('Я на другой площадке. Прислать себя?', [{ text: 'Лети сюда.', ok: 'come' }, BYE]), come: AUTO('Лечу. Отойдите от круга, я не вижу под собой.', undefined, `m12_come${i}`), bye: AUTO('Жду. Я умею.'),
  }])),
};
export function m12Start(npc: string, f: Record<string, unknown>): string | null { const k = /^m12_pad(\d)$/.exec(npc)?.[1]; return k !== undefined && !f[`m12_at${k}`] ? 'call' : null; }
export const M12_CALL: [string, string][] = [['Крановщик Шуруп', 'Эй, это Шуруп, с крана на Горе. На крыше «Купол-Строя» сидит вертолёт. Целый! Я в бинокль на него двадцать лет смотрю, как на жену соседа.'], ['Крановщик Шуруп', 'Только туда каждую ночь дроны летают, таскают чего-то. И Вера ваша говорит, на двадцать втором этаже лежат бумаги про воду. Слазьте, а?']];

// ——— цель ———
export interface Goal12T { id: string; goal: string; hint: string; at: P2[] }
export function m12Goal(f: Record<string, unknown>, x: number): Goal12T | null {
  if (!f.m12_call || f.m12_done) return null; const inside = in15(x) || in16(x), k = inside ? part12(x) : 0;
  const Q = (id: string, goal: string, hint: string, part: number, ...at: P2[]): Goal12T => ({ id: `m12_${id}`, goal, hint, at: !inside ? [KUPOL.door] : k === part || part === 4 && k === 3 ? at : k === 1 ? [f.m12_up ? T12.door : T12.lift] : k === 2 ? [T12.hatch] : at });
  if (!f.m12_in) return Q('in', 'Войдите в башню «Купол-Строй»', 'Самый высокий дом долины, у дороги посередине', 1, T12.lift);
  if (!f.m12_up) return Q('up', 'Попадите на лестницу за провалом', f.m12_card ? 'Карта охраны у вас. Дверь на дальней стороне' : 'Лифт застрял на десятом. Через провал лежит балка, карта — в столе охраны', 1, f.m12_card ? T12.door : T12.card);
  if (!f.m12_papers) { const left = [0, 1, 2].filter(i => !f[`m12_doc${i}`]); return left.length ? Q('docs', `Найдите в архиве бумаги о ЖИВИЦЕ: осталось ${left.length}`, 'Папка, журнал и магнитофон на столах у стен', 2, ...left.map(i => T12.docs[i])) : Q('loader', 'Остановите Грузчика', 'Он считает, что документы не выносят', 2, [4566, 0]); }
  if (!f.m12_roof) return Q('roof', 'Доберитесь по лесам и стреле до крыши', 'На балках в порыв ветра присядьте, иначе сдует', 4, T12.roof);
  if (!f.m12_fixed) { const left = [0, 1, 2].filter(i => !f[`m12_fix${i}`]); return left.length ? Q('fix', `Почините «Стрекозу»: осталось ${left.length} из 3`, 'Дроны Опекуна летят на стук. Один чинит, другой прикрывает', 4, ...left.map(i => T12.fix[i])) : Q('drones', 'Отбейтесь от дронов', 'Последние', 4, T12.heli); }
  if (!f.m12_loaded) return Q('load', 'Решите, что грузить: реестр убежищ или пулемёт', 'Вертолёт поднимет что-то одно', 4, T12.board);
  return Q('fly', 'Садитесь в «Стрекозу»', 'Летят все, кто на крыше', 4, T12.board);
}
export const m12Credits = (f: Record<string, unknown>, w: Record<string, unknown>): string[] => !f.m12_done ? [] : [
  w.m12_load === 'archive' ? 'Реестр «Купол-Строя» читали вслух три вечера подряд. Сорок одна семья узнала, в каком убежище искать своих.' : 'Реестр убежищ пропал вместе с архивом. Пулемёт «Стрекозы» с тех пор стрелял один раз, и все, кто был внизу, живы.', '«Стрекоза» летает по расписанию. Расписание составляет Шуруп, поэтому его никто не видел.',
];
