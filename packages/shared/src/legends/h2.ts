// Ограбление H2 «Первый Атомный»: довоенный банк у башни «Купол-Строй», где Синдикат держит золото. Две подготовки из трёх, три способа,
// атомный замок, три ящика золота, погоня. Общее для сервера и клиента. Ход — apps/server/src/legends/H2.ts, вид — apps/client/src/Bank.tsx.
// Документ — docs/missions/h2-first-atomic-bank.md. Из world.ts и mission.ts — только типы: они импортируют нас.
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, Interactable, NpcLook } from '../mission.ts';
import { S } from '../stages.ts';
import { MARTA } from './h1.ts';

type P2 = [number, number];
export type Plan2 = 'loud' | 'quiet' | 'trick';
export const PLANS2: Plan2[] = ['loud', 'quiet', 'trick'];
/** Здание: зал, служебный коридор, хранилище, люк. Парадная дверь — на восток, к дороге и башне */
export const BANK = { x0: 904, x1: 926, z0: 321, z1: 339, h: 4.2, t: 0.4, part: 915, vault: 909.4, cell: 326.6, x: 915, z: 330 };
export const H2_AT = {
  stop: [1150.2, 42.65] as P2, desk: [916.55, 331.4] as P2,                                    // управляющий: на остановке и потом на работе
  coil: [889.6, 119] as P2, sw1: [883.4, 122.6] as P2, sw2: [896.6, 122.6] as P2,              // подстанция
  cutter: [1127.4, 348.4] as P2, crewPanel: [1115.4, 349.6] as P2,                             // ремонтный участок трубопровода
  shield: [926.75, 334.6] as P2, door: [927.2, 330] as P2, manhole: [900.6, 341.4] as P2, inside: [905.4, 323.4] as P2,
  staff: [915, 323.7] as P2, vault: [909.4, 332.2] as P2, gate: [911.7, 321] as P2, grate: [906.7, 326.6] as P2,
  boss: [919.2, 326.2] as P2, art: [904.2, 336.2] as P2, out: [933, 330] as P2,
};
export const GOLD2 = ['h2_g1', 'h2_g2', 'h2_g3'];
/** Где ящики стоят в хранилище */
export const GOLD_AT: P2[] = [[905.2, 329.2], [905.2, 331.4], [905.2, 333.6]];
/** Каждому: за само дело и за каждый довезённый ящик */
export const PAY2 = { base: 1500, crate: 2500 };
/** Замок хранилища: сколько крутится сам, сколько с картой управляющего и сколько снимает один поворот маховика, с */
export const LOCK2 = { free: 90, card: 45, crank: 9 };

const B = (x: number, z: number, w: number, d: number, h: number, o: Partial<Box> = {}): Box => ({ x, z, w, d, h, kind: 'prop' as BoxKind, ...o });
const K = BANK, wx = (z: number, a: number, b: number, h = K.h, t = K.t) => B((a + b) / 2, z, b - a, t, h), wz = (x: number, a: number, b: number, h = K.h, t = K.t) => B(x, (a + b) / 2, t, b - a, h);
export const H2_BOXES: Box[] = [
  wx(K.z0, K.x0 - 0.2, 910), wx(K.z0, 913.4, K.x1 + 0.2), wx(K.z1, K.x0 - 0.2, K.x1 + 0.2), wz(K.x0, K.z0, K.z1), wz(K.x1, K.z0, 329), wz(K.x1, 331, K.z1),   // наружные стены: ворота на север, дверь на восток
  wz(K.part, K.z0, 323), wz(K.part, 324.4, K.z1), wz(K.vault, K.z0, 331, K.h, 0.8), wz(K.vault, 333.4, K.z1, K.h, 0.8), wx(K.cell, K.x0, 906), wx(K.cell, 907.4, K.vault),
  B(916, 331.4, 0.7, 8.6, 1.1),                                                                                                     // касса: прилавок вдоль перегородки
  B(923.4, 324, 2.2, 0.7, 0.5), B(923.4, 336, 2.2, 0.7, 0.5), B(921, 337.9, 1.6, 0.8, 1), B(925.2, 322.2, 0.7, 0.7, 0.9), B(925.2, 337.8, 0.7, 0.7, 0.9),   // скамьи, стойка для бланков, кадки
  B(913.9, 328, 0.9, 1.9, 0.78), B(910.3, 337.9, 0.9, 1.4, 2), B(904.6, 337.6, 0.7, 1.9, 2.1), B(907.6, 338.4, 1.6, 0.6, 2.1),           // стол охраны, шкаф, стеллажи хранилища
  ...[326, 334].map(z => B(928.6, z, 0.6, 0.6, 3.6)),                                                                                 // колонны портика
  B(H2_AT.coil[0], 117.6, 2.2, 1.5, 1.9), B(H2_AT.sw1[0], 121.7, 0.5, 0.4, 1.5), B(H2_AT.sw2[0], 121.7, 0.5, 0.4, 1.5),           // подстанция
  B(H2_AT.cutter[0] + 1.1, 348.4, 0.8, 1.2, 1), B(H2_AT.crewPanel[0] - 0.8, 349.6, 0.5, 0.9, 1.5),                                        // резак на тележке, пульт бригады
];
/** Двери банка: коробка стоит, пока знак не поднят (h2Shut) */
export const H2_DOORS: Record<'front' | 'staff' | 'vault' | 'gate' | 'grate', Box> = {
  front: wz(K.x1, 329, 331, 2.6, 0.24), staff: wz(K.part, 323, 324.4, 2.4, 0.2), vault: wz(K.vault, 331, 333.4, 2.8, 0.6), gate: wx(K.z0, 910, 913.4, 3, 0.2), grate: wx(K.cell, 906, 907.4, 2.2, 0.16),
};
type F = Record<string, unknown>;
/** Какие двери закрыты. После дела банк открыт: управляющий на работе либо просто некому запереть */
export const h2Shut = (f: F) => (Object.keys(H2_DOORS) as (keyof typeof H2_DOORS)[]).filter(k => !f.h2_done && !{ front: f.h2_front, staff: f.h2_staff, vault: f.h2_vault, gate: f.h2_gate, grate: f.h2_cut1 && f.h2_cut2 }[k]);
export const H2_REGIONS = [
  { id: 'h2_hall', x0: K.part + 0.2, x1: K.x1, z0: K.z0, z1: K.z1, door: [K.x1, 330] as P2, out: [1, 0] as P2 },
  { id: 'h2_corr', x0: K.vault + 0.4, x1: K.part, z0: K.z0, z1: K.z1, door: [K.part, 323.7] as P2, out: [1, 0] as P2, in: 'h2_hall' },
  { id: 'h2_vault', x0: K.x0, x1: K.vault, z0: K.cell, z1: K.z1, door: [K.vault, 332.2] as P2, out: [1, 0] as P2, in: 'h2_corr' },
];

const ST = [S.hub], P = (id: string, name: string, [x, z]: P2, r = 1.8, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const H2_INTERACT: Interactable[] = [
  P('h2_board', 'Доска дел', [MARTA.board[0] + 0.9, MARTA.board[1]], 1.9, 0, { npc: 'h2_board', needs: 'h2_met', gone: 'h2_done' }),
  P('h2_sw1', 'Подстанция: опустить левый рубильник', H2_AT.sw1, 1.6, 1, { needs: 'h2_met', gone: 'h2_jam', work: 'hands' }),
  P('h2_sw2', 'Подстанция: опустить правый рубильник', H2_AT.sw2, 1.6, 1, { needs: 'h2_met', gone: 'h2_jam', work: 'hands' }),
  P('h2_coil', 'Трансформатор: снять разрядник', H2_AT.coil, 1.9, 3, { needs: 'h2_met', gone: 'h2_jam', work: 'hands' }),
  P('h2_crew', 'Пульт бригады: отпустить на обед', H2_AT.crewPanel, 1.7, 0, { needs: 'h2_crew_on', hack: true, skill: ['Наука', 40] }),
  P('h2_torch', 'Тележка: взять плазменный резак', H2_AT.cutter, 1.8, 2, { needs: 'h2_met', gone: 'h2_cutter', work: 'take' }),
  P('h2_shield', 'Щит банка: включить глушилку', H2_AT.shield, 1.8, 3, { needs: 'h2_plan_loud', gone: 'h2_go', work: 'hands' }),
  P('h2_enter', 'Надеть куртки инкассаторов и показать карту', H2_AT.door, 1.9, 1.5, { needs: 'h2_plan_quiet', gone: 'h2_go' }),
  P('h2_down', 'Люк: спуститься в коллектор под банком', H2_AT.manhole, 1.8, 2, { needs: 'h2_plan_trick', gone: 'h2_done' }),
  P('h2_up', 'Скобы: вылезти наружу', H2_AT.inside, 1.4, 1.5, { needs: 'h2_met' }),
  P('h2_staffdoor', 'Служебная дверь: открыть', [H2_AT.staff[0] + 0.9, H2_AT.staff[1]], 1.6, 4, { needs: 'h2_go', gone: 'h2_staff', work: 'hands' }),
  P('h2_lockon', 'Хранилище: запустить атомный замок', [K.vault + 1.3, 330.2], 1.6, 1.5, { needs: 'h2_staff', gone: 'h2_lock' }),
  P('h2_crank', 'Хранилище: крутить маховик', [K.vault + 1.3, 334.4], 1.6, 3, { needs: 'h2_spin', gone: 'h2_vault', work: 'hands' }),
  P('h2_grate1', 'Решётка: резать левые прутья', [905.7, K.cell - 0.8], 1.2, 12, { needs: 'h2_go', gone: 'h2_cut1', work: 'hands' }),
  P('h2_grate2', 'Решётка: резать правые прутья', [907.7, K.cell - 0.8], 1.2, 12, { needs: 'h2_go', gone: 'h2_cut2', work: 'hands' }),
  P('h2_wheel', 'Хранилище: открыть дверь изнутри', [K.vault - 1.2, 332.2], 1.7, 4, { needs: 'h2_inner', gone: 'h2_vault', work: 'hands' }),
  P('h2_lever', 'Ворота инкассации: поднять', [913.9, 321.9], 1.5, 2, { needs: 'h2_open', gone: 'h2_gate', work: 'hands' }),
  P('h2_art', 'Снять со стены картину', [K.x0 + 1.1, 335.6], 1.5, 3, { needs: 'h2_open', gone: 'h2_art' }),
  ...GOLD2.map((id, i) => P(id, 'Ящик золота: взяться', GOLD_AT[i], 1.7, 0.6, { needs: 'h2_open', gone: 'h2_home' })),
];

const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: Partial<NpcLook> = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, ...o });
const ZAV = L('m', 4, 'Hair_Buzzed', '#9C978C', '#4A3D30', '#D9CCAE', { mood: 'stern', height: 0.98, build: 0.35, dirt: 0.5 });
export const H2_DWELLERS = [
  { id: 'h2_zav', name: 'Управляющий Пломбир', x: H2_AT.stop[0], z: H2_AT.stop[1], yaw: 0, talk: true, show: 'h2_zav_on', ghoul: true, look: ZAV },
  { id: 'h2_work', name: 'Управляющий Пломбир', x: H2_AT.desk[0] + 0.9, z: H2_AT.desk[1], yaw: Math.PI / 2, talk: true, show: 'h2_work_on', ghoul: true, look: ZAV },
  { id: 'h2_boss', name: 'Контролёр Тумба', x: H2_AT.boss[0], z: H2_AT.boss[1], yaw: Math.PI / 2, talk: true, show: 'h2_boss_on', look: L('f', 1, 'Hair_Long', '#4E2E1E', '#3E4F66', '#C39A3E', { mood: 'stern', height: 1.02, build: 0.9, dirt: 0.1 }) },
];

// ——— разговоры ———
const W = (who: string) => (text: string, options?: DlgOption[], end = 'bye', mark?: string): DlgNode => ({ who, text, ...(options ? { options } : { end }), ...(mark ? { mark } : {}) });
const M = W('Марта Копейка'), Z = W('Управляющий Пломбир'), T = W('Контролёр Тумба'), D = W('Доска дел');
const BYE: DlgOption = { text: 'Пойдём.', ok: 'bye' }, MORE: DlgOption = { text: 'Ещё вопрос.', ok: 'h2_ask' };
/** Узлы второго дела в разговоре Марты: places.ts подмешивает их к h1_marta */
export const H2_MARTA: Record<string, DlgNode> = {
  h2_job: M('Есть. «Первый Атомный банк», через дорогу от башни «Купол-Строй». Синдикат держит там золото: три ящика. Каждому из вас полторы тысячи за дело и ещё две с половиной за каждый ящик на моём поддоне.', [{ text: 'Берёмся.', ok: 'h2_take' }, { text: 'Не сейчас.', ok: 'bye' }]),
  h2_take: M('Замок там атомный, до войны ставили. Нужны любые две вещи из трёх. Карта управляющего. Глушилка от турелей: разрядник с подстанции подойдёт. Плазменный резак. Потом к доске.', undefined, 'h2_met'),
  h2_ask: M('Банк, значит. Спрашивайте.', [{ text: 'Где управляющий?', ok: 'h2_q_card', hideFlag: 'h2_card' }, { text: 'Где подстанция?', ok: 'h2_q_jam', hideFlag: 'h2_jam' }, { text: 'Где резак?', ok: 'h2_q_cut', hideFlag: 'h2_cutter' }, { text: 'Почему не всё золото за раз?', ok: 'h2_q_all' }, BYE]),
  h2_q_card: M('Аркадий Пломбир, гуль. Двести лет ждёт автобус на работу: на остановке у Восточного шоссе, не доезжая Горы Мусора. Карта у него на груди. Он её протирает по утрам.', [MORE, BYE]),
  h2_q_jam: M('К северу от «Изделия», где легла опора. Там два рубильника, и пружины у них злые: опустишь, а через двадцать пять секунд поднимутся. Вдвоём проще. Пока хоть один наверху, к катушке не лезьте.', [MORE, BYE]),
  h2_q_cut: M('Восточнее банка бригада роботов двести лет чинит трубу. Резак у них на тележке. Отпустите их на обед с пульта — или объясняйте, почему берёте казённое.', [MORE, BYE]),
  h2_q_all: M('Ящик весит как человек. В кузов влезут все три, но пока вы таскаете, к ним едет подмога. Жадность я не осуждаю. Я её считаю.', [MORE, BYE]),
  h2_ready: M('Двух вещей хватит. Доска там же, мел свежий. Машину поставьте у северных ворот банка, оттуда ближе носить.', [MORE, BYE]),
  h2_planned: M('План есть. Банк через дорогу от башни. Возьмите машину с кузовом, золото на колени не посадишь.', [MORE, BYE]),
  h2_going: M('Банк грабят, а грабители у меня. Бегом назад!'),
  h2_haul: M('Ящиков на поддоне: пока не все. Везите ещё или скажите, что хватит, и посчитаемся.', [{ text: 'Хватит. Считай, что есть.', ok: 'h2_sum', needFlag: 'h2_some' }, { text: 'Везём ещё.', ok: 'bye' }]),
  h2_home: M('Больше золота не будет, поддон закрыт. Считаемся?', [{ text: 'Считай.', ok: 'h2_sum' }]),
  h2_sum: M('Слиток к слитку. Моя доля уже отложена, ваша вот. И не покупайте на неё банк: я видела, как их охраняют.', undefined, 'h2_sum'),
  h2_after: M('Ограбить банк — полдела. Вторая половина — не рассказывать об этом в баре. Проверено не мной.', [{ text: 'Синдикат нас ищет?', ok: 'heat', needFlag: 'h1_dun' }, { text: 'Что с управляющим?', ok: 'h2_zavnews' }, BYE]),
  h2_zavnews: M('Если вы его вызвали на работу — он на работе. Если уволили — остановка пустая. Если купили карту — сидит и ждёт дальше, только с деньгами.', [BYE]),
};
export const H2_DIALOGS: Record<string, Record<string, DlgNode>> = {
  h2_board: {
    start: D('«Первый Атомный»: план зала, коридора и хранилища. Мелом подписано, чего не хватает.', [
      { text: 'Громко: глушилка, парадная дверь и бой.', ok: 'loud', needFlag: 'h2_two_loud' }, { text: 'Тихо: инкассаторы с настоящей картой.', ok: 'quiet', needFlag: 'h2_two_quiet' }, { text: 'Хитро: через коллектор с резаком.', ok: 'trick', needFlag: 'h2_two_trick' },
      { text: 'Чего не хватает?', ok: 'need', hideFlag: 'h2_two' }, { text: 'Чем отличаются способы?', ok: 'about' }, { text: '[Отойти]', ok: 'bye' }]),
    need: D('«Любые две: карта у Пломбира на остановке, разрядник на подстанции, резак у бригады на трубе. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    about: D('«Громко — нужна глушилка, иначе турели. Замок полторы минуты крутится, держите зал. Тихо — нужна карта. Займите Тумбу разговором и не жадничайте. Хитро — нужен резак. В хранилище сторожа, зато зал не услышит, пока не поднимете ворота. М.»', [{ text: 'Понятно.', ok: 'start' }]),
    loud: D('Стрелка к щиту справа от парадной двери. «Глушилку сюда, дальше сами услышите».', undefined, 'h2_plan_loud'),
    quiet: D('Стрелка к парадной двери. «Куртки в мешке под доской. Идти, как будто вам за это платят мало».', undefined, 'h2_plan_quiet'),
    trick: D('Стрелка к люку за юго-западным углом. «Решётку режьте вдвоём с двух сторон, быстрее выйдет».', undefined, 'h2_plan_trick'),
    bye: D('Под планом стёртая надпись: «Золотой Телец». Сверху обведено: «Сошлось».'),
  },
  h2_zav: {
    start: Z('Вы не автобус. Простите. Пломбир, Аркадий Семёнович, управляющий «Первым Атомным». Опаздываю на работу. Пока на двести лет.', [
      { text: 'Аркадий Семёнович, вас вызывают. Правление ждёт, нужна ваша карта: замок заело.', check: { skill: 'Красноречие', req: 45 }, ok: 'work', fail: 'no' },
      { text: '[Заплатить 250 крышек] Продайте карту. Банк всё равно закрыт.', pay: 250, ok: 'sold' }, { text: 'Банк лопнул двести лет назад. Вы уволены.', ok: 'fired' }, { text: 'Автобус сейчас придёт.', ok: 'bye' }]),
    no: Z('Правление? А кто председатель? …Вот видите. Без распоряжения карту не дам. Она на мне числится.', [{ text: '[Заплатить 250 крышек] Вот залог.', pay: 250, ok: 'sold' }, { text: 'Вы уволены, Аркадий Семёнович.', ok: 'fired' }, { text: 'Ждите.', ok: 'bye' }]),
    work: Z('Вызывают! Я же говорил Зое Петровне: вызовут! Держите карту, открывайте без меня, я побреюсь и пешком. Клиентов рассаживайте по номеркам.', undefined, 'h2_card_work'),
    sold: Z('Двести пятьдесят… Это мой оклад за четыре года, без премии. Берите. Я скажу, что потерял. А автобус я всё-таки подожду.', undefined, 'h2_card_sold'),
    fired: Z('Лопнул. А я галстук гладил. Каждый день. …Карту надо сдать, да? Возьмите. И ключ от туалета тоже возьмите.', undefined, 'h2_card_fired'),
    sold2: Z('Автобуса пока нет. Зато теперь есть на что купить билет.'), broke: Z('Здесь не хватает. Я банкир, я такое вижу.'), bye: Z('Семнадцатый маршрут. Если увидите — помашите ему.'),
  },
  h2_work: {
    start: Z('Добро пожаловать в «Первый Атомный»! Хранилище открыто, золота нет, вкладчиков тоже. Впервые за двести лет баланс сходится.', [{ text: 'Вы на нас не сердитесь?', ok: 'angry' }, { text: 'Как работа?', ok: 'job' }, { text: 'Удачного дня.', ok: 'bye' }]),
    angry: Z('Золото было не банковское, а каких-то господ с автоматами. Они ни разу не заполнили приходный ордер. Поделом.', [{ text: 'Удачного дня.', ok: 'bye' }]),
    job: Z('Пришёл вовремя! Сел, открыл окошко, закрыл на обед, открыл. Заходил гуль, спросил, где туалет. Полноценный рабочий день.', [{ text: 'Удачного дня.', ok: 'bye' }]),
    bye: Z('Следующий! …Никого. Прекрасно, перерыв.'),
  },
  h2_boss: {
    start: T('Стоять у линии. Инкассация по пятницам, а сегодня что?', [{ text: 'Сегодня внеплановая. Вот карта управляющего.', ok: 'ok' }, { text: 'Сегодня пятница.', check: { skill: 'Красноречие', req: 35 }, ok: 'friday', fail: 'doubt' }]),
    ok: T('Карта настоящая. Фотография страшная, но настоящая. Работайте, а я послежу. Чего ещё?', [
      { text: 'Говорят, у вас недостача в кассе.', ok: 'short' }, { text: 'А почему «Тумба»?', ok: 'name' }, { text: 'На крыльце ревизор. Злой, с папкой.', ok: 'away', hideFlag: 'h2_sent' }, { text: 'Всё, работаем.', ok: 'enough' }], 'bye', 'h2_known'),
    friday: T('Точно? …Володя, какой день? Володя не знает. Ладно, пятница. Чего ещё?', [{ text: 'Говорят, у вас недостача в кассе.', ok: 'short' }, { text: 'А почему «Тумба»?', ok: 'name' }, { text: 'На крыльце ревизор. Злой, с папкой.', ok: 'away', hideFlag: 'h2_sent' }, { text: 'Всё, работаем.', ok: 'enough' }], 'bye', 'h2_known'),
    doubt: T('Вчера была пятница. Я пирог пекла. А карта у вас есть? Показывайте.', [{ text: 'Вот карта управляющего.', ok: 'ok' }, { text: 'Забыли в машине.', ok: 'alarm' }]),
    short: T('Кто говорит? У меня до крышки! Вот, глядите: приход, расход, пирожки. Пирожки отдельной строкой.', [{ text: 'А почему «Тумба»?', ok: 'name' }, { text: 'На крыльце ревизор. Злой, с папкой.', ok: 'away', hideFlag: 'h2_sent' }, { text: 'Всё, работаем.', ok: 'enough' }]),
    name: T('Фамилия. А вы что подумали? …Вот и все так думают.', [{ text: 'Говорят, у вас недостача в кассе.', ok: 'short' }, { text: 'На крыльце ревизор. Злой, с папкой.', ok: 'away', hideFlag: 'h2_sent' }, { text: 'Всё, работаем.', ok: 'enough' }]),
    away: T('С папкой?! Никому ничего не трогать. Я выйду, поговорю, предложу чаю.', undefined, 'h2_away'),
    enough: T('Работайте. Я считаю.', undefined, 'h2_enough'), alarm: T('В машине, значит. Ребята, это не инкассация!', undefined, 'h2_alarm'), bye: T('За линию не заходить.', undefined, 'h2_enough'),
  },
};
export const plan2 = (f: F): Plan2 | null => PLANS2.find(p => f[`h2_plan_${p}`]) ?? null;
export const PREP2 = ['h2_card', 'h2_jam', 'h2_cutter'];
export const ready2 = (f: F) => PREP2.filter(k => f[k]).length >= 2;
export const NEED2: Record<Plan2, string> = { loud: 'h2_jam', quiet: 'h2_card', trick: 'h2_cutter' };
/** С чего начинает разговор: второе дело идёт поверх первого, у Марты один стол */
export function h2Start(npc: string, f: F): string | null {
  if (npc === 'h1_marta') return !f.h2_met ? null : f.h2_done ? 'h2_after' : f.h2_home ? 'h2_home' : f.h2_open ? 'h2_haul' : f.h2_go ? 'h2_going' : f.h2_some ? 'h2_haul' : plan2(f) ? 'h2_planned' : ready2(f) ? 'h2_ready' : 'h2_ask';
  if (npc === 'h2_zav') return f.h2_card ? 'sold2' : null;
  if (npc === 'h2_boss') return f.h2_known ? 'ok' : null;
  return null;
}

// ——— журнал ———
export interface BankGoal { id: string; goal: string; hint: string; at: P2[] }
/** gold — где ящики, которые ещё в мире (в кузове — не показываем) */
export function h2Goal(f: F, gold: P2[], left = 0): BankGoal | null {
  const G = (id: string, goal: string, hint: string, ...at: P2[]): BankGoal => ({ id, goal, hint, at });
  if (!f.h1_done && !f.h2_met) return null;
  if (!f.h2_met) return G('meet', 'Спросите у Марты Копейки про новое дело', 'Она у своего стола, через шоссе от «Атом-Ойла»', MARTA.at);
  if (f.h2_done) return G('done', f.h1_dun ? 'Золото «Первого Атомного» поделено. Дозор на Выставочном шоссе хочет его обратно' : 'Золото «Первого Атомного» поделено', '');
  if (f.h2_home) return G('sum', 'Посчитайтесь с Мартой', 'Поддон закрыт, делите добычу', MARTA.at);
  const p = plan2(f), at = H2_AT;
  if (f.h2_open) return G('haul', 'Вывезите золото к Марте', f.h2_vault ? 'Ящик в руки, к машине, «действие». Больше ящиков — больше доля, но подмога уже едет. Хватит — скажите Марте' : 'Дверь хранилища открывается изнутри, дальше северные ворота', ...(gold.length ? gold : [MARTA.drop]), MARTA.drop);
  if (f.h2_go && p === 'trick' && !f.h2_hot) return G('cut', 'Прорежьте решётку хранилища', 'Две стороны, вдвоём вдвое быстрее', at.grate);
  if (f.h2_go) return f.h2_vault || f.h2_lock ? G('hold', left > 0 ? `Замок хранилища открывается: ${left} с` : 'Замок хранилища открывается', f.h2_hot ? 'Один крутит маховик, второй держит коридор' : 'Займите Тумбу разговором или отправьте её на крыльцо', [K.vault + 1.3, 334.4])
    : f.h2_staff ? G('lock', 'Запустите замок хранилища', 'Пульт слева от круглой двери', [K.vault + 1.3, 330.2]) : G('staff', p === 'quiet' && !f.h2_hot ? 'Отвлеките Тумбу и откройте служебную дверь' : 'Откройте служебную дверь', 'В левом углу зала, за кассой', at.staff, ...(p === 'quiet' && !f.h2_hot ? [at.boss] : []));
  if (p === 'loud') return G('shield', 'Подключите глушилку к щиту банка', 'Справа от парадной двери, через дорогу от башни «Купол-Строй»', at.shield);
  if (p === 'quiet') return G('enter', 'Войдите в банк как инкассаторы', 'Парадная дверь, через дорогу от башни «Купол-Строй»', at.door);
  if (p === 'trick') return G('down', 'Спуститесь в коллектор под банком', 'Люк за юго-западным углом здания', at.manhole);
  if (ready2(f)) return G('plan', 'Выберите на доске Марты, как берёте банк', 'Доска стоит у её стола', MARTA.board);
  const need = ([['h2_card', at.stop], ['h2_jam', at.coil], ['h2_cutter', at.cutter]] as [string, P2][]).filter(([k]) => !f[k]);
  return G('prep', `Подготовьтесь к банку: осталось ${need.length - 1} из 2`, 'Карта у Пломбира на остановке у Горы Мусора, разрядник на подстанции севернее «Изделия», резак у бригады на трубе. Хватит любых двух', ...need.map(q => q[1]));
}
export const h2Log = (f: F, w: F): string[] => [
  f.h2_card && ({ work: 'Пломбира вызвали на работу, карта у вас', sold: 'Карту управляющего купили', fired: 'Пломбира уволили, карта у вас' } as Record<string, string>)[String(w.h2_zav)], f.h2_jam && 'Разрядник заглушит турели банка', f.h2_cutter && 'Плазменный резак у вас',
  Number(w.h2_in) > 0 && `Ящиков на поддоне у Марты: ${w.h2_in}`, f.h2_done && (w.h2_end === 'clean' ? 'Из банка вышли раньше, чем подняли тревогу' : 'Банк брали с боем'), f.h2_done && f.h2_art && 'Картина «Мона Атомика» висит у Марты',
].filter((x): x is string => !!x);
