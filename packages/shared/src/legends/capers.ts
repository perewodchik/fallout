// Z08 «Оружейная палата» и Z11 «Ограбление „Космоса“» в мире: двойное дно, рамка на выходе и засада на Серпантине;
// обход охраны вокруг ракеты, люк в три приёма, куплет Веты и уход. Ход — apps/server/src/legends/{Armory,Heist}.ts, вид — apps/client/src/Capers.tsx
// Документы — docs/missions/z08-armory.md, z11-cosmos-heist.md
import { S } from '../stages.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import type { Ride } from '../rides.ts';
import type { ProgressDweller } from './progress.ts';
import { HALLS, LADYGA_BENCH } from './halls.ts';
import { PIT_GRATE, PLATEAU_X0 } from './plateau.ts';

type P2 = [number, number];
// ——— Z08 ———
/** Засада: где главарь встаёт поперёк дороги к караванному двору, откуда выходят его люди */
export const AMBUSH_AT: P2 = [-74, 142], AMBUSH_MEN: P2[] = [[-77.5, 139.2], [-77, 145], [-70.5, 146.4], [-80, 142.4], [-69, 137.6]], AMBUSH = { near: 17, wait: 22, far: 70 };
export const CRATE_FINE = 120, CRATE_PAIR = 150;
// ——— Z11 ———
const C = HALLS.cosmos.cx;
/** Обход: два охранника ходят вокруг ракеты навстречу друг другу. Координаты зала */
export const HEIST_ROUTE: P2[] = [[-6.6, -6.4], [6.4, -6.4], [6.4, 6.9], [-6.6, 6.9]];
export const HEIST_HATCH: P2 = [3.2, 0], HEIST_STAGE: [P2, P2] = [[-2.2, -9.4], [2.6, -9.2]];
/** stages — три приёма у люка; near — где отряд уже «возится»; see/hide — дальность взгляда стоя и вприсядку; song — сколько длится куплет; quiet — когда заметят пустой бак */
export const HEIST = { stages: 3, sci: 4, cut: 7, near: 3.4, see: 8, hide: 4.6, cone: 0.42, song: 45, chat: 9, quiet: 70, speed: 1.25 };

const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const I = (id: string, name: string, x: number, z: number, r: number, hold: number, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
const SIDE_OUT: P2 = [PLATEAU_X0 - 21.6, 11.4], SIDE_IN: P2 = [C + 17.9, 3.2], PIT_IN: P2 = [C + 3.1, 1], PIT_TOP: P2 = [PLATEAU_X0 + PIT_GRATE[0], PIT_GRATE[1]];
export const CAPER_INTERACT: Interactable[] = [
  I('zr_bottom', 'Верстак Ладыги: сделать в ящиках двойное дно', HALLS.slots.cx + LADYGA_BENCH[0] + 0.6, LADYGA_BENCH[1] + 1.1, 1.3, 7, { needs: 'z08_job', gone: 'z08_bottom' }),
  I('zr_side', 'Боковая дверь «Космоса»: войти своим ключом', ...SIDE_OUT, 1.5, 0, { needs: 'z11_key', to: SIDE_IN }),
  I('zr_side_out', 'Боковая дверь: выйти к скверу', ...SIDE_IN, 1.4, 0, { needs: 'z11_key', to: SIDE_OUT }),
  I('zr_pit_out', 'Пусковая шахта: спуститься под ракету и вылезти наружу', PIT_IN[0], PIT_IN[1] + 1.3, 1.1, 0, { needs: 'z11_pit', to: [PIT_TOP[0], PIT_TOP[1] - 1.6] }),
];
const v = ([x, z]: P2, dx = 0, y = 0, dz = 0): [number, number, number] => [x + dx, y, z + dz];
export const CAPER_RIDES: Record<string, Ride> = {
  zr_side: { in: 1.4, out: 1.2, from: [v(SIDE_OUT), v(SIDE_OUT, -0.7)], to: [v(SIDE_IN, 1), v(SIDE_IN)], pose: 'walk', label: 'Казино «Космос» · служебный ход' },
  zr_side_out: { in: 1.4, out: 1.2, from: [v(SIDE_IN), v(SIDE_IN, 1)], to: [v(SIDE_OUT, -0.7), v(SIDE_OUT)], pose: 'walk', label: 'Выставка «Прогресс»' },
  zr_pit_out: { in: 2, out: 2, from: [v(PIT_IN), v(PIT_IN, 0, -1.8)], to: [v(PIT_TOP, 0, -1.9), v(PIT_TOP), v(PIT_TOP, 0, 0, -1.6)], pose: 'climb', label: 'Пусковая шахта · наружу' },
};
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.1, mood: 'calm', ...o });
export const CAPER_DWELLERS: ProgressDweller[] = [
  { id: 'zr_seryi', name: 'Серый с Серпантина', x: PLATEAU_X0 + AMBUSH_AT[0], z: AMBUSH_AT[1], yaw: Math.PI / 2, look: K('m', 1, 'Hair_Buzzed', '#5a5048', '#5a5a52', '#8a4e2c', { beard: true, build: 0.8, dirt: 0.8, mood: 'stern' }), talk: true, show: 'z08_ambush', gone: 'z08_amb_fight' },
];
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (text = 'Понятно.'): DlgOption => ({ text, ok: 'start' }), se = say('Серый с Серпантина');
export const CAPER_DIALOGS: Record<string, Record<string, DlgNode>> = {
  zr_seryi: {
    start: se('Стой, артельные. Бирки я отсюда вижу. Два ящика на землю, и расходимся, все живые.', [
      { text: 'Забирайте два.', ok: 'pay' }, { text: 'Это груз Короля Покрышек. Объяснишь ему сам?', ok: 'king', needFlag: 'z08_wheel' },
      { text: 'Нас ждут на дворе с трёх сторон. Стрельбу услышат все.', check: { skill: 'Красноречие', req: 55 }, ok: 'bluff', fail: 'no' }, { text: 'Уйди с дороги.', ok: 'fight' }]),
    pay: se('Вот и умницы. Мы же не звери, мы с Серпантина.', undefined, 'z08_amb_pay'),
    king: se('Шиша в деле?.. Чего ж вы молчали. Мужики, отбой, это наши. То есть не наши, но не трогать.', undefined, 'z08_amb_go'),
    bluff: se('С трёх сторон, говоришь. А у меня четверо и ужин стынет. Идите. Я вас не видел, вы меня тем более.', undefined, 'z08_amb_go'),
    no: se('Услышат. И подождут, пока закончится. Два ящика.', [{ text: 'Забирайте.', ok: 'pay' }, { text: 'Нет.', ok: 'fight' }]),
    fight: se('Ну, я предлагал.', undefined, 'z08_amb_fight'),
  },
};
type Ext = Record<string, { who: string; options: DlgOption[]; nodes: Record<string, [text: string, end?: string, options?: DlgOption[]]> }>;
export const CAPER_EXT: Ext = {
  zn_starsh: { who: 'Старшина Кнутов', options: [{ text: 'Верните ящики. Это запчасти.', ok: 'r_crates', needFlag: 'z08_taken', hideFlag: 'z08_done' }], nodes: {
    r_crates: ['Запчасти с прикладом. Протокол или сто двадцать крышек? Протокол длинный.', undefined, [{ text: 'Вот сто двадцать.', ok: 'r_paid', pay: CRATE_FINE }, { text: 'В бирке ваше имя, старшина. Протокол прочтут.', check: { skill: 'Красноречие', req: 60 }, ok: 'r_bluff', fail: 'r_no' }, ok('Подумаем.')]],
    r_paid: ['Забирайте, пока смена не кончилась. И дно им сделайте, стыдно смотреть.', 'z08_back'], r_bluff: ['Где моё имя?! …Нет тут имени. Но мог бы и быть. Уносите.', 'z08_back'],
    r_no: ['Моё имя пишут через «у». А тут через «ю». Сто двадцать.', undefined, [{ text: 'Держите.', ok: 'r_paid', pay: CRATE_FINE }, ok('Потом.')]], broke: ['Нет крышек — нет запчастей.', undefined, [ok()]] } },
  zh_ladyga: { who: 'Мастер Самсон Ладыга', options: [{ text: 'Ящики на рамке заметят?', ok: 'r_how', needFlag: 'z08_job', hideFlag: ['z08_bottom', 'z08_all', 'z08_done'] }, { text: 'Двух ящиков не хватает. Отобрали.', ok: 'r_pair', needFlag: 'z08_short', hideFlag: 'z08_done' }], nodes: {
    r_how: ['Железный открывает верхний и смотрит, как баран. Положите сверху шестерни, стволы под второе дно. Верстак свободен, руки у вас есть.', undefined, [ok()]],
    r_pair: ['Отобрали. У моих курьеров всегда «отобрали». Сто пятьдесят крышек, и вот вам ещё пара.', undefined, [{ text: 'Платим.', ok: 'r_got', pay: CRATE_PAIR }, ok('Поищем сами.')]], r_got: ['Эти не потеряйте. Я их не печатаю.', 'z08_pair'] } },
};
