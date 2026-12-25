// Ограбление H1 «Золотой Телец»: контора Марты у «Атом-Ойла», две подготовки из трёх, три способа остановить караван Синдиката,
// сейф, погоня, вскрытие. Общее для сервера и клиента. Ход — apps/server/src/legends/H1.ts, вид — apps/client/src/Heists.tsx.
// Документ — docs/missions/h1-golden-calf.md. Из world.ts и mission.ts — только типы: они импортируют нас.
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import { S } from '../stages.ts';
import { bySt } from '../anchors.ts';

type P2 = [number, number];
export type Plan1 = 'loud' | 'quiet' | 'trick';
export const PLANS1: Plan1[] = ['loud', 'quiet', 'trick'];
/** Контора Марты: через шоссе от заправки */
export const MARTA = { at: bySt(-26, 4.5), table: bySt(-24.9, 4.5), board: bySt(-28.6, 8.4), drop: bySt(-20.5, 12) };
export const H1_AT = {
  courier: [466, -248] as P2, spikes: [343.4, -22] as P2, post: [1430.6, 198] as P2, trunk: [1436.4, 200.4] as P2,
  spikeRoad: [861, 46.9] as P2, stand: [925.5, 50.6] as P2, beacon: [993.9, 94] as P2, wreck: [989.6, 97] as P2, senior: [925, 43.4] as P2, yield: [992.4, 86.6] as P2,
};
/** Куда бежит курьер, если его спугнуть */
export const RUN1: P2[] = [[466, -248], [472, -241], [481, -236], [487, -222], [489, -208], [488, -190], [486, -170], [485, -150], [487, -122]];
/** Путь каравана: от Заставы Хмыря на запад; последний отрезок — своя для каждого плана остановка */
const FROM: P2[] = [[1044, 48], [1004, 48]];
export const ROUTE1: Record<Plan1, P2[]> = { loud: [...FROM, [1000, 48], [900, 46], [866, 46.8]], quiet: [...FROM, [1000, 48], [930, 46.6]], trick: [...FROM, [999.6, 52], [998, 66], [995.8, 83]] };
export const CONVOY_V = 8, CHASE_V = 17;
/** Точка на ломаной через d метров от начала; за краями — по прямой */
export function along(path: P2[], d: number): { x: number; z: number; yaw: number } {
  let left = d;
  for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], [bx, bz] = path[i], l = Math.hypot(bx - ax, bz - az); if (left <= l || i === path.length - 1) { const k = left / l; return { x: ax + (bx - ax) * k, z: az + (bz - az) * k, yaw: Math.atan2(bx - ax, bz - az) }; } left -= l; }
  return { x: path[0][0], z: path[0][1], yaw: 0 };
}
export const pathLen = (p: P2[]) => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
/** Прицеп за тягачом: сцепка, середина прицепа и место, куда сейф сгружают */
export const TRAILER1 = { hook: 5.1, mid: 7.3 };
export function hook1(p: Plan1): { hook: P2; mid: P2; drop: P2; end: { x: number; z: number; yaw: number } } {
  const r = ROUTE1[p], end = along(r, pathLen(r)), s = Math.sin(end.yaw), c = Math.cos(end.yaw), at = (f: number, side: number): P2 => [end.x + s * f + c * side, end.z + c * f - s * side];
  return { end, hook: at(-TRAILER1.hook, 0), mid: at(-TRAILER1.mid, 0), drop: at(-TRAILER1.mid, 2.4) };
}
/** Добыча каждому: отмычкой — всё, взрывом — без химии и часть купюр сгорела, Марта берёт долю */
export const LOOT1: Record<'pick' | 'boom' | 'marta', Record<string, number>> = { pick: { caps: 4500, stim: 4, radaway: 2, chem: 6 }, marta: { caps: 3600, stim: 4, radaway: 2, chem: 6 }, boom: { caps: 3000 } };
/** Замять дело с Синдикатом: крышек за единицу злости */
export const HEAT_PRICE = 300;

const B = (x: number, z: number, w: number, d: number, h: number, o: Partial<Box> = {}): Box => ({ x, z, w, d, h, kind: 'prop' as BoxKind, ...o });
export const H1_BOXES: Box[] = [
  B(...MARTA.table, 0.9, 1.9, 0.78), B(...MARTA.board, 0.3, 2.3, 2.1), B(...bySt(-28, 1.6), 1.1, 1.1, 0.9),
  ...[-1, 1].flatMap(s => [-1, 1].map(t => B(MARTA.at[0] + s * 1.9, MARTA.at[1] + t * 1.9, 0.14, 0.14, 2.5))),
  B(1433, 192.4, 4.4, 0.8, 1), B(1433, 205.2, 4.4, 0.8, 1), B(1435.6, 195.6, 1.6, 0.9, 0.8), B(1437.2, 200.4, 0.8, 1.3, 0.75),
  B(...H1_AT.wreck, 2.1, 5.1, 1.5), B(464.4, -249.6, 1.1, 1.1, 0.9),
  B(MARTA.at[0] - 1.96, MARTA.at[1], 0.12, 3.9, 1.65), B(1431.2, 194.4, 0.16, 3.1, 1.05), B(MARTA.at[0] - 1.4, MARTA.at[1] - 1.35, 0.5, 1.1, 1.3),   // пикап-приманка; ящик, на котором ждёт курьер
];

const ST = [S.hub], P = (id: string, name: string, [x, z]: P2, r = 1.8, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const H1_INTERACT: Interactable[] = [
  P('h1_board', 'Доска дел', [MARTA.board[0] + 0.9, MARTA.board[1]], 1.9, 0, { npc: 'h1_board', needs: 'h1_met', gone: 'h1_done' }),
  P('h1_spikes', 'Ящик с дорожными шипами', H1_AT.spikes, 1.8, 2, { needs: 'h1_met', gone: 'h1_spikes', work: 'take' }),
  P('h1_trunk', 'Сундук дозора: форма охраны', H1_AT.trunk, 1.8, 1.5, { needs: 'h1_met', gone: 'h1_uniform' }),
  P('h1_lay', 'Разложить шипы поперёк шоссе', H1_AT.spikeRoad, 2.4, 3, { needs: 'h1_plan_loud', gone: 'h1_go', work: 'hands' }),
  P('h1_stand', 'Надеть форму и встать на обочине', H1_AT.stand, 2.2, 1.5, { needs: 'h1_plan_quiet', gone: 'h1_go' }),
  P('h1_beacon', 'Зажечь шашку и позвать караван позывным', H1_AT.beacon, 2.2, 2, { needs: 'h1_plan_trick', gone: 'h1_go' }),
  ...PLANS1.map(p => P(`h1_hook_${p}`, 'Прицеп: снять сейф со сцепки', hook1(p).hook, 2.8, 8, { needs: `h1_at_${p}`, gone: 'h1_loose', work: 'hands' })),
  P('h1_safe', 'Сейф каравана: взяться', [0, 0], 2.3, 0.6, { needs: 'h1_loose', gone: 'h1_home' }),
  P('h1_pick', 'Сейф: вскрыть замок отмычкой', [MARTA.drop[0] + 0.9, MARTA.drop[1]], 1.5, 2, { needs: 'h1_home', gone: 'h1_done', pick: true, skill: ['Взлом', 45] }),
  P('h1_boom', 'Сейф: подложить две гранаты', [MARTA.drop[0] - 0.9, MARTA.drop[1]], 1.5, 3, { needs: 'h1_home', gone: 'h1_done', work: 'hands' }),
];

const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: Partial<NpcLook> = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, ...o });
export const H1_DWELLERS = [
  { id: 'h1_marta', name: 'Марта Копейка', x: MARTA.at[0] + 0.25, z: MARTA.at[1], yaw: Math.PI / 2, talk: true, show: 'h1_unlocked', look: L('f', 2, 'Hair_SimpleParted', '#5a4a40', '#5F5B54', '#C39A3E', { mood: 'stern', height: 0.96, build: 0.5, dirt: 0.3 }) },
  { id: 'h1_courier', name: 'Курьер Жетон', x: H1_AT.courier[0], z: H1_AT.courier[1], yaw: Math.PI / 2, talk: true, show: 'h1_cour_on', look: L('m', 1, 'Hair_Buzzed', '#4E2E1E', '#3E4F66', '#C39A3E', { mood: 'worried', height: 0.97, build: 0.3, dirt: 0.4 }) },
  { id: 'h1_post', name: 'Дозорный Счетовод', x: H1_AT.post[0], z: H1_AT.post[1], yaw: -Math.PI / 2, talk: true, show: 'h1_post_on', look: L('m', 3, 'Hair_SimpleParted', '#4E2E1E', '#3E4F66', '#C39A3E', { mood: 'stern', beard: true, height: 1.04, build: 0.8, dirt: 0.1 }) },
  { id: 'h1_senior', name: 'Старший каравана Рябой', x: H1_AT.senior[0], z: H1_AT.senior[1], yaw: 0, talk: true, show: 'h1_senior_on', look: L('m', 2, 'Hair_Buzzed', '#4A3D30', '#3E4F66', '#C39A3E', { mood: 'stern', beard: true, height: 1.05, build: 0.9, dirt: 0.2 }) },
  { id: 'h1_yield', name: 'Старший каравана Рябой', x: H1_AT.yield[0], z: H1_AT.yield[1], yaw: 0, talk: true, show: 'h1_yield_on', look: L('m', 2, 'Hair_Buzzed', '#4A3D30', '#3E4F66', '#C39A3E', { mood: 'worried', beard: true, height: 1.05, build: 0.9, dirt: 0.2 }) },
];

// ——— разговоры ———
const K = (who: string) => (text: string, options?: DlgOption[], end = 'bye', mark?: string): DlgNode => ({ who, text, ...(options ? { options } : { end }), ...(mark ? { mark } : {}) });
const M = K('Марта Копейка'), C = K('Курьер Жетон'), D = K('Дозорный Счетовод'), R = K('Старший каравана Рябой'), T = K('Доска дел');
const BACK: DlgOption = { text: 'Ещё вопрос.', ok: 'ask' }, BYE: DlgOption = { text: 'Пойдём.', ok: 'bye' };
const CHAT: DlgOption[] = [{ text: 'А правда, что «Сияние» платит вовремя?', ok: 'pay' }, { text: 'Что в сейфе-то?', ok: 'inside' }, { text: 'У вас тягач свистит. Слышите?', ok: 'whistle' }, { text: 'Там впереди дерево упало. Гляньте сами, как объехать.', ok: 'ahead', hideFlag: 'h1_sent' }, { text: 'Ладно, не держу.', ok: 'enough' }];
export const H1_DIALOGS: Record<string, Record<string, DlgNode>> = {
  h1_marta: {
    start: M('Вывеску вашу видно от самых Холмов. Марта Копейка, девять лет вела кассу Синдикату. Ушла без выходного пособия. Хочу забрать его вместе с вами.', [{ text: 'Сколько и где?', ok: 'job' }, { text: 'Почему мы?', ok: 'why' }, BYE]),
    why: M('Вы отбили налёт и никуда не уехали. А ещё у вас машины. Сейф на спине далеко не унесёшь, я считала.', [{ text: 'Так что за дело?', ok: 'job' }, BYE]),
    job: M('Караван «Золотой Телец». Раз в неделю Синдикат вывозит кассу «Прогресса» в Ржавый Брод: тягач, прицеп с сейфом и багги. Каждому из вас выйдет от трёх до четырёх с половиной тысяч.', [{ text: 'Берёмся.', ok: 'take' }, { text: 'Нет, спасибо.', ok: 'bye' }]),
    take: M('Тогда два дела до дела. Путевой лист у курьера Жетона в Броде. Шипы лежат на «Колесе», в боксе. Форма охраны — в сундуке дозора на Выставочном шоссе. Нужны любые две вещи из трёх, потом идите к доске.', undefined, 'h1_met'),
    ask: M('Спрашивайте. Вопросы бесплатно, ответы пока тоже.', [
      { text: 'Где курьер?', ok: 'q_cour', hideFlag: 'h1_sched' }, { text: 'Где шипы?', ok: 'q_spikes', hideFlag: 'h1_spikes' }, { text: 'Где форма?', ok: 'q_form', hideFlag: 'h1_uniform' }, { text: 'Что будет потом?', ok: 'q_after' }, BYE]),
    q_cour: M('Жетон ждёт у воды, на южном берегу перед мостом в Брод. Трус и сплетник. Можно уговорить, можно заплатить. Спугнёте — побежит, а бегает он плохо.', [BACK, BYE]),
    q_spikes: M('На «Колесе» боксы в северо-восточном углу, шипы там в ящике. С бандой вы, может, уже дружите. А если нет — сварим сами: десять листов стали и руки, которые знают ремонт.', [{ text: 'Сварим сами. Сталь есть.', check: { skill: 'Ремонт', req: 30 }, ok: 'weld', fail: 'weld_no' }, BACK, BYE]),
    weld: M('Кладите на стол. Острым концом не ко мне.', undefined, 'h1_weld'),
    weld_no: M('Нет, милые, это вы не шипы варите, это вы забор обижаете. Берите готовые на «Колесе».', [BACK, BYE]),
    q_form: M('Дозор стоит на Выставочном шоссе, по пути от Горы к «Прогрессу». Главный там любит бумаги и порядок. Скажете, что форму пора в стирку, — отдаст, ещё и спасибо скажет. Если складно скажете.', [BACK, BYE]),
    q_after: M('Привезёте сейф ко мне на поддон. Замок открывайте сами, или взорвите, или отдайте мне: я знаю шифр, но беру пятую часть. А Синдикат будет злиться на тех, чьи лица запомнил.', [BACK, BYE]),
    ready: M('Двух вещей хватит. Идите к доске и решайте, как берём. Караван пойдёт, как только вы займёте место.', [{ text: 'Ещё вопрос.', ok: 'ask' }, BYE]),
    planned: M('План есть, осталось не передумать. Место отмечено. Машину поставьте рядом: до меня полкилометра, а сейф весит как совесть.', [{ text: 'Ещё вопрос.', ok: 'ask' }, BYE]),
    going: M('Караван на дороге. Что вы здесь делаете? Бегом!'),
    haul: M('Сейф снят, а вы у меня без сейфа. Везите сюда, на поддон, пока его не увезли обратно.'),
    home: M('Стоит. Красавец. Замок отмычкой, гранатами с той стороны или шифром: двадцать процентов моих, зато всё цело.', [{ text: 'Открывай шифром. Пятая часть твоя.', ok: 'code' }, { text: 'Сами откроем.', ok: 'bye' }]),
    code: M('Семь, семь, четыре, один. Девять лет его крутила, во сне открою.', undefined, 'h1_marta'),
    after: M('Моё пособие я получила. Теперь у меня стол, табуретка и чистая совесть. Табуретка скрипит.', [{ text: 'Есть ещё дело?', ok: 'h2_job', hideFlag: 'h2_met' }, { text: 'Синдикат нас ищет?', ok: 'heat', needFlag: 'h1_dun' }, { text: 'Как ты ушла из Синдиката?', ok: 'left' }, BYE]),
    heat: M('Ищет. Дозор на Выставочном шоссе теперь ждёт лично вас. Заплатите им, и дело закроют: у Синдиката всё через кассу. Или отбейтесь, но тогда злости хватит ещё на раз.', [BYE]),
    left: M('Нашла в отчёте лишний ноль. Показала начальнику. Оказалось, лишний был не ноль.', [BYE]),
    bye: M('Дверь не закрывайте. Её нет.'),
  },
  h1_board: {
    start: T('«Золотой Телец»: шоссе от Заставы Хмыря на запад. Мелом подписано, чего не хватает.', [
      { text: 'Громко: шипы на шоссе и бой.', ok: 'loud', needFlag: 'h1_two_loud' }, { text: 'Тихо: в форме, отцепить сейф за спиной старшего.', ok: 'quiet', needFlag: 'h1_two_quiet' }, { text: 'Хитро: позвать на помощь их же позывным и взять на мушку.', ok: 'trick', needFlag: 'h1_two_trick' },
      { text: 'Чего не хватает?', ok: 'need', hideFlag: 'h1_two' }, { text: 'Чем отличаются способы?', ok: 'about' }, { text: '[Отойти]', ok: 'bye' }]),
    need: T('«Любые две: путевой лист у Жетона перед Бродом, шипы на «Колесе», форма у дозора на Выставочном шоссе. Без двух не ходить. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    about: T('«Громко — нужны шипы. Вся охрана ваша, все вас запомнят. Тихо — нужна форма. Не заметят — не запомнят. Хитро — нужен путевой лист, там позывной. Полкараван разойдётся смотреть, кому плохо. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    loud: T('Стрелка к участку шоссе между «Изделием» и Заставой. «Разложить шипы, самим за насыпь. Машину ближе».', undefined, 'h1_plan_loud'),
    quiet: T('Стрелка к обочине западнее съезда к Гавани. «Встать в форме, караван остановится. Один говорит, другой отцепляет».', undefined, 'h1_plan_quiet'),
    trick: T('Стрелка к брошенному пикапу у дороги на Гавань. «Шашка, позывной «Телец-три», помогите. Дальше вежливо».', undefined, 'h1_plan_trick'),
    bye: T('Мел крошится. Марта смотрит, чтобы вы его не унесли.'),
  },
  h1_courier: {
    start: C('Я никого не жду! То есть жду. Но не вас. Проходите, тут скользко.', [
      { text: 'Жетон, от Марты привет. Лист посмотрим и вернём.', check: { skill: 'Красноречие', req: 40 }, ok: 'yes', fail: 'scared' }, { text: '[Заплатить 150 крышек] Вот тебе за испуг.', pay: 150, ok: 'yes' }, { text: '[Взяться за сумку] Дай сюда.', ok: 'scared' }, { text: 'Ошиблись. Бывает.', ok: 'bye' }]),
    yes: C('От Марты? Она мне сапоги подписала, когда я без сапог был. Глядите: Застава, съезд, Брод. Позывной «Телец-три». Я вас не видел, вы меня жалели.', undefined, 'h1_sched'),
    scared: C('Караул! То есть… мама!', undefined, 'h1_run'),
    broke: C('Это сколько тут? Нет, на испуг не хватает.'), bye: C('Бывает! Со мной всё время бывает.'),
  },
  h1_post: {
    start: D('Дорога Синдиката «Сияние». Проходите не задерживаясь. Сундук не трогать, на Володю не смотреть, он нервный.', [
      { text: 'Мы из прачечной «Сияния». Форму на стирку, вот квитанция.', check: { skill: 'Красноречие', req: 45 }, ok: 'wash', fail: 'no' }, { text: '[Заплатить 200 крышек] Продайте два комплекта.', pay: 200, ok: 'sold' }, { text: 'Сундук придётся открыть. [В бой]', ok: 'fight' }, { text: 'Уже идём.', ok: 'bye' }]),
    wash: D('Наконец-то! Третью неделю пишу. Крахмалить воротники, пуговицы пересчитать. Их двадцать две. Берите в сундуке.', undefined, 'h1_form'),
    sold: D('Два комплекта, списанные. Списал я их сейчас. Берите в сундуке и не благодарите, это тоже уйдёт в отчёт.', undefined, 'h1_form'),
    no: D('В квитанции нет исходящего номера. Без исходящего — на выход. На слово я не верю даже Володе.', [{ text: '[Заплатить 200 крышек] А так?', pay: 200, ok: 'sold' }, { text: 'Тогда по-плохому. [В бой]', ok: 'fight' }, { text: 'Ушли.', ok: 'bye' }]),
    fight: D('Володя! Теперь можно!', undefined, 'h1_war'),
    open: D('Сундук открыт, забирайте форму. И квитанцию мне потом занесите, с исходящим.'),
    debt: D('А вот и вы. У «Сияния» недостача, и вся с вашими приметами. Синдикат согласен закрыть вопрос деньгами. У меня и бланк с собой.', [
      { text: '[Заплатить 300 крышек]', pay: 300, ok: 'paid', needFlag: 'h1_heat1' }, { text: '[Заплатить 600 крышек]', pay: 600, ok: 'paid', needFlag: 'h1_heat2' }, { text: '[Заплатить 900 крышек]', pay: 900, ok: 'paid', needFlag: 'h1_heat3' },
      { text: 'Мы ни при чём, у нас были мешки на головах.', check: { skill: 'Красноречие', req: 65 }, ok: 'bags', fail: 'nobags' }, { text: 'Недостача будет больше. [В бой]', ok: 'fight' }, { text: 'Подумаем.', ok: 'think' }]),
    paid: D('Принято. Дело закрыто, претензий нет. Распишитесь. И не грабьте нас больше, у меня бланки кончаются.', undefined, 'h1_paid'),
    bags: D('Мешки… В отчёте и правда «лиц не рассмотрели». Хорошо, пишу «неизвестные в мешках». Идите, пока я не перечитал.', undefined, 'h1_paid'),
    nobags: D('В отчёте мешков нет. Там есть рост, походка и цвет комбинезона. Платите.', [{ text: 'Подумаем.', ok: 'think' }, { text: 'Тогда по-плохому. [В бой]', ok: 'fight' }]),
    think: D('Думайте. Двадцать секунд — и дальше думает Володя.', undefined, 'h1_think'),
    broke: D('Не сходится. Пересчитайте и приходите. Я-то точно пересчитаю.'), bye: D('Счастливого пути. Обочину не топчите.'),
  },
  h1_senior: {
    start: R('Стоять, тягач! …Свои? Почему я вас не знаю? Позывной.', [{ text: '«Телец-три». Нас с Выставочного сняли, вас встретить.', ok: 'ok', needFlag: 'h1_sched' }, { text: 'Какой позывной, рация с утра шипит! Мы тут третий час стоим.', check: { skill: 'Красноречие', req: 40 }, ok: 'ok', fail: 'alarm' }, { text: 'Забыл.', ok: 'alarm' }]),
    ok: R('Ну, наконец прислали. Пять минут перекур. Чего хотели?', CHAT, 'bye', 'h1_known'),
    again: R('Дерева там нет. Ладно, показалось вам. Перекур кончается, говорите, что ещё.', CHAT),
    pay: R('Вовремя? Платит. Второго числа. Какого месяца, не уточняют.', CHAT), inside: R('Касса города. Я туда не заглядываю: меньше знаешь — дольше служишь.', CHAT), whistle: R('Это не тягач. Это Сёма в кабине. Он всегда свистит, когда ему страшно.', CHAT),
    ahead: R('Дерево? На шоссе? Стойте тут, у прицепа. Посмотрю.', undefined, 'h1_away'),
    enough: R('Тогда по местам. Скоро трогаемся.', undefined, 'h1_enough'),
    alarm: R('Забыл он. Ребята, это не наши! К оружию!', undefined, 'h1_alarm'), bye: R('По местам.', undefined, 'h1_enough'),
  },
  h1_yield: {
    start: R('Кому тут помогать? Пикап пустой… Э. Руки-то у вас почему заняты?', [{ text: 'Половина ваших в поле, вы на мушке. Кладите стволы и идите домой.', check: { skill: 'Красноречие', req: 35 }, ok: 'give', fail: 'no' }, { text: '[Щёлкнуть затвором] Считаю до трёх.', check: { skill: 'СИЛ', req: 6 }, ok: 'give', fail: 'no' }, { text: 'Сейф. Живо. [В бой]', ok: 'no' }]),
    give: R('До трёх не надо. Мне за этот сейф платят второго числа. Мужики, пошли пешком. Скажем, что вас было двадцать.', undefined, 'h1_give'),
    no: R('Да вы же первый раз грабите! Ребята, засада!', undefined, 'h1_alarm'), bye: R('Ну?', undefined, 'h1_enough'),
  },
};
export function h1Start(npc: string, f: Record<string, unknown>): string | null {
  if (npc === 'h1_marta') return !f.h1_met ? null : f.h1_done ? 'after' : f.h1_home ? 'home' : f.h1_loose ? 'haul' : f.h1_go ? 'going' : plan1(f) ? 'planned' : ready1(f) ? 'ready' : 'ask';
  if (npc === 'h1_post') return f.h1_dun ? 'debt' : f.h1_form_ok ? 'open' : null;
  if (npc === 'h1_senior') return f.h1_known ? 'again' : null;
  return null;
}
export const plan1 = (f: Record<string, unknown>): Plan1 | null => PLANS1.find(p => f[`h1_plan_${p}`]) ?? null;
export const PREP1 = ['h1_sched', 'h1_spikes', 'h1_uniform'];
export const ready1 = (f: Record<string, unknown>) => PREP1.filter(k => f[k]).length >= 2;
/** Какой вещи требует способ */
export const NEED1: Record<Plan1, string> = { loud: 'h1_spikes', quiet: 'h1_uniform', trick: 'h1_sched' };

// ——— журнал ———
export interface Goal1 { id: string; goal: string; hint: string; at: P2[] }
export function h1Goal(f: Record<string, unknown>, haul: P2 | null): Goal1 | null {
  const G = (id: string, goal: string, hint: string, ...at: P2[]): Goal1 => ({ id, goal, hint, at });
  if (!f.h1_unlocked && !f.h1_met) return null;
  if (!f.h1_met) return G('meet', 'Поговорите с Мартой Копейкой', 'Поставила стол через шоссе от «Атом-Ойла» и смотрит на вашу вывеску', MARTA.at);
  if (f.h1_done) return G('done', f.h1_dun ? 'Касса «Золотого Тельца» у вас. Дозор на Выставочном шоссе хочет её обратно' : 'Касса «Золотого Тельца» у вас', '');
  if (f.h1_home) return G('open', 'Вскройте сейф на поддоне у Марты', 'Отмычкой (Взлом 45), двумя гранатами или шифром Марты за пятую часть', MARTA.drop);
  if (f.h1_loose) return G('haul', 'Довезите сейф до Марты', 'Руками тяжело, вдвоём легче. С сейфом подойдите к машине и нажмите «действие». Синдикат поедет следом', haul ?? MARTA.drop, MARTA.drop);
  const p = plan1(f);
  if (f.h1_go && p) return f[`h1_at_${p}`]
    ? p === 'quiet' && !f.h1_hot ? G('hook', f.h1_away ? 'Старший ушёл вперёд. Снимайте сейф!' : 'Отвлеките старшего, а потом снимайте сейф', 'Пока один говорит с Рябым, второй у сцепки. Один — отправьте его вперёд', hook1(p).hook, H1_AT.senior)
      : p === 'trick' && f.h1_yield_on ? G('yield', 'Возьмите старшего на мушку', 'Долго он ждать не станет', H1_AT.yield) : G('hook', 'Снимите сейф с прицепа', 'Сцепка сзади тягача, снимать восемь секунд. Пусть напарник прикроет', hook1(p).hook)
    : G('wait', 'Караван идёт. Ждите на месте', 'Появится с востока, от Заставы Хмыря', hook1(p).hook);
  if (p === 'loud') return G('lay', 'Разложите шипы на Восточном шоссе', 'Между «Изделием» и Заставой Хмыря. Машину поставьте рядом', H1_AT.spikeRoad);
  if (p === 'quiet') return G('stand', 'Встаньте в форме на обочине', 'Восточное шоссе, западнее съезда к Тихой Гавани', H1_AT.stand);
  if (p === 'trick') return G('beacon', 'Зажгите шашку у брошенного пикапа', 'Дорога от шоссе к Тихой Гавани', H1_AT.beacon);
  if (ready1(f)) return G('plan', 'Выберите на доске Марты, как берёте караван', 'Доска стоит у её стола', MARTA.board);
  const left = ([['h1_sched', H1_AT.courier], ['h1_spikes', H1_AT.spikes], ['h1_uniform', H1_AT.post]] as [string, P2][]).filter(([k]) => !f[k]);
  return G('prep', `Подготовьтесь: осталось ${left.length - 1} из 2`, 'Лист у курьера перед Бродом, шипы в боксе «Колеса», форма у дозора на Выставочном шоссе. Хватит любых двух', ...left.map(q => q[1]));
}
export const h1Log = (f: Record<string, unknown>, w: Record<string, unknown>): string[] => [
  f.h1_sched && 'В путевом листе есть позывной «Телец-три»', f.h1_spikes && 'Лента шипов у вас', f.h1_uniform && 'Два комплекта формы охраны у вас', f.h1_done && (w.h1_end === 'clean' ? 'Сейф сняли так, что охрана вас не запомнила' : w.h1_end === 'give' ? 'Рябой сложил оружие и ушёл пешком' : 'Охрану каравана перебили на шоссе'),
  f.h1_done && ({ pick: 'Замок открыли отмычкой', boom: 'Сейф взорвали, часть купюр сгорела', marta: 'Марта открыла шифром и взяла пятую часть' } as Record<string, string>)[String(w.h1_how)],
].filter((x): x is string => !!x);
