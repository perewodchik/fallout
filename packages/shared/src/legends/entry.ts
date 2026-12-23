// Z01 «Входной билет»: пять способов попасть за Арку. У каждого своё место, свой человек и своё действие.
// Билет — касса; пресса — бланк у Моти, печать у Грини, портрет у Ярика и вопросы Старшины; квас — стволы в двойном дне бочки;
// труба — Пятак у Котлована и прожектор на стене; приглашение — пакет лейтенанта Охрименко для атташе Прядко.
// Ход — apps/server/src/legends/Entry.ts, вид — apps/client/src/Entry.tsx, журнал — quests.ts (z01). Документ — docs/missions/z01-entry-ticket.md
import { S } from '../stages.ts';
import type { Box } from '../world.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import type { Ride } from '../rides.ts';
import type { ProgressDweller } from './progress.ts';
import { KVASS, PLATEAU, PLATEAU_X0 } from './plateau.ts';

type P2 = [number, number];
const P = PLATEAU, Z1 = P.wall.z1;
export type EntryRoute = 'ticket' | 'guest' | 'press' | 'parts' | 'wall' | 'invite';
export const ENTRY_ROUTES: EntryRoute[] = ['ticket', 'guest', 'press', 'parts', 'wall', 'invite'];

/** Устье старого коллектора у Котлована, люк за депо, банки на верёвке, прожектор на стене, бочка наверху, где собирают стволы */
export const PIPE_IN: P2 = [P.pipe[0], P.pipe[1] - 4.3], PIPE_HATCH: P2 = [-18.5, -35.6], PIPE_CANS: P2 = [45.5, 160.5], PIPE_LAMP: P2 = [57, Z1];
export const KEG_UP: P2 = [-33, 105.6];
/** Прожектор: сколько секунд светит на трубу и сколько смотрит в сторону; банки уводят его на cans секунд */
export const PIPE_EYE = { lit: 16, away: 7, cans: 14 };
export const STARSHINA_AT: P2 = [6.2, Z1 + 2.7];
export const TICKET_LATE = 100;

export const ENTRY_BOXES: Box[] = [
  { x: PLATEAU_X0 + KEG_UP[0], z: KEG_UP[1], w: 1.1, d: 1.1, h: 1.2, kind: 'prop' },
  { x: PLATEAU_X0 + PIPE_CANS[0], z: PIPE_CANS[1] - 0.5, w: 2.4, d: 0.2, h: 1.1, kind: 'prop' },
];

const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.1, mood: 'calm', ...o });
const At = (id: string, name: string, [x, z]: P2, yaw: number, look: NpcLook, o: { show?: string; gone?: string } = {}): ProgressDweller => ({ id, name, x: PLATEAU_X0 + x, z, yaw, look, talk: true, ...o });
export const ENTRY_DWELLERS: ProgressDweller[] = [
  At('zn_starsh', 'Старшина Кнутов', STARSHINA_AT, 0, K('m', 1, 'Hair_Buzzed', '#5a4a3a', '#3e4f66', '#c9a227', { beard: true, build: 0.95, height: 1.04, mood: 'stern' }), { gone: 'z09_leader_gvozd' }),
  At('zn_pyatak', 'Пятак', [P.pipe[0] - 4, P.pipe[1] - 4.6], Math.PI * 0.85, K('m', 2, 'Hair_Buzzed', '#8a5a2a', '#6a4a30', '#c39a3e', { height: 0.78, build: 0.15, dirt: 0.75, mood: 'smile' })),
];

const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const I = (id: string, name: string, [x, z]: P2, r: number, hold: number, o: Partial<Interactable> = {}): Interactable => ({ id, name, x: PLATEAU_X0 + x, z, r, hold, stages: ST, place: true, ...o });
const wp = ([x, z]: P2): P2 => [PLATEAU_X0 + x, z];
export const ENTRY_INTERACT: Interactable[] = [
  I('zn_barrel', 'Бочка «Квас»: спрятать разобранные стволы в двойном дне', [KVASS[0] - 1.6, KVASS[1] + 1.4], 1.4, 4, { needs: 'z01_barrel' }),
  I('zn_keg', 'Пустая бочка из-под кваса: собрать свои стволы', [KEG_UP[0], KEG_UP[1] - 1.2], 1.6, 6, { needs: 'z01_barrel' }),
  I('zn_cans', 'Банки на верёвке: загреметь, чтобы прожектор ушёл', [PIPE_CANS[0], PIPE_CANS[1] + 0.5], 1.6, 0, { needs: 'z01_pipe' }),
  I('zn_pipe', 'Старый коллектор: пролезть под стеной', PIPE_IN, 1.8, 0, { to: wp([PIPE_HATCH[0], PIPE_HATCH[1] + 1.1]) }),
  I('zn_hatch', 'Люк коллектора: вылезти к Котловану', PIPE_HATCH, 1.6, 0, { to: wp([PIPE_IN[0], PIPE_IN[1] - 0.6]) }),
];
const v = ([x, z]: P2, y: number, dz = 0): [number, number, number] => [PLATEAU_X0 + x, y, z + dz];
export const ENTRY_RIDES: Record<string, Ride> = {
  zn_pipe: { in: 2.4, out: 1.8, from: [v(PIPE_IN, 0), v(PIPE_IN, 0, 1.6)], to: [v(PIPE_HATCH, -1.8), v(PIPE_HATCH, 0), v(PIPE_HATCH, 0, 1.1)], pose: 'crawl', label: 'Старый коллектор · под стеной' },
  zn_hatch: { in: 2, out: 1.8, from: [v(PIPE_HATCH, 0), v(PIPE_HATCH, -1.8)], to: [v(PIPE_IN, 0, 1.6), v(PIPE_IN, 0), v(PIPE_IN, 0, -0.6)], pose: 'climb', label: 'Старый коллектор · к Котловану' },
};

export const ENTRY_ITEMS: Record<string, ItemDef> = {
  press_blank: { id: 'press_blank', name: 'Бланк «Правды Завтра»', cat: 'key', w: 0, price: 0, desc: 'Чистый лист с шапкой газеты. Мотя вынул пачку из растопки. Не хватает печати и лица.' },
  press_stamp: { id: 'press_stamp', name: 'Печать из покрышки', cat: 'key', w: 0, price: 0, desc: 'Гриня вырезал её из протектора за пять минут. Если не вчитываться, написано почти правильно.' },
  press_photo: { id: 'press_photo', name: 'Портрет для удостоверения', cat: 'key', w: 0, price: 0, desc: 'Рисунок Ярика углём, размером с фотокарточку. Издали похоже на снимок. Вблизи похоже на Ярика.' },
  mission_list: { id: 'mission_list', name: 'Гостевой лист миссии', cat: 'key', w: 0, price: 0, desc: 'Союз Южных Общин просит пропустить сопровождающих к атташе Прядко. Турникет Арки такой лист берёт.' },
  union_packet: { id: 'union_packet', name: 'Пакет для атташе Прядко', cat: 'key', w: 0, price: 0, desc: 'Сургуч, бечёвка, печать Союза. Лейтенант просил не открывать. Прядко сидит в баре театра «Аврора».' },
};

// ——— разговоры ———
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (text = 'Понятно.'): DlgOption => ({ text, ok: 'start' }), bye = (text = 'Нам пора.'): DlgOption => ({ text, ok: 'bye' });
const kn = say('Старшина Кнутов'), py = say('Пятак');
export const ENTRY_DIALOGS: Record<string, Record<string, DlgNode>> = {
  zn_starsh: {
    start: kn('Старшина Кнутов, охрана Арки. Билет в кассе, стволы в камеру, вопросы ко мне. Лучше без вопросов.', [
      { text: 'Как попасть внутрь?', ok: 'how', hideFlag: 'zavtra_entered' },
      { text: 'Пресса. «Правда Завтра», спецвыпуск.', ok: 'q1', needFlag: 'z01_fake', hideFlag: 'z01_press' },
      { text: 'Кто тут командует, люди или роботы?', ok: 'robots' },
      { text: 'Как служба?', ok: 'by_press', needFlag: 'z01_press' }, { text: 'Старая труба у Котлована. Её стерегут?', ok: 'by_wall', needFlag: 'z01_by_wall' }, bye('Стоим, смотрим.')]),
    how: kn('По билету: сто крышек, длинное в камеру хранения. Представителям миссий по листу. Прессу пускаю без досмотра, но удостоверения смотрю сам. Глазами.', [ok()]),
    robots: kn('Железные читают правила. Я решаю, кто под них попадает. Семь лет на этих воротах, и ни разу внутри не ужинал.', [ok()]),
    q1: kn('Пресса? Ну-ка… Печать жирная. Портрет… художественный. Главный редактор у вас кто?', [
      { text: 'Директор, кто же ещё. У нас всюду Директор.', ok: 'q2' }, { text: 'Газетчица Тоня.', ok: 'bad' }, { text: 'Гордей Лучинский, основатель.', ok: 'bad' },
      { text: 'Старшина, вы статью задерживаете. Как ваша фамилия пишется?', check: { skill: 'Красноречие', req: 55 }, ok: 'q2', fail: 'bad' }]),
    q2: kn('Верно. И о чём материал?', [
      { text: 'О людях у ворот. Семь лет на посту и ни одного ужина.', ok: 'pass' }, { text: 'О том, как Сто первый сидит без хлеба.', ok: 'truth' }, { text: 'О шпионах в очереди.', ok: 'bad' }]),
    pass: kn('Про меня? …Кнутов, через «у». Проходите без досмотра, товарищи корреспонденты. И чтобы с портретом!', undefined, 'z01_press'),
    truth: kn('Про это не напечатают. Но вы напишите. Проходите, пока я не передумал, и сумки я не видел.', undefined, 'z01_press_truth'),
    bad: kn('Так я и думал. Бланк изымаю, печать тоже. Печать хорошая, оставлю себе для пропусков в столовую.', undefined, 'z01_burn'),
    by_press: kn('Стою. Статьи всё нет, а жена спрашивает. Вы уж не затягивайте.', [ok()]),
    by_wall: kn('Прожектор на стене светит шестнадцать секунд через семь. Я это никому не говорю. И вам не говорил.', [ok()]),
    bye: kn('Не задерживайте очередь.', undefined, 'bye'),
  },
  zn_pyatak: {
    start: py('Тихо. Вы внутрь или так, погулять? Внутрь можно и без кассы. Я тут дорогу знаю.', [
      { text: 'Какую дорогу?', ok: 'way', hideFlag: 'z01_pipe' }, { text: 'Как там прожектор?', ok: 'lamp', needFlag: 'z01_pipe' },
      { text: 'А если нас поймают без билета?', ok: 'caught', needFlag: 'z01_pipe' }, { text: 'Ты тут один?', ok: 'gang' }, bye('Погулять.')]),
    way: py('Старая труба, прямо за мной. Идёт под стеной, люк за депо трамваев. Сорок крышек, и я покажу, где решётка отходит. Вас двое — цена та же, я не жадный.', [
      { text: 'Вот сорок крышек.', ok: 'paid', pay: 40 }, { text: 'Мы не скажем старшине, что ты тут сидишь.', check: { skill: 'Красноречие', req: 45 }, ok: 'scared', fail: 'brave' }, ok('Дорого.')]),
    paid: py('Решётку отогнул. Теперь прожектор: как посветит и уйдёт, сразу лезьте. А вон там банки на верёвке. Один гремит, другой лезет.', undefined, 'z01_pipe'),
    scared: py('Да ладно, ладно! Отогнул уже. Прожектор уйдёт — и сразу лезьте. Банки вон там, на верёвке, если что. Злые вы.', undefined, 'z01_pipe'),
    brave: py('А кто вам тогда покажет, где решётка отходит? Старшина? Сорок крышек.', [{ text: 'Держи.', ok: 'paid', pay: 40 }, ok('Подумаем.')]),
    broke: py('А крышек-то нет! Приходите с крышками.', [ok()]),
    lamp: py('Светит долго, отворачивается ненадолго. Банки гремят — он на них смотрит. Кого высветит, у того старшина забирает сорок крышек. С меня уже нечего.', [ok()]),
    caught: py('В казино и в Шпиль без билета не пустят: там швейцары. А счётчица у Арки продаёт билет задним числом, если стыдно станет.', [ok()]),
    gang: py('Нас двадцать! …Ну, одиннадцать. Я главный, потому что у меня шапка была. Шапку украли свои же.', [ok()]),
    bye: py('Меня тут не было.', undefined, 'bye'),
  },
};
type Ext = Record<string, { who: string; options: DlgOption[]; nodes: Record<string, [text: string, end?: string, options?: DlgOption[]]> }>;
/** Что Z01 добавляет знакомым людям (extendTalks в places.ts) */
export const ENTRY_EXT: Ext = {
  // штраф и розыск постовых гасят здесь: другого места в городе нет
  zp_sber: { who: 'Кассир Римма Аркадьевна', options: [{ text: 'Мы насчёт штрафа. Постовые нас ищут.', ok: 'n_fine', needFlag: 'zavtra_wanted' }], nodes: {
    n_fine: ['Штраф гасится здесь, жетонами, без сдачи. Четвертной минимум: бумага тоже денег стоит.', undefined, [{ text: 'Гасим.', ok: 'n_paid' }, { text: 'Позже.', ok: 'start' }]], n_paid: ['Квитанцию носите при себе. Постовые грамотные, но забывчивые.', 'z01_fine'] } },
  zf_junk: { who: 'Старьёвщик Мотя', options: [{ text: 'Есть бланки «Правды Завтра»?', ok: 'n_blank', needFlag: 'z01_seen', hideFlag: ['z01_blank', 'z01_press'] }], nodes: {
    n_blank: ['Пачка из растопки, с шапкой, чистые. Удостоверения рисовать? Пятнадцать крышек лист. Печать вам Гриня-шинник вырежет, у него рука твёрдая.', undefined, [{ text: 'Беру лист.', ok: 'n_got', pay: 15 }, ok('Не надо.')]],
    n_got: ['Аккуратнее, он один раз уже горел. И лицо туда надо. Студент в очереди у кассы рисует, за еду.', 'z01_blank'] } },
  zf_tires: { who: 'Шинник Гриня', options: [{ text: 'Вырежьте печать газеты.', ok: 'n_stamp', needFlag: 'z01_blank', hideFlag: ['z01_stamp', 'z01_press'] }], nodes: {
    n_stamp: ['Из протектора? Двадцать крышек. Букву «щ» режу отдельно, она вечно отваливается.', undefined, [{ text: 'Режьте.', ok: 'n_cut', pay: 20 }, { text: 'Дайте нож, вырежем сами.', check: { skill: 'Ремонт', req: 45 }, ok: 'n_self', fail: 'n_thumb' }, ok('Дорого.')]],
    n_cut: ['Готово. В «Правде» одна буква наоборот. Кто читает печати?', 'z01_stamp'], n_self: ['Гляди-ка, ровно. Идите ко мне в подмастерья, колёса резать.', 'z01_stamp'],
    n_thumb: ['Это «Правда»? Это «Павда». И палец ваш. Давайте я, двадцать крышек.', undefined, [{ text: 'Режьте вы.', ok: 'n_cut', pay: 20 }, ok('Потом.')]] } },
  zf_queue3: { who: 'Студент Ярик', options: [{ text: 'Нарисуете нас? Как на фотокарточке.', ok: 'n_draw', needFlag: 'z01_blank', hideFlag: ['z01_photo', 'z01_press'] }], nodes: {
    n_draw: ['Углём? Десять крышек. И подержите мою очередь, пока рисую, а то Капитолина займёт.', undefined, [{ text: 'Держим. Рисуй.', ok: 'n_done', pay: 10 }, ok('Не сейчас.')]],
    n_done: ['Уши убрал, так солиднее. И учтите: Старшина спросит про главного редактора. Там на всё один ответ: Директор.', 'z01_photo'] } },
  zf_kvass: { who: 'Квасница Раиса', options: [{ text: 'Вашу бочку наверх пускают без досмотра?', ok: 'n_how', needFlag: 'z01_seen', hideFlag: 'z01_barrel' }, { text: 'Что с нашим грузом?', ok: 'n_load', needFlag: 'z01_barrel' }], nodes: {
    n_how: ['Кто же квас обыскивает. У бочки двойное дно, раньше там лёд лежал. Теперь место свободное. Полсотни, и я ничего не видела.', undefined, [{ text: 'Вот пятьдесят крышек.', ok: 'n_deal', pay: 50 }, ok('Мы подумаем.')]],
    n_deal: ['Разберите на части, заверните, кладите с той стороны. Пустую бочку ставят наверху у стены, слева от Арки. Там и соберёте.', 'z01_barrel'],
    n_load: ['Едет вместе с квасом. Наверху бочка у стены, слева от Арки. Стволы пахнуть будут, зато без бумажек.', undefined, [ok()]] } },
  zf_buy_union: { who: 'Лейтенант Охрименко', options: [{ text: 'Нам нужно внутрь. Без кассы и по бумаге.', ok: 'n_list', needFlag: 'z01_seen', hideFlag: ['z01_list', 'z07_done'] }, { text: 'Пакет ушёл к Баргузиным.', ok: 'n_sold', needFlag: 'z01_packet_sold' }], nodes: {
    n_list: ['Наверху сидит наш атташе, Прядко. Ему нужен пакет, а мой курьер третий день лежит у доктора Ады. Отнесёте — впишу вас в лист миссии.', undefined, [{ text: 'Впишите. Пакет отдадим лично.', ok: 'n_go' }, { text: 'А что в пакете?', ok: 'n_what' }, ok('Поищите других.')]],
    n_what: ['Сургуч в пакете. Под сургучом не ваше дело. Берёте?', undefined, [{ text: 'Берём.', ok: 'n_go' }, ok('Нет.')]],
    n_go: ['Лист на турникете покажете, оружие сдадите. Прядко найдёте в баре «Авроры». Пакет не вскрывать.', 'z01_list'],
    n_sold: ['Знаю. Баргузины уже прислали мне копию, с наценкой. Больше я вас никуда не впишу.', undefined, [ok()]] } },
  zh_pryadko: { who: 'Ростислав Прядко', options: [{ text: 'Вам пакет от лейтенанта Охрименко.', ok: 'n_packet', needFlag: 'z01_list', hideFlag: ['z01_packet', 'z01_packet_sold'] }], nodes: {
    n_packet: ['С печатью… Целой! Жалованье за два месяца и записка: «Не играй». Поздно, товарищи. Но спасибо. Вот вам за честность, пока есть.', 'z01_packet'] } },
  zf_ilya: { who: 'Илья Баргузин', options: [{ text: 'У нас пакет Союза. Сколько дадите?', ok: 'n_sell', needFlag: 'z01_list', hideFlag: ['z01_packet', 'z01_packet_sold'] }], nodes: {
    n_sell: ['С целым сургучом? Полтораста жетонов. Прядко скажете, что потеряли, он в это поверит. Он во всё верит.', undefined, [{ text: 'По рукам.', ok: 'n_deal' }, ok('Нет, отнесём ему.')]],
    n_deal: ['Приятно работать с людьми без предрассудков. Мама будет довольна.', 'z01_packet_sold'] } },
  zo_emma: { who: 'Счётчица Эмма Карловна', options: [{ text: 'Мы прошли… мимо турникета.', ok: 'n_late', needFlag: 'z01_by_wall' }], nodes: {
    n_late: ['Вижу, что мимо: на табло щелчка не было. Билет задним числом — сто крышек, и я вас сосчитаю. Порядок должен сойтись.', undefined, [{ text: 'Вот сто крышек.', ok: 'n_paid', pay: TICKET_LATE }, ok('Мы ещё погуляем.')]],
    n_paid: ['Щёлк. Теперь вы есть. Билет не теряйте, швейцары спрашивают.', 'z01_late'], broke: ['Без ста крышек вас по-прежнему нет.', undefined, [ok()]] } },
};
/** Вставить новые строки перед последней («уйти»); узлы разговора, которые уже есть, не меняются */
export function extendTalks(all: Record<string, Record<string, DlgNode>>, ext: Ext, what: string): Record<string, Record<string, DlgNode>> {
  const out = { ...all };
  for (const [id, x] of Object.entries(ext)) {
    const tree = out[id], o = tree?.start?.options; if (!o) throw new Error(`${what}: нет разговора ${id}`);
    out[id] = { ...Object.fromEntries(Object.entries(x.nodes).map(([k, [text, end, options]]) => [k, { who: x.who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) }])), ...tree, start: { ...tree.start, options: [...o.slice(0, -1), ...x.options, o[o.length - 1]] } };
  }
  return out;
}
