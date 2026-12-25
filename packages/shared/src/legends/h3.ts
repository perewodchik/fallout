// Ограбление H3 «Арсенал-9»: шахта № 9 под фортом Ордена. Две подготовки из трёх, три способа, лазерные сетки, лифт, лебёдка, три ящика, броневик в погоне.
// Общее для сервера и клиента. Ход — apps/server/src/legends/H3.ts, вид — apps/client/src/Silo.tsx. Документ — docs/missions/h3-arsenal-9.md.
// Из world.ts и mission.ts — только типы: они импортируют нас.
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import { S } from '../stages.ts';
import { MARTA } from './h1.ts';

type P2 = [number, number]; type F = Record<string, unknown>;
export type Plan3 = 'quiet' | 'loud' | 'trick';
export const PLANS3: Plan3[] = ['quiet', 'loud', 'trick'];

/** Наверху: оголовок шахты на плацу форта и старый люк за восточной стеной */
export const HEAD9 = { x: 496, z: 652.5, w: 5, d: 5, h: 3.4, door: [496, 650] as P2, cab: [496, 653] as P2, out: [496, 647.8] as P2 };
export const HATCH9 = { x: 541, z: 664, r: 2.4, h: 0.9, drop: [541, 659.6] as P2 };
/** Внизу: лифтовой холл, коридор с сетками, круглый зал бывшей шахты (склад прототипов) */
export const SILO = {
  x0: 4804, hall: 4814, store: 4838, x1: 4866, hz: 5, cz: 2, sz: 13, hh: 4.2, ch: 3.2, sh: 9,
  cab: [4806, 0] as P2, down: [4809.6, 0] as P2, hoist: [4852, 0] as P2, rope: [4852, 2.6] as P2, brk: [4811, -4.5] as P2, brk2: [4839.2, 4] as P2, door: [4838, 0] as P2,
  clerk: [4840.6, -8] as P2, suit: [4857.6, 11] as P2,
};
export const in17 = (x: number) => x >= 4796 && x < 4880;
export const ceil17 = (x: number) => x < SILO.hall ? SILO.hh : x < SILO.store ? SILO.ch : SILO.sh;
/** Кабина и крюк: встали в круг и подождали — поехали. Руки могут быть заняты ящиком */
export const ZONE9 = { r: 1.5, wait: 2 };
/** Лазерные сетки: где стоят, сколько горят и гаснут. Время — часы сервера в секундах */
export const GRIDS9 = [4819, 4826, 4833], GRID9 = { cycle: 5.4, on: 3, shift: 1.8, dark: 14, hurt: 22 };
export const gridOn = (i: number, t: number) => (t + i * GRID9.shift) % GRID9.cycle < GRID9.on;
/** Каждому: за дело и за каждый ящик на поддоне */
export const PAY3 = { base: 2000, crate: 1000 };
/** До прихода новой смены в тихом способе, с */
export const SHIFT9 = 260;
export const CASE3 = ['h3_c1', 'h3_c2', 'h3_c3'];
export const CASE_NAME = ['Ящик «Гроза»', 'Ящик «Метеор»', 'Ящик ячеек'];
export const CASE_AT: P2[] = [[4862.6, -9], [4862.6, 0], [4862.6, 9]];
export const H3_AT = {
  knight: [505.6, -334.4] as P2, horn: [802, 189.6] as P2, post: [486, 599.4] as P2, winch: [634, 904] as P2, jack: [630.4, 904] as P2,
};

const B = (x: number, z: number, w: number, d: number, h: number, o: Partial<Box> = {}): Box => ({ x, z, w, d, h, kind: 'prop' as BoxKind, ...o });
const Q = SILO, T = 0.5, wx = (z: number, a: number, b: number, h: number) => B((a + b) / 2, z, b - a, T, h), wz = (x: number, a: number, b: number, h: number) => B(x, (a + b) / 2, T, b - a, h);
/** Укрытия и обстановка зала: рисует Silo.tsx из этого же списка */
export const SILO_CRATES: [number, number, number, number, number][] = [[4844, -4.4, 1.6, 1.1, 1.05], [4844.4, 4.6, 1.6, 1.1, 1.05], [4850, 7.6, 1.1, 1.6, 1.05], [4850.6, -8.2, 1.1, 1.6, 1.05], [4857, -5.6, 1.6, 1.1, 1.05], [4857, 5.6, 1.6, 1.1, 1.05]];
export const SILO_PILLARS: P2[] = [[4846, -10], [4846, 10], [4858, -10], [4858.6, 8.6]];
export const SILO_RACKS: [number, number, number, number, number][] = [[4851, -12.3, 6, 0.8, 2.4], [4849, 12.3, 6, 0.8, 2.4], [4865.3, -4.6, 0.8, 4, 2.4], [4865.3, 4.6, 0.8, 4, 2.4]];
const H = HEAD9, hx0 = H.x - H.w / 2, hx1 = H.x + H.w / 2, hz0 = H.z - H.d / 2, hz1 = H.z + H.d / 2;
export const H3_BOXES: Box[] = [
  // оголовок шахты: стены с проёмом на север, крыша
  B(hx0, H.z, 0.4, H.d + 0.4, H.h), B(hx1, H.z, 0.4, H.d + 0.4, H.h), B(H.x, hz1, H.w, 0.4, H.h), B((hx0 + H.x - 1.1) / 2, hz0, H.x - 1.1 - hx0, 0.4, H.h), B((hx1 + H.x + 1.1) / 2, hz0, hx1 - H.x - 1.1, 0.4, H.h),
  B(H.x, H.z, H.w + 0.8, H.d + 0.8, H.h + 0.3, { y: H.h, slab: true }),
  // люк: бетонное кольцо, стойка лебёдочного блока
  B(HATCH9.x, HATCH9.z, 3.6, 5, HATCH9.h), B(HATCH9.x, HATCH9.z, 5, 3.6, HATCH9.h),
  // ревун у загона, таль и пульт на автобазе
  B(H3_AT.horn[0], H3_AT.horn[1] - 0.8, 0.5, 0.5, 1.7), B(H3_AT.winch[0], H3_AT.winch[1] - 1.2, 1.5, 0.9, 0.9), B(H3_AT.jack[0], H3_AT.jack[1] - 0.8, 0.8, 0.5, 1.3),
  // холл
  wz(Q.x0, -Q.hz, Q.hz, Q.hh), wz(Q.hall, -Q.hz, -1.6, Q.hh), wz(Q.hall, 1.6, Q.hz, Q.hh), wx(-Q.hz, Q.x0, Q.hall, Q.hh), wx(Q.hz, Q.x0, Q.hall, Q.hh),
  B(4805.8, -1.75, 3.2, 0.2, 2.8), B(4805.8, 1.75, 3.2, 0.2, 2.8), B(4811, -4.65, 1.2, 0.3, 2), B(4809, 4.4, 2.4, 0.6, 0.5),
  // коридор
  wx(-Q.cz, Q.hall, Q.store, Q.ch), wx(Q.cz, Q.hall, Q.store, Q.ch),
  // зал
  wz(Q.store, -Q.sz, -1.6, Q.sh), wz(Q.store, 1.6, Q.sz, Q.sh), wz(Q.x1, -Q.sz, Q.sz, Q.sh), wx(-Q.sz, Q.store, Q.x1, Q.sh), wx(Q.sz, Q.store, Q.x1, Q.sh),
  B(4838.45, 4, 0.4, 1.2, 2), B(4841.9, -8, 0.9, 2.2, 0.95), ...SILO_CRATES.map(([x, z, w, d, h]) => B(x, z, w, d, h)), ...SILO_PILLARS.map(([x, z]) => B(x, z, 1, 1, Q.sh)), ...SILO_RACKS.map(([x, z, w, d, h]) => B(x, z, w, d, h)),
];
/** Двери дела: коробка стоит, пока не открыли; снятая крышка люка, наоборот, появляется */
export const H3_DOORS: Record<'head' | 'store' | 'lid', Box> = { head: B(H.x, hz0, 2.2, 0.3, 2.6), store: B(Q.store, 0, 0.4, 3.2, 3), lid: B(546.6, 664, 4.6, 4.6, 0.5) };
export const h3Shut = (f: F) => [...(f.h3_go && !f.h3_plan_trick ? [] : ['head']), ...(f.h3_store || f.h3_done ? [] : ['store']), ...(f.h3_lid ? ['lid'] : [])] as (keyof typeof H3_DOORS)[];
export const H3_REGIONS = [
  { id: 'h3_corr', x0: Q.hall, x1: Q.store, z0: -Q.cz, z1: Q.cz, door: [Q.hall, 0] as P2, out: [-1, 0] as P2 },
  { id: 'h3_silo', x0: Q.store, x1: Q.x1, z0: -Q.sz, z1: Q.sz, door: [Q.store, 0] as P2, out: [-1, 0] as P2, in: 'h3_corr' },
];

const ST = [S.hub], P = (id: string, name: string, [x, z]: P2, r = 1.8, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const H3_INTERACT: Interactable[] = [
  P('h3_board', 'Доска дел', [MARTA.board[0] + 0.9, MARTA.board[1]], 1.9, 0, { npc: 'h3_board', needs: 'h3_met', gone: 'h3_done' }),
  P('h3_take_horn', 'Пастуший ревун: снять со столба', H3_AT.horn, 1.8, 3, { needs: 'h3_met', gone: 'h3_horn', work: 'hands' }),
  P('h3_jack', 'Пульт подъёмника: опустить таль', H3_AT.jack, 1.7, 0, { needs: 'h3_met', gone: 'h3_jacked', hack: true, skill: ['Наука', 45], fallback: { hold: 14, label: 'крутить ворот вручную', alarm: false } }),
  P('h3_take_winch', 'Лебёдка тягача «Вол»: снять с крюка', H3_AT.winch, 1.9, 3, { needs: 'h3_jacked', gone: 'h3_winch', work: 'take' }),
  P('h3_enter', 'Дверь шахты: приложить рыцарский жетон', [H.x, hz0 - 0.8], 1.8, 1.5, { needs: 'h3_plan_quiet', gone: 'h3_go' }),
  P('h3_blow', 'Северная стена: завести ревун', H3_AT.post, 2, 3, { needs: 'h3_plan_loud', gone: 'h3_go', work: 'hands' }),
  P('h3_hook', 'Люк шахты: зацепить крышку лебёдкой', [HATCH9.x, HATCH9.z - 3.2], 2, 6, { needs: 'h3_plan_trick', gone: 'h3_lid', work: 'hands' }),
  P('h3_rope', 'Люк шахты: спуститься по тросу', [HATCH9.x, HATCH9.z - 3.2], 2, 1.5, { needs: 'h3_lid', gone: 'h3_done' }),
  P('h3_climb', 'Трос: подняться наружу', Q.rope, 1.1, 1.5, { needs: 'h3_lid' }),
  P('h3_dark1', 'Щит: погасить сетки', Q.brk, 1.6, 1, { needs: 'h3_go', gone: 'h3_dark', work: 'hands' }),
  P('h3_dark2', 'Щит склада: погасить сетки', Q.brk2, 1.5, 1, { needs: 'h3_go', gone: 'h3_dark', work: 'hands' }),
  P('h3_open_pass', 'Дверь склада: приложить жетон', [Q.store - 1, 0], 1.7, 1.5, { needs: 'h3_plan_quiet', gone: 'h3_store' }),
  P('h3_open_force', 'Дверь склада: разомкнуть привод', [Q.store - 1, 0], 1.7, 8, { needs: 'h3_plan_loud', gone: 'h3_store', work: 'hands' }),
  ...CASE3.map((id, i) => P(id, `${CASE_NAME[i]}: взяться`, CASE_AT[i], 1.7, 0.6, { needs: 'h3_go', gone: 'h3_home' })),
];

const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: Partial<NpcLook> = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, ...o });
export const H3_DWELLERS = [
  { id: 'h3_knight', name: 'Рыцарь Заклёпка', x: H3_AT.knight[0], z: H3_AT.knight[1], yaw: Math.PI, talk: true, show: 'h3_knight_on', look: L('m', 1, 'Hair_Buzzed', '#8A4E2C', '#23272b', '#b5922f', { mood: 'smile', beard: true, height: 1.02, build: 0.9, dirt: 0.4 }) },
  { id: 'h3_clerk', name: 'Сестра Накладная', x: Q.clerk[0], z: Q.clerk[1], yaw: Math.PI / 2, talk: true, show: 'h3_clerk_on', look: L('f', 3, 'Hair_Long', '#9C978C', '#2e343a', '#b5922f', { mood: 'stern', height: 0.96, build: 0.5, dirt: 0.05 }) },
];

// ——— разговоры ———
const W = (who: string) => (text: string, options?: DlgOption[], end = 'bye', mark?: string): DlgNode => ({ who, text, ...(options ? { options } : { end }), ...(mark ? { mark } : {}) });
const M = W('Марта Копейка'), D = W('Доска дел'), K = W('Рыцарь Заклёпка'), C = W('Сестра Накладная');
const BYE: DlgOption = { text: 'Пойдём.', ok: 'bye' }, MORE: DlgOption = { text: 'Ещё вопрос.', ok: 'h3_ask' };
export const H3_MARTA: Record<string, DlgNode> = {
  h3_job: M('Есть третье. Форт «Арсенал-9», шахта номер девять. Орден сложил туда всё, что боится включать: три ящика. Каждому две тысячи за дело и по тысяче за ящик на моём поддоне.', [{ text: 'Это же Орден. Они нас знают.', ok: 'h3_know' }, { text: 'Берёмся.', ok: 'h3_take' }, { text: 'Не сейчас.', ok: 'bye' }]),
  h3_know: M('Вот и сделайте так, чтобы не узнали. Уйдёте без тревоги — форт недосчитается ящиков, а не друзей. Поднимете шум — ворота для вас закроются, пока не заплатите Ворону.', [{ text: 'Берёмся.', ok: 'h3_take' }, { text: 'Не сейчас.', ok: 'bye' }]),
  h3_take: M('Вниз ведут два пути: лифт на плацу и старый ракетный люк за восточной стеной. Нужны любые две вещи из трёх. Рыцарский жетон. Пастуший ревун. Лебёдка с тягача. Потом к доске.', undefined, 'h3_met'),
  h3_ask: M('Шахта. Спрашивайте.', [{ text: 'Где взять жетон?', ok: 'h3_q_pass', hideFlag: 'h3_pass' }, { text: 'Зачем ревун?', ok: 'h3_q_horn', hideFlag: 'h3_horn' }, { text: 'Где лебёдка?', ok: 'h3_q_winch', hideFlag: 'h3_winch' }, { text: 'Что в ящиках?', ok: 'h3_q_box' }, BYE]),
  h3_q_pass: M('Рыцарь Заклёпка. Третий день празднует отпуск в «Ржавом Якоре». Отпуск у него один день. Жетон на шее, под бородой.', [MORE, BYE]),
  h3_q_horn: M('Колхоз «Заря», столб у загона. Им созывали стадо, а сбегаются псы со всей округи. Заведёте у северной стены форта, и вся охрана побежит смотреть, кто там воет.', [MORE, BYE]),
  h3_q_winch: M('Автобаза, двор. Лебёдка от «Вола» висит на тали. Она этого «Вола» из болота вытаскивала вместе с болотом. Крышку люка возьмёт, только подгоните машину: к чему-то же её крепить.', [MORE, BYE]),
  h3_q_box: M('Разрядник «Гроза», установка «Метеор» и ячейки для брони. «Грозу» привезёте — она ваша, по одной на руки: такое никто не купит, а греться у него можно. Ещё там стоит броня без хозяина. Она сама уйдёт, если внутри кто-то есть.', [MORE, BYE]),
  h3_ready: M('Двух вещей хватит. Доска там же. Машину поставьте поближе: по плацу с ящиком в руках гуляют недолго.', [MORE, BYE]),
  h3_planned: M('План на доске. Берите машину с кузовом и не пейте с Заклёпкой: он потом рассказывает.', [MORE, BYE]),
  h3_going: M('Шахта открыта, а вы у меня. Кто там сейчас открывает дверь? Вот именно.'),
  h3_haul: M('На поддоне не всё, что лежало внизу. Везёте ещё или считаемся?', [{ text: 'Хватит. Считай, что есть.', ok: 'h3_sum', needFlag: 'h3_some' }, { text: 'Везём ещё.', ok: 'bye' }]),
  h3_home: M('Больше оттуда не вынести. Считаемся?', [{ text: 'Считай.', ok: 'h3_sum' }]),
  h3_sum: M('Орден берёг это от людей, я берегу от Ордена. Круг замкнулся, доля посчитана. Держите.', undefined, 'h3_sum'),
  h3_after: M('Форт ищет три ящика и одну совесть. Ящиков у меня уже нет, а второго я и не видела.', [{ text: 'Есть ещё дело?', ok: 'h4_job', needFlag: 'h4_unlocked', hideFlag: 'h4_met' }, { text: 'Синдикат нас ищет?', ok: 'heat', needFlag: 'h1_dun' }, { text: 'Что с Заклёпкой?', ok: 'h3_knightnews', needFlag: 'h3_pass' }, BYE]),
  h3_knightnews: M('Купили жетон — он пьёт дальше и всем рассказывает про щедрых людей. Уговорили — вернулся в форт и чистит картошку. Говорит, выспался.', [BYE]),
};
const CHOICE: DlgOption[] = [
  { text: 'Приказ Ворона: всё из шахты на плац, проветрить.', check: { skill: 'Красноречие', req: 55 }, ok: 'order', fail: 'paper', hideFlag: 'h3_order' },
  { text: 'Жетон рыцаря Заклёпки. Выдайте один ящик.', ok: 'one', hideFlag: 'h3_permit' }, { text: 'У вас лифт искрит.', ok: 'spark', hideFlag: 'h3_sent' }, { text: 'Расскажите, что тут хранится.', ok: 'list' }, { text: 'Работаем.', ok: 'enough' },
];
export const H3_DIALOGS: Record<string, Record<string, DlgNode>> = {
  h3_board: {
    start: D('«Шахта № 9»: плац, лифт, коридор с тремя сетками, круглый зал. Мелом подписано, чего не хватает.', [
      { text: 'Тихо: лифт, жетон и лицо попроще.', ok: 'quiet', needFlag: 'h3_two_quiet' }, { text: 'Громко: ревун у стены, потом бегом.', ok: 'loud', needFlag: 'h3_two_loud' }, { text: 'Хитро: люк, лебёдка и трос.', ok: 'trick', needFlag: 'h3_two_trick' },
      { text: 'Чего не хватает?', ok: 'need', hideFlag: 'h3_two' }, { text: 'Чем отличаются способы?', ok: 'about' }, { text: 'Как пройти сетки?', ok: 'grids' }, { text: '[Отойти]', ok: 'bye' }]),
    need: D('«Любые две: жетон у Заклёпки в салуне Брода, ревун на столбе в колхозе, лебёдка во дворе автобазы. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    about: D('«Тихо — нужен жетон. До смены четыре минуты, кладовщица считает ящики. Громко — нужен ревун. Наверху пусто, внизу стреляют. Хитро — нужна лебёдка и машина. Сеток нет, зато трос слышно. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    grids: D('«Сетка горит три секунды, гаснет на две. Или один у щита, второй идёт: гаснут все на четырнадцать секунд. Щит есть и в холле, и в зале. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    quiet: D('Стрелка на плац, к серой будке. «Говорить мало. Хмуриться можно».', undefined, 'h3_plan_quiet'),
    loud: D('Стрелка к северной стене, снаружи. «Завели — и к воротам. Ждать псов не надо».', undefined, 'h3_plan_loud'),
    trick: D('Стрелка за восточную стену, к бетонному кольцу. «Машину ближе восьми метров».', undefined, 'h3_plan_trick'),
    bye: D('Ниже обведено дважды: «Броню не продавать. Выйти в ней».'),
  },
  h3_knight: {
    start: K('О, люди! Садитесь. Заклёпка, рыцарь, в отпуске. Отпуск кончился позавчера, а я нет.', [
      { text: 'Сэр рыцарь, форт поднят по тревоге. Сдайте жетон и бегом умываться.', check: { skill: 'Красноречие', req: 50 }, ok: 'sober', fail: 'no' }, { text: '[Поставить выпивку: 200 крышек] Меняю стол на жетон.', pay: 200, ok: 'sold' },
      { text: 'Что в девятой шахте?', ok: 'nine' }, { text: 'Отдыхайте.', ok: 'bye' }]),
    no: K('По тревоге рыцарей зовут по фамилии. Моей фамилии вы не знаете. Я её сам с утра вспоминаю.', [{ text: '[Поставить выпивку: 200 крышек] Тогда просто выпьем.', pay: 200, ok: 'sold' }, { text: 'Ладно, отдыхайте.', ok: 'bye' }]),
    nine: K('Девятая? Там лежит то, что командор велел не трогать. Мы и не трогаем. Мы на него дышим и отходим.', [{ text: 'А пускают кого?', ok: 'who' }, { text: 'Отдыхайте.', ok: 'bye' }]),
    who: K('С жетоном любого. Дверь лица не видит, она довоенная, вежливая.', [{ text: 'Понятно.', ok: 'start' }]),
    sober: K('Тревога?! А я тут… Держите жетон, отметьте, что я был трезвый. Морально! Бегу!', undefined, 'h3_pass_sober'),
    sold: K('Двести крышек и моё здоровье! Берите жетон, он всё равно в суп лезет. Скажу, что потерял в бою. С закуской.', undefined, 'h3_pass_sold'),
    sold2: K('Бой продолжается. Закуска несёт потери.'), broke: K('На эти деньги тут дают понюхать. Я узнавал.'), bye: K('За Орден! …И за бармена.'),
  },
  h3_clerk: {
    start: C('Жетон вижу, рыцаря не вижу. Ладно, жетон главнее. Что выносим и по какой бумаге?', CHOICE),
    again: C('Ну? Я считаю ящики, вы меня сбиваете. Два… два…', CHOICE),
    order: C('Проветрить? Наконец-то. Я три докладные писала: пахнет грозой. Выносите все три и распишитесь в воздухе.', undefined, 'h3_order'),
    paper: C('Устный приказ — это слух. Слухи выдаёт столовая. Один ящик по жетону, остальное по бумаге.', [{ text: 'Тогда один.', ok: 'one', hideFlag: 'h3_permit' }, { text: 'Сейчас принесём бумагу.', ok: 'enough' }]),
    one: C('По жетону один ящик в одни руки. Записала. Второй возьмёте — буду кричать. Я умею.', undefined, 'h3_permit'),
    spark: C('Опять?! Я этому лифту пишу письма, а он искрит. Стойте тут, ничего не считайте без меня.', undefined, 'h3_away'),
    list: C('«Гроза» — бьёт молнией и радио портит. «Метеор» — его командор сам накрыл брезентом. Ячейки — для брони. А броня в углу без номера, значит, её нет.', [{ text: 'Как это нет?', ok: 'none' }, { text: 'Вернёмся к ящикам.', ok: 'again' }]),
    none: C('Нет номера — нет брони. Если она уйдёт, мне и списывать нечего.', [{ text: 'Вернёмся к ящикам.', ok: 'again' }]),
    enough: C('Работайте. Я считаю. Вслух.'), bye: C('Дверь за собой прикрыли? Сквозняк путает бумаги.'),
  },
};
export const plan3 = (f: F): Plan3 | null => PLANS3.find(p => f[`h3_plan_${p}`]) ?? null;
export const PREP3 = ['h3_pass', 'h3_horn', 'h3_winch'];
export const NEED3: Record<Plan3, string> = { quiet: 'h3_pass', loud: 'h3_horn', trick: 'h3_winch' };
export const ready3 = (f: F) => PREP3.filter(k => f[k]).length >= 2;
export function h3Start(npc: string, f: F): string | null {
  if (npc === 'h1_marta') return !f.h3_met ? null : f.h3_done ? 'h3_after' : f.h3_home ? 'h3_home' : f.h3_go ? 'h3_haul' : f.h3_some ? 'h3_haul' : plan3(f) ? 'h3_planned' : ready3(f) ? 'h3_ready' : 'h3_ask';
  if (npc === 'h3_knight') return f.h3_pass ? 'sold2' : null;
  if (npc === 'h3_clerk') return f.h3_permit || f.h3_order || f.h3_sent ? 'again' : null;
  return null;
}

// ——— журнал ———
export interface SiloGoal { id: string; goal: string; hint: string; at: P2[] }
/** cases — где ящики, которых нет в кузове; под землёй метка ведёт ко входу, если смотрят сверху (решает журнал) */
export function h3Goal(f: F, cases: P2[], left = 0): SiloGoal | null {
  const G = (id: string, goal: string, hint: string, ...at: P2[]): SiloGoal => ({ id, goal, hint, at });
  if (!f.h3_unlocked && !f.h3_met) return null;
  if (!f.h3_met) return G('meet', 'Спросите у Марты Копейки про третье дело', 'Она у своего стола, через шоссе от «Атом-Ойла»', MARTA.at);
  if (f.h3_done) return G('done', 'Шахта № 9 опустела, доля посчитана', '');
  if (f.h3_home) return G('sum', 'Посчитайтесь с Мартой', 'Поддон закрыт, делите добычу', MARTA.at);
  const p = plan3(f), down = p === 'trick' ? HATCH9.drop : HEAD9.out;
  if (f.h3_go) {
    const time = left > 0 ? ` До смены ${left} с` : '';
    if (!f.h3_store && p !== 'trick') return G('grids', 'Пройдите сетки к двери склада', `Сетки гаснут по очереди, а щит в холле гасит все на четырнадцать секунд.${time}`, HEAD9.out, Q.door);
    return G('haul', 'Вынесите ящики и отвезите к Марте', (p === 'trick' ? 'С ящиком встаньте под трос в середине зала: лебёдка поднимет. ' : 'С ящиком в кабину лифта, наверху — в машину. ') + (f.h3_hot ? 'Орден поднят по тревоге: чем дольше, тем больше рыцарей.' : p === 'quiet' ? `Накладная отпускает один ящик по жетону, остальные — пока занята.${time}` : 'Лебёдку скоро услышат.'), ...(cases.length ? cases : [MARTA.drop]), down, MARTA.drop);
  }
  if (p === 'quiet') return G('enter', 'Войдите в будку шахты с жетоном Заклёпки', 'Серая будка на плацу форта, между Цитаделью и казармой', [H.x, hz0 - 0.8]);
  if (p === 'loud') return G('blow', 'Заведите ревун у северной стены форта', 'Снаружи, посередине стены. Потом бегом через ворота к будке на плацу', H3_AT.post);
  if (p === 'trick') return G('hook', 'Сорвите крышку ракетного люка лебёдкой', 'Бетонное кольцо за восточной стеной форта. Машину поставьте ближе восьми метров', [HATCH9.x, HATCH9.z - 3.2]);
  if (ready3(f)) return G('plan', 'Выберите на доске Марты, как идёте в шахту', 'Доска стоит у её стола', MARTA.board);
  const need = ([['h3_pass', H3_AT.knight], ['h3_horn', H3_AT.horn], ['h3_winch', H3_AT.winch]] as [string, P2][]).filter(([k]) => !f[k]);
  return G('prep', `Подготовьтесь к шахте: осталось ${need.length - 1} из 2`, 'Жетон у рыцаря Заклёпки в салуне Брода, ревун на столбе в колхозе «Заря», лебёдка во дворе автобазы. Хватит любых двух', ...need.map(q => q[1]));
}
export const h3Log = (f: F, w: F): string[] => [
  f.h3_pass && (w.h3_knight === 'sober' ? 'Заклёпка отдал жетон и убежал в форт трезветь' : 'Жетон рыцаря выменян на выпивку'), f.h3_horn && 'Пастуший ревун у вас', f.h3_winch && 'Лебёдка тягача у вас',
  Number(w.h3_in) > 0 && `Ящиков на поддоне у Марты: ${w.h3_in}`, f.h3_done && (w.h3_end === 'clean' ? 'Орден не узнал, кто был в шахте' : 'Рыцари вас запомнили: в форте вы в розыске'),
].filter((x): x is string => !!x);
