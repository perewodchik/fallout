// Z09 «Сто первый»: четыре исхода голодного бунта, и каждый — на своём месте.
// Накормить: мешки у дома Баргузиных отнести Аде. Ада и Устав: разговор со Старшиной у Арки. Повести: счёт до десяти и бой у турникетов.
// Сдержать: Книга Баргузиных. Ход — apps/server/src/legends/Uprising.ts, вид — apps/client/src/Uprising.tsx. Документ — docs/missions/z09-hundred-first.md
import { S } from '../stages.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import type { ProgressDweller } from './progress.ts';
import { PLATEAU, PLATEAU_X0 } from './plateau.ts';

type P2 = [number, number];
const Z1 = PLATEAU.wall.z1;
export const FLOUR_SACKS = 4;
/** Мешки с печатью Союза у задней стены дома № 7; полевая кухня; щиток пулемёта на устое; сам пулемёт */
export const FLOUR_AT: P2 = [44.2, -13.4], KITCHEN_AT: P2 = [-14, 126], GUN_BOX: P2 = [-13.2, Z1 + 2.2], GUN_AT: P2 = [12.6, Z1 + 3];
/** Откуда выходят постовые: первая линия перед турникетами, вторая — с флангов; где встают люди Гвоздя */
export const POSTS_A: P2[] = [[-6, 114], [-2, 113.6], [2.4, 113.6], [6, 114], [9, 114.4]], POSTS_B: P2[] = [[-20, 114], [20, 114.5], [-22, 117], [22, 118]], SLUM_LINE: P2[] = [[-3, 125], [1, 126], [4, 124.6]];
/** Толпа у Арки, пока Сто первый голодает: [x, z, злая ли волна] */
export const HUNGRY: [number, number, boolean][] = [[-9, 121, false], [-7.2, 122.4, false], [-4.6, 121.6, false], [-2.4, 123.2, false], [5.6, 122.2, false], [7.8, 121.2, false], [9.2, 123.6, false],
  [-10.4, 124.2, true], [-5.8, 124.6, true], [-1, 121.4, true], [2.4, 121.8, true], [4.2, 124.6, true], [10.6, 122.6, true], [-12, 122, true]];
export const COUNTDOWN = 12;

const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.1, mood: 'calm', ...o });
const At = (id: string, name: string, [x, z]: P2, yaw: number, look: NpcLook, o: { show?: string; gone?: string } = {}): ProgressDweller => ({ id, name, x: PLATEAU_X0 + x, z, yaw, look, talk: true, ...o });
const ADA = K('f', 1, 'Hair_SimpleParted', '#3a2a1a', '#e8e4d8', '#5e8c86', { build: 0.45, mood: 'worried', dirt: 0.3 }), GVOZD = K('m', 3, 'Hair_Buzzed', '#1a1410', '#3a3a30', '#c94f3d', { build: 0.55, dirt: 0.6, mood: 'stern', height: 0.98 });
export const UPRISING_DWELLERS: ProgressDweller[] = [
  At('zs_ada', 'Доктор Ада Кесс', [3.9, 114.9], Math.PI, ADA, { show: 'z09_walk' }),
  At('zs_gvozd', 'Лёха «Гвоздь» Пряхин', [0.6, 122.6], Math.PI, GVOZD, { show: 'z09_march', gone: 'z09_fight' }),
  // что осталось после: повариха у полевой кухни, прачка у фонтана, дежурный Сто первого вместо Старшины, Шило у дома Баргузиных
  At('zs_cook', 'Повариха Клава', [KITCHEN_AT[0], KITCHEN_AT[1] - 1.5], 0, K('f', 2, 'Hair_SimpleParted', '#6a5040', '#d9ccae', '#b8644e', { build: 0.85, dirt: 0.35, mood: 'smile' }), { show: 'z09_fed' }),
  At('zs_walker', 'Мойщица Рая', [-7.4, 90], Math.PI / 2, K('f', 3, 'Hair_Long', '#2a1810', '#6a7a8a', '#d8c8a0', { dirt: 0.5, mood: 'smile' }), { show: 'z09_leader_ada' }),
  At('zs_guard', 'Дежурный Сто первого', [6.2, Z1 + 2.7], 0, K('m', 2, 'Hair_Buzzed', '#2a1a10', '#5a4a3a', '#c94f3d', { build: 0.7, dirt: 0.6 }), { show: 'z09_leader_gvozd' }),
  At('zs_shilo', 'Шило, правая рука Гвоздя', [40, -2.2], Math.PI, K('m', 1, 'Hair_Buzzed', '#3a2a1a', '#4a3a30', '#c94f3d', { build: 0.4, dirt: 0.65, mood: 'smile' }), { show: 'z09_calmed' }),
];
const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const I = (id: string, name: string, [x, z]: P2, r: number, hold: number, o: Partial<Interactable> = {}): Interactable => ({ id, name, x: PLATEAU_X0 + x, z, r, hold, stages: ST, place: true, ...o });
export const UPRISING_INTERACT: Interactable[] = [
  I('zs_flour', 'Мешки с печатью Союза: взвалить на плечо', [FLOUR_AT[0], FLOUR_AT[1] - 1], 1.8, 2.5, { needs: 'z09_flour', gone: 'z09_flour_out' }),
  I('zs_gun', 'Щиток пулемёта: выдернуть предохранители', [GUN_BOX[0], GUN_BOX[1] + 0.7], 1.5, 4, { needs: 'z09_march', gone: 'z09_gun_off' }),
];
export const UPRISING_ITEMS: Record<string, ItemDef> = {
  union_flour: { id: 'union_flour', name: 'Мешок муки с печатью Союза', cat: 'key', w: 12, price: 0, desc: 'Хлеб Сто первого километра, снятый с каравана на Серпантине. Тяжёлый. Отнесите доктору Аде к клинике.' },
};
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (text = 'Понятно.'): DlgOption => ({ text, ok: 'start' }), bye = (text = 'Нам пора.'): DlgOption => ({ text, ok: 'bye' });
const ad = say('Доктор Ада Кесс'), gv = say('Лёха «Гвоздь» Пряхин'), kl = say('Повариха Клава'), ra = say('Мойщица Рая'), de = say('Дежурный Сто первого');
export const UPRISING_DIALOGS: Record<string, Record<string, DlgNode>> = {
  zs_ada: {
    start: ad('Халат на мне, устав у вас. Говорите со Старшиной вы: меня он перебивает.', [{ text: 'Что ему сказать?', ok: 'hint' }, bye('Сейчас.')]),
    hint: ad('Правило шесть: «Выставка открыта для всех граждан». Про билет там ни слова. И дайте ему условие, а не обещание: он служака, условия любит.', [ok()]),
    bye: ad('Только спокойно. За спиной у нас все голодные.', undefined, 'bye'),
  },
  zs_gvozd: {
    start: gv('Все пришли. Стволы роздал, лишних нет. Скажешь — пойдём.', [
      { text: 'Начинаем.', ok: 'go' }, { text: 'Что там за пулемёт?', ok: 'gun', hideFlag: 'z09_gun_off' }, { text: 'Сначала поговорим со Старшиной.', ok: 'talk' }, { text: 'Отбой. Уводи людей.', ok: 'back' }, bye('Подожди.')]),
    go: gv('Сто первый! Этот свет наш, мы его моем каждое утро! За мной, к турникетам!', undefined, 'z09_go'),
    gun: gv('На правом устое, под козырьком. Питание идёт через щиток у левого. Кто-то выдернет пробки — половина дела сделана.', [ok()]),
    talk: gv('Попробуй. Он считает до десяти и всё время сбивается. Пока считает, ещё слышит.', [ok()]),
    back: gv('Отбой?.. Ладно. Но завтра они злее будут, и я тоже.', undefined, 'z09_back'), bye: gv('Ждём. Недолго.', undefined, 'bye'),
  },
  zs_cook: { start: kl('Мука союзная, печка трофейная, руки мои. Берите лепёшку, вы их сюда и привезли. Очередь? Это не очередь, это соседи.', [{ text: 'Дайте одну.', ok: 'eat' }, bye('Мы сыты.')]), eat: kl('Горячая, не хватайте. Дети уже по второй съели, а я делаю вид, что не считаю.', undefined, 'z09_eat'), bye: kl('Сытые! Слышали, люди? Уже и такие бывают.', undefined, 'bye') },
  zs_walker: { start: ra('Семь лет мою этот проспект по ночам. А днём сегодня первый раз. Он, оказывается, цветной.', [{ text: 'Как прошли?', ok: 'how' }, bye('Гуляйте.')]), how: ra('Через служебные, с девяти до шести. Старшина каждому говорит «правило шесть» и вздыхает.', [ok()]), bye: ra('Погуляю. Потом всё равно мыть.', undefined, 'bye') },
  zs_guard: { start: de('Проходим, проходим. Билетов нет, турникет погнут, старшина в отпуске. Навсегда.', [{ text: 'И как вам наверху?', ok: 'how' }, bye('Держитесь.')]), how: de('Хлеб нашли. Двести ящиков, половина с плесенью. Им было не жалко, что сгнило. Вот это я не забуду.', [ok()]), bye: de('Держимся.', undefined, 'bye') },
  zs_shilo: { start: say('Шило, правая рука Гвоздя')('Гвоздь внутри. Третий час разговаривает. Стёкла пока целы, значит, слушают.', [{ text: 'А Арка?', ok: 'arch' }, bye('Стой, стой.')]), arch: say('Шило, правая рука Гвоздя')('Арка ни при чём. Железные делают, что велят. А велят вот из этого окна. Он каждый день читает им вслух фамилию из Книги. Сегодня Пряхина.', [ok()]), bye: say('Шило, правая рука Гвоздя')('Я на стрёме. Никто и не прячется, но так привычнее.', undefined, 'bye') },
};
type Ext = Record<string, { who: string; options: DlgOption[]; nodes: Record<string, [text: string, end?: string, options?: DlgOption[]]> }>;
export const UPRISING_EXT: Ext = {
  zf_ada: { who: 'Доктор Ада Кесс', options: [{ text: 'Мука у нас. Все четыре мешка.', ok: 's_flour', needFlag: 'z09_flour_out', hideFlag: 'z09_done' }], nodes: {
    s_flour: ['Поставьте сюда. …Настоящая. Клава, растапливай! Нет, я не плачу, это мука.', 'z09_fed'] } },
  zn_starsh: { who: 'Старшина Кнутов', options: [
    { text: 'Устав Выставки, правило шесть.', ok: 's_six', needFlag: 'z09_walk', hideFlag: ['z09_done', 'z09_shut'] }, { text: 'Дослушайте нас. Правило шесть.', ok: 's_shut', needFlag: 'z09_shut', hideFlag: 'z09_done' },
    { text: 'Они голодные, а вас пятеро. Откройте сами.', ok: 's_open', needFlag: 'z09_march', hideFlag: ['z09_done', 'z09_fight'] },
    { text: 'Как ходит Сто первый?', ok: 's_after', needFlag: 'z09_leader_ada' }], nodes: {
    s_six: ['Правил двенадцать. Какое шестое, помню. А вы?', undefined, [{ text: '«Выставка открыта для всех граждан».', ok: 's_cit' }, { text: '«Не сорить и не плевать».', ok: 's_slip' }, { text: '«Оружие сдают на входе».', ok: 's_slip' }]],
    s_cit: ['Граждане — это те, у кого билет.', undefined, [{ text: 'Где в правиле слово «билет»? Прочтите вслух.', ok: 's_word' }, { text: 'У них нет денег на билет!', ok: 's_slip' }]],
    s_word: ['«Открыта. Для всех. Граждан». …Семь лет читаю, и ни разу не дочитал. А если они фонтан вынесут?', undefined, [{ text: 'Днём, с девяти до шести, без железа. За порядок отвечает доктор Кесс.', ok: 's_yes' }, { text: 'Не вынесут. Обещаем.', ok: 's_slip' }]],
    s_yes: ['Условия вижу. Подпись вижу. Служебные ворота, с девяти до шести! И халат в журнал запишите.', 'z09_ada_done'],
    s_slip: ['Вот и поговорили. Устав с собой носят, а не наизусть врут. Отойдите за черту.', 'z09_slip'],
    s_shut: ['На сегодня приём окончен. Завтра, товарищи. По уставу.', undefined, [ok()]],
    s_open: ['Пятеро. А за ними сколько? …Мне за эти ворота платят двенадцать крышек в день.', undefined, [{ text: 'За двенадцать крышек не умирают. Снимайте засов.', check: { skill: 'Красноречие', req: 60 }, ok: 's_gate', fail: 's_no' }, ok('Подумайте.')]],
    s_gate: ['Ребята, дубинки на землю. Засов снят. Я ничего не открывал, оно само.', 'z09_opened'], s_no: ['Присягал я не за крышки. Отойдите от черты, я начинаю считать.', 'z09_go'],
    s_after: ['Тихо ходит. Метут за собой. Вчера один мне книгу отзывов вернул, исправил две ошибки.', undefined, [ok()]] } },
};
