// Что остаётся в городе после дел Z02, Z05, Z06 и Z07: люди на новых местах, развилки после развязки и цена за них.
// Последствия — apps/server/src/legends/ProgressQuests.ts (z02_truth, z02_script, z05_free, z07_*), слушатели у будки — apps/client/src/Capers.tsx
import type { DlgNode, DlgOption, NpcLook } from '../mission.ts';
import type { ProgressDweller } from './progress.ts';
import { CARAVANS, PLATEAU, PLATEAU_X0 } from './plateau.ts';

type P2 = [number, number];
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.1, mood: 'calm', ...o });
const At = (id: string, name: string, [x, z]: P2, yaw: number, look: NpcLook, o: { show?: string; gone?: string } = {}): ProgressDweller => ({ id, name, x: PLATEAU_X0 + x, z, yaw, look, talk: true, ...o });
const PRY = (o: NpcLook) => K('m', 0, 'Hair_SimpleParted', '#6a5a48', '#3a4a3a', '#c9a227', { build: 0.65, height: 0.98, ...o });
/** Где Ося торгует программками после выкупа, где Прядко собирается домой, где Сашка ждёт чемпионов */
const OSYA_AT: P2 = [-29, 95.6], PRY_AT: P2 = [CARAVANS[1][0] + 4.4, CARAVANS[1][1] + 3], SASHKA_AT: P2 = [PLATEAU.yama.x - 6.5, PLATEAU.yama.z - 13.6];
export const BUYOUT = 200;
export const CITY_AFTER_DWELLERS: ProgressDweller[] = [
  At('zt_osya', 'Ося Каплун', OSYA_AT, 0, K('m', 1, 'Hair_SimpleParted', '#2a2016', '#5e8c86', '#d9ccae', { mood: 'smile', build: 0.35, height: 0.94 }), { show: 'z05_free' }),
  At('zt_pry_thanks', 'Ростислав Прядко', PRY_AT, 0, PRY({ mood: 'smile' }), { show: 'z07_foiled' }),
  At('zt_pry_away', 'Ростислав Прядко', PRY_AT, 0, PRY({ mood: 'worried', dirt: 0.4 }), { show: 'z07_gone' }),
  At('zt_sashka', 'Сашка из Котлована', SASHKA_AT, Math.PI, K('m', 3, 'Hair_Buzzed', '#3a2a1a', '#6a5a40', '#c94f3d', { height: 0.76, build: 0.15, dirt: 0.7, mood: 'smile' }), { show: 'z06_done' }),
];
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (text = 'Понятно.'): DlgOption => ({ text, ok: 'start' }), bye = (text = 'Нам пора.'): DlgOption => ({ text, ok: 'bye' });
const os = say('Ося Каплун'), pr = say('Ростислав Прядко'), sa = say('Сашка из Котлована');
export const CITY_AFTER_DIALOGS: Record<string, Record<string, DlgNode>> = {
  zt_osya: { start: os('Программки! Честные! Вчерашний победитель напечатан сегодня, а не наоборот!', [{ text: 'Как после цеха?', ok: 'tseh' }, { text: 'Кто победит сегодня?', ok: 'tip' }, bye()]),
    tseh: os('Пальцы ещё помнят конвейер. Двести крышек вы за меня отдали, а я за себя и пятидесяти не дал бы. Программка вам всегда бесплатно.', [ok()]), tip: os('Не знаю! Первый раз в жизни не знаю, и сплю как младенец.', [ok()]), bye: os('Берите, берите. Там на обороте кроссворд.', undefined, 'bye') },
  zt_pry_thanks: { start: pr('Еду домой с казёнными облигациями и своей головой. Театр видел, больше не хочу. Спасибо, товарищи.', [{ text: 'Что скажете в Элеваторе?', ok: 'home' }, bye('Доброй дороги.')]), home: pr('Правду: павильон не куплен, деньги целы. За двадцать лет службы такого отчёта у меня ещё не было.', [ok()]), bye: pr('И вам. С земляками только осторожнее.', undefined, 'bye') },
  zt_pry_away: { start: pr('Жду конвоя. Шляпу сдал, удостоверение сдал, облигации описаны. Осталось пальто, оно моё.', [{ text: 'Что теперь с вами будет?', ok: 'fate' }, bye()]), fate: pr('Склад. Считать мешки, без права подписи. Знаете, мне и надо было считать мешки. С мешками я никогда не проигрывал.', [ok()]), bye: pr('Идите. Рядом со мной сейчас лучше не стоять.', undefined, 'bye') },
  zt_sashka: { start: sa('Это вы! Это же вы дрались! Ну, не вы, а «Метёлка»! Я на трубе сидел, всё видел!', [
      { text: 'И как тебе?', ok: 'win', needFlag: 'z06_win' }, { text: 'И как тебе?', ok: 'lose', hideFlag: 'z06_win' }, { text: 'Хочешь собирать роботов?', ok: 'build' }, bye('Держись, мелкий.')]),
    win: sa('Он как даст! А тот как ляжет! Мы теперь с пацанами в «Метёлку» играем, а «Молотом» никто быть не хочет.', [ok()]), lose: sa('Он упал. Папка сказал, нарочно, за деньги. Я ему не поверил. Скажите, что не нарочно?', [{ text: 'Бывает, что и роботы устают.', ok: 'lie' }, { text: 'Нарочно, Сашка.', ok: 'truth' }]),
    lie: sa('Я так и знал! Починим, да? Я щётку нашёл, она почти целая.', [ok()]), truth: sa('…А. Ну ладно. А я щётку для него нашёл.', [ok()]), build: sa('Я уже! Из ведра и двух вилок! Он пока не ходит. Он пока стоит грозно.', [ok()]), bye: sa('Я вырасту и тоже буду! С пилой!', undefined, 'bye') },
};
type Ext = Record<string, { who: string; options: DlgOption[]; nodes: Record<string, [text: string, end?: string, options?: DlgOption[]]> }>;
export const CITY_AFTER_EXT: Ext = {
  // Z02: экскурсия довела до вопроса — по тексту или как есть
  zp_guide: { who: 'Экскурсовод Лариса Павловна', options: [{ text: 'Вы решили, как водить дальше?', ok: 't_ask', needFlag: 'z02_done', hideFlag: ['z02_truth', 'z02_script'] }, { text: 'Как ваши группы?', ok: 't_truth', needFlag: 'z02_truth' }, { text: 'Как ваши группы?', ok: 't_script', needFlag: 'z02_script' }], nodes: {
    t_ask: ['Не решила. Вот текст Дирекции, двадцать страниц, и ни слова про монеты, цех и ту стену. Скажите вы. Вы первые, кто дошёл до конца.', undefined, [{ text: 'Рассказывайте как есть. Они сами дойдут до конца.', ok: 't_yes' }, { text: 'Читайте по тексту. Место хорошее, жалко терять.', ok: 't_no' }, ok('Решать вам.')]],
    t_yes: ['Без бумажки… Если меня уволят, пойду мороженым торговать. Группа! Начнём не с фонтана, а со стены!', 'z02_truth'], t_no: ['Да. Наверное, да. Вот, возьмите, это чаевые за полгода. Мне их за молчание и давали.', 'z02_script'],
    t_truth: ['Полные! Вчера дослушали все сорок. Дирекция прислала выговор, я прочла его вслух на третьей остановке. Аплодировали.', undefined, [ok()]], t_script: ['Слушают, кивают, уходят к рулетке. Всё по тексту. Я стала замечать, что говорю это и во сне.', undefined, [ok()]] } },
  // Z05: Осю сдали семье — из цеха его можно выкупить
  zh_osya_t: { who: 'Ося Каплун', options: [{ text: 'Сколько стоит твой долг?', ok: 't_debt', needFlag: 'z05_nina', hideFlag: 'z05_free' }], nodes: {
    t_debt: ['Осталось двести крышек. Для вас вечер за столом, для меня два года у ленты. Вы же меня сюда и… ладно. Я не в обиде. Я в обиде, но не громко.', undefined, [{ text: 'Вот двести. Уходи отсюда.', ok: 't_free', pay: BUYOUT }, ok('Нам нечем помочь.')]],
    t_free: ['Двести?! Настоящих?.. Ни одной ставки больше. Клянусь! Нет, клясться тоже брошу.', 'z05_free'], broke: ['Нету? Ну и ничего. Я считать умею, я подожду.', undefined, [ok()]] } },
};
