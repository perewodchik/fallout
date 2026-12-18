// Побочные задания одним списком: название, текущий шаг, подсказка и точка на карте. Считаются по флагам мира, поэтому одинаково
// видны на экране, в браслете, на компасе и на карте. Новое задание — новая функция в QUESTS.
import { FORT, PATROL, FORT_STANDS, COURIER } from './legends/arsenal.ts';
import { VITYAZ_PASSWORDS, PUNCHCARDS, ALTYN_POS, L09_SYCH_POS, L09_OVERLOOK_POS, L09_STASH_POS, L09_CAGES_POS, L09_ZHGUT_POS, L09_FUEL_POS, type MsgMednogorsk } from './legends/mednogorsk.ts';
import { UNION_CASES, YURKO_HIDEOUT, R04_STAKES, type UnionTab, type UnionView } from './legends/union.ts';
import { GORA, WHEEL, WHEEL_RZHAVY } from './places.ts';
import { HALLS } from './legends/halls.ts';
import { PLATEAU as PL, LIDA_DOOR, TOLK_STALLS, pw } from './legends/plateau.ts';
import { Z02_STOPS } from './legends/progress.ts';

export interface SideQuest { id: string; title: string; /** шаг: смена шага — всплывашка */ step: string; goal: string; hint: string; at: [number, number][]; done?: boolean;
  /** с чего всё началось; что уже сделано; какие есть пути (подпись, текст) */ story?: string; log?: string[]; ways?: [string, string][] }
export interface QuestCtx { flags: Record<string, boolean>; /** флаги легенд (встречи, исходы); у Алтына и «Колеса» — ещё их окна */ legends?: Record<string, unknown>; l08?: Pick<MsgMednogorsk['l08'], 'taken' | 'totalFound' | 'slots' | 'locked' | 'quizIdx' | 'quizDone' | 'personaTitle'> | null; l09?: Pick<MsgMednogorsk['l09'], 'hasDisguise' | 'wearingMask' | 'gateOpened' | 'active' | 'blown' | 'stashLooted' | 'prisonersFreed' | 'zhgutEscorted' | 'fuelSabotaged' | 'completed' | 'suspicion'> | null; l05?: Pick<MsgMednogorsk['l05'], 'stage' | 'x' | 'z' | 'cluesFound' | 'proofsShown' | 'outcome'> | null; /** дела Поста № 3 */ union?: UnionView | null; /** чем кончился спор о деньгах */ money?: string }
type Step = [step: string, goal: string, hint: string, at?: [number, number]];
const q = (id: string, title: string, s: Step): SideQuest => ({ id, title, step: s[0], goal: s[1], hint: s[2], at: s[3] ? [s[3]] : [], done: s[0] === 'done' });

// ——— Пост № 3: пропуск, знакомство, семь дел ———
const SGT: [number, number] = [735, 336.4], BOOTH: [number, number] = [738.4, 333.8], BRAVINA: [number, number] = [798, 332.2];
const caseOn = (c: QuestCtx, t: UnionTab) => { const u = c.union; return !!c.flags[`case_${t}`] || !!u && (t === 'kpp' ? u.r06.active || u.r06.done : t === 'elections' ? u.r01.active || u.r01.done : t === 'walker' ? u.r03.active || u.r03.done : t === 'boundary' ? u.r04.active || u.r04.done : t === 'diary' ? u.r05.active || u.r05.done : t === 'treaty' ? u.r07.active || u.r07.done : !!c.money || u.heistStep !== 'idle'); };
const post3 = (c: QuestCtx): SideQuest | null => {
  const f = c.flags; if (!f.post3_job && !f.post3_pass) return null; const any = UNION_CASES.some(x => caseOn(c, x.tab));
  const r = q('post3', 'Чужие у ворот', any && f.post3_met ? ['done', 'Вы свои на Посту № 3', ''] :
    f.post3_met ? ['choose', 'Решите, чьим делом заняться: поговорите с кем-нибудь в башнях или возьмите листок с доски', 'Доска дел стоит у рынка, слева от проспекта'] :
    f.post3_pass ? ['met', 'Познакомьтесь с комиссаром Бравиной в третьей башне', 'От ворот прямо по проспекту, комиссариат слева. У башен оружие держат в кобуре', BRAVINA] :
    f.post3_photo ? ['show', 'Отдайте снимок сержанту Груше', 'Она стоит перед воротами, у стола', SGT] :
    f.post3_talk ? ['photo', 'Сфотографируйтесь в синей будке у ворот', 'Хватит одного снимка на весь отряд', BOOTH] : ['talk', 'Поговорите с сержантом Грушей у ворот Поста № 3', 'Без пропуска внутрь не пускают, но и не стреляют', SGT]);
  if (f.post3_met && !any) r.at = [[750.5, 344.2], BRAVINA, [774, 332.4], [785, 335.8]];
  r.story = 'Пост № 3 — город в старом зернохранилище. Здесь правит Союз Южных Общин: у него хлеб, своя бумага вместо денег и виды на воду всей долины.';
  r.log = [f.post3_talk && 'Сержант Груша объяснила, как получить пропуск', f.post3_photo && 'Снимок сделан', f.post3_pass && 'Пропуск выдан, ворота открыты', f.post3_met && 'Комиссар Бравина рассказала, что происходит в городе'].filter((x): x is string => !!x);
  if (f.post3_met && !any) r.ways = [['Комиссар Бравина, башня 3.', 'Хочет мира и договора о воде. Её дела: выборы и общий стол.'], ['Капитан Гуменюк, башня 1.', 'Хочет взять плотину силой. Его дела: ворота и беглый солдат.'], ['Казначей Шпак, башня 2.', 'Хочет, чтобы его бумаге верили. Его дело: спор о деньгах.']];
  return r;
};
const END: Partial<Record<UnionTab, Record<string, string>>> = {
  walker: { release: 'Юрко ушёл на юг, Полынь с вами', bravina: 'Юрко дал показания Бравиной', return: 'Юрко вернули в казарму', betray_polyn: 'Юрко и Полынь под арестом' }, kpp: { draft_sabotaged: 'Призыв сорван, беженцы ушли', draft_cancelled: 'Призыв отменён указом' },
  boundary: { fair: 'Граница проведена честно', klyuch: 'Поле с колодцем осталось деревне', grechko: 'Поле с колодцем осталось семье Гречко', refused: 'Вы отказались, патруль решил спор сам' }, diary: { bravina: 'Завещание прочли на площади', radio: 'Завещание услышала вся долина', gumenyuk: 'Гуменюк сжёг страницу', syndicate: 'Страница у Синдиката' },
  money: { ruin_caps: 'Победили облигации', bonds_crash: 'Облигации рухнули', counterfeit: 'По долине ходят ваши облигации', heist: 'Хранилище казначейства пусто' },
};
const HEIST: Record<string, [string, [number, number]]> = { scouted: ['Отвлеките кассиров в казначействе', [785, 336]], distracted: ['Заклиньте зерновой лифт на грузовом дворе или сразу вскрывайте хранилище', [780, 359]], lift_jammed: ['Откройте хранилище в башне № 2', [787.6, 330.6]], vault_open: ['Уходите на бронедрезине', [788, 366]] };
const unionCase = (tab: UnionTab) => (c: QuestCtx): SideQuest | null => {
  const u = c.union; if (!u || !c.flags.post3_pass || !caseOn(c, tab)) return null; const d = UNION_CASES.find(x => x.tab === tab)!, left = (n: number) => `Осталось дней: ${n}`;
  const go = (hint: string): Step => ['go', `${d.who}: узнайте подробности`, hint, d.at], done = (o: unknown, other = 'Дело закрыто'): Step => ['done', END[tab]?.[String(o)] ?? other, ''];
  let s: Step, at: [number, number][] | null = null, log: string[] = [], ways: [string, string][] = [];
  if (tab === 'kpp') {
    s = u.r06.done ? done(u.r06.outcome, 'Призыв прошёл, капитан доволен') : u.r06.active ? ['on', `Проверьте документы у ворот: путник ${u.r06.travelerIndex + 1} из 5`, 'Сверяйте бумаги с указом дня. Если сомневаетесь, осмотрите телегу', d.at] : go('Сядьте за стол проверки перед воротами');
    if (u.r06.active) { log = [`Верных решений: ${u.r06.score}, выговоров: ${u.r06.warnings}`]; ways = [['По уставу.', 'Задерживать всех, кого велит указ. Капитан даст пропуск офицера.'], ['По совести.', 'Пропускать беженцев и помогать с бумагами. Призыв сорвётся.']]; }
  } else if (tab === 'elections') {
    s = u.r01.done ? ['done', u.r01.winner === 'gang' ? 'Вы комендант Поста № 3' : u.r01.winner === 'cancelled' ? 'Выборы отменены' : u.r01.winner === 'bravina' ? 'Победила комиссар Бравина' : 'Победил капитан Гуменюк', ''] : u.r01.active ? ['on', `Соберите голоса до подсчёта фасоли. ${left(u.r01.daysLeft)}`, `Дел на сегодня: ${Math.max(0, 3 - u.r01.actionsToday)} из 3. Стол избиркома в комиссариате`, d.at] : go('Решите, кого поддержать, у стола избиркома');
    if (u.r01.active) log = [u.r01.myCandidate === 'gang' ? 'Вы выдвинули себя' : `Вы поддержали: ${u.r01.myCandidate === 'bravina' ? 'комиссар Бравина' : 'капитан Гуменюк'}`]; else if (!u.r01.done) ways = [['За Бравину.', 'Договор о воде и порядок в бумагах.'], ['За Гуменюка.', 'Сытый гарнизон и штурм плотины.'], ['За себя.', 'Станете комендантом и будете подписывать указы.']];
  } else if (tab === 'money') {
    const h = HEIST[u.heistStep]; s = c.money ? done(c.money) : h ? [u.heistStep, h[0], 'Вы готовите ограбление. После него на Посту вас будут искать', h[1]] : ['choose', 'Решите, чьи деньги победят: поговорите с казначеем Шпаком', 'Курс можно подвинуть слухом: спросите Жорика на рынке', d.at];
    if (!c.money && !h) ways = [['За Союз.', 'Утопить запас крышек Горы Мусора: 600 крышек.'], ['За Гору Мусора.', 'Огласить книгу эмиссии из хранилища.'], ['За себя.', 'Печатать облигации: форма в столе Шпака.'], ['Никого.', 'Ограбить казначейство.']];
  } else if (tab === 'walker') {
    const open = u.r03.visibleClues.filter(x => !x.inspected); s = u.r03.done ? done(u.r03.outcome) : u.r03.highwayReady ? ['yurko', 'Юрко прячется в пещере у реки. Поговорите с ним и решите его судьбу', '', [YURKO_HIDEOUT.x, YURKO_HIDEOUT.z]] : u.r03.active ? [`clue${u.r03.inspectedCount}`, `Осмотрите следы беглеца: ${u.r03.inspectedCount} из 3`, 'Каждый в отряде видит свои следы. Начните с ближнего к воротам'] : go('Полынь стоит у лестницы за архивом и не торопится его искать');
    if (u.r03.active && !u.r03.highwayReady) at = open.slice(0, 4).map(x => [x.x, x.z]); if (u.r03.polynSuspected) log = ['Полынь сама заметает следы Юрко'];
    if (u.r03.highwayReady && !u.r03.done) ways = [['Отпустить.', 'Полынь уйдёт с вами.'], ['Отвести к Бравиной.', 'Он расскажет, что видел, и гарнизон расколется.'], ['Вернуть капитану.', 'Облигации и пропуск офицера.']];
  } else if (tab === 'boundary') {
    const n = u.r04.stakesDone.length; s = u.r04.done ? done(u.r04.outcome) : !u.r04.active ? go('Надел № 117 к западу от Поста, рядом с деревней Сухой Ключ') : n < R04_STAKES.length ? [`s${n}`, `Измерьте красные столбы вокруг поля: ${n} из ${R04_STAKES.length}`, 'Рейку можно поставить ровно или незаметно сдвинуть'] : ['sign', 'Все столбы измерены. Подпишите карту у теодолита', '', d.at];
    if (u.r04.active && n < R04_STAKES.length) { at = R04_STAKES.filter(x => !u.r04.stakesDone.includes(x.id)).map(x => [x.x, x.z]); ways = [['Честно.', 'Поле поделят, колодец останется деревне.'], ['В пользу деревни.', 'Семья Гречко уедет.'], ['В пользу Гречко.', 'Деревня останется без колодца.']]; }
  } else if (tab === 'diary') {
    const k = u.r05.decoded; s = u.r05.done ? done(u.r05.outcome) : !u.r05.active ? go('Архив в шестой башне') : k.canDecide ? ['decide', 'Страницу можно прочесть. Решите, кому её отдать', '', d.at] : [`w${k.solvedCount}`, `Расшифруйте дневник: слов ${k.solvedCount} из ${k.total}`, 'Каждое число ведёт к плёнке «Голоса Медногорска». Плёнки разбросаны по долине, список — на пюпитре в архиве', d.at];
    if (u.r05.active && k.canDecide) ways = [['Бравиной.', 'Прочтёт на площади, штурма не будет.'], ['В эфир.', 'Услышат все общины.'], ['Гуменюку.', 'Он её сожжёт.'], ['Синдикату.', '800 крышек, а текст подделают.']];
  } else {
    const e = u.r07.evaluation; s = u.r07.done ? done(u.r07.outcome, 'Вопрос о воде решён') : !u.r07.active ? go('Стол переговоров в Комиссариате Элеватора') : u.r07.assaultStarted ? ['assault', 'Штурм плотины начался. Решите, на чьей вы стороне', '', d.at] : ['on', `Соберите договор, который подпишут все. Согласны ${e.agreeCount} из ${e.presentCount}`, `Пунктов нужно ${e.minClauses}, внесено ${e.selectedCount}. ${e.assaultBlocked ? 'Штурма не будет' : left(u.r07.daysLeft)}`, d.at];
    if (u.r07.active && !u.r07.assaultStarted) ways = [['Со всеми.', 'Узнайте, чего хочет каждая община, и не внесите того, что её обидит.'], ['С теми, кто согласен.', 'Остальные останутся без воды.'], ['Без договора.', 'План штурма из стола Гуменюка остановит армию.']];
  }
  return { ...q(`u_${tab}`, d.title, s), ...(at ? { at } : {}), story: `${d.why} Награда: ${d.gain[0].toLowerCase()}${d.gain.slice(1)}.`, log, ways };
};

// ——— Алтын, робот-учитель (L08): начинается при встрече в школе или с первой найденной перфокартой ———
const altyn = (c: QuestCtx): SideQuest | null => {
  const a = c.l08, lg = c.legends ?? {}; if (!a || !(lg.altyn_met || a.totalFound > 0 || a.taken.length || a.locked)) return null;
  const n = a.slots.filter(Boolean).length, left = PUNCHCARDS.filter(k => !k.forbidden && !a.taken.includes(k.id)), at = (k: typeof left[number]): [number, number] => [k.x, k.z], bot: [number, number] = [ALTYN_POS.x, ALTYN_POS.z];
  const r = q('altyn', 'Голос в машине',
    a.locked && a.quizDone ? ['done', `Алтын снова учит: ${a.personaTitle ?? 'новый учитель'}`, ''] :
    a.locked ? ['lesson', 'Идёт урок Алтына. Ответьте на его вопросы', 'Подойдите к Алтыну в большом зале школы', bot] :
    n >= 3 ? ['commit', `Вставлено карт: ${n}. Включите Алтына`, 'Каким он станет, решают вставленные черты. Главная черта весит больше остальных', bot] :
    a.taken.length >= 3 ? ['insert', 'Карт хватает. Вставьте в Алтына хотя бы три', 'Если вас двое, каждый вставляет хотя бы одну свою карту', bot] :
    ['cards', `Соберите перфокарты с чертами характера: найдено ${a.taken.length}, нужно хотя бы 3`, 'Карты лежат по классам, в библиотеке и кабинете директора. Найденные отмечены на карте'] );
  if (!a.locked && a.taken.length < 3) r.at = [...left.slice(0, 4).map(at), bot];
  r.story = 'В разрушенной Школе-интернате № 1 стоит робот-учитель Алтын. Память у него стёрта. Какие перфокарты с чертами характера в него вставить, таким учителем он и станет.';
  r.log = [lg.altyn_met && 'Нашли Алтына в школе', a.taken.length > 0 && `Найдено перфокарт: ${a.taken.length}`, n > 0 && `Вставлено в Алтына: ${n}`, a.locked && 'Алтын включён'].filter((x): x is string => !!x);
  return r;
};
// ——— «Чужое лицо» (L09): от Ржавого узнали про курьера Сыча или нашли его тело ———
const borrowed = (c: QuestCtx): SideQuest | null => {
  const s = c.l09, f = c.flags; if (!s || !(s.hasDisguise || f.wheel_sych || s.active)) return null;
  const gate: [number, number] = [WHEEL_RZHAVY[0], WHEEL_RZHAVY[1]], jobs: [boolean, [number, number]][] = [[s.stashLooted, [L09_STASH_POS.x, L09_STASH_POS.z]], [s.prisonersFreed >= 3, [L09_CAGES_POS.x, L09_CAGES_POS.z]], [s.zhgutEscorted, [L09_ZHGUT_POS.x, L09_ZHGUT_POS.z]], [s.fuelSabotaged, [L09_FUEL_POS.x, L09_FUEL_POS.z]]];
  const r = q('borrowed', 'Чужое лицо',
    s.completed ? ['done', 'Вы ушли с «Колеса»', ''] :
    s.blown ? ['blown', 'Вас раскрыли. Отбивайтесь и уходите с «Колеса»', 'Ворота на восток, за ними холм с биноклем', gate] :
    s.gateOpened ? ['inside', `Вы внутри под видом Сыча. Сделайте дело и уходите, пока подозрение ниже 70 (сейчас ${s.suspicion})`, s.wearingMask ? 'Противогаз не снимайте. Напарник с холма видит, кто идёт' : 'Наденьте противогаз, без него узнают', gate] :
    s.hasDisguise ? (s.wearingMask ? ['gate', 'Подойдите к Ржавому у ворот «Колеса» и назовитесь Сычом', 'Он спросит пароль и кличку пса Сыча. Ответы в дневнике, у каждого из вас своя половина', gate] : ['mask', 'Наденьте противогаз Сыча, без него Ржавый не поверит', 'Маска — в окне задания', gate]) :
    ['sych', 'Найдите курьера Сыча на южной дороге к «Колесу»', 'Ржавый ждёт его третий день', [L09_SYCH_POS.x, L09_SYCH_POS.z]]);
  if (s.gateOpened && !s.blown && !s.completed) r.at = [...jobs.filter(j => !j[0]).map(j => j[1]), gate];
  if (s.hasDisguise && !s.gateOpened) r.at.push([L09_OVERLOOK_POS.x, L09_OVERLOOK_POS.z]);
  r.story = 'На «Колесо» пускают только своих и курьера Сыча с Заставы. Сыч не дошёл. Его куртка, противогаз и дневник — способ войти в лагерь под чужим лицом.';
  r.log = [f.wheel_sych && 'Ржавый рассказал про курьера Сыча', s.hasDisguise && 'Вещи Сыча у вас', s.gateOpened && 'Ржавый пропустил в ворота', s.stashLooted && 'Общак Короля вскрыт', s.prisonersFreed > 0 && `Пленных освобождено: ${s.prisonersFreed}`, s.zhgutEscorted && 'Жгут выведен', s.fuelSabotaged && 'Топливо испорчено'].filter((x): x is string => !!x);
  if (s.hasDisguise && !s.gateOpened) r.ways = [['Под видом Сыча.', 'Пароль, кличка пса и противогаз. Второй смотрит с холма в бинокль.'], ['Силой.', 'Ржавый окликнет, потом стреляют все вышки.']];
  return r;
};


// ——— город «Прогресс» (docs/locations/progress-v2.md, Р4) ———
const hallAtQ = (h: keyof typeof HALLS, x: number, z: number): [number, number] => [HALLS[h].cx + x, z];
const LIDA: [number, number] = pw(...LIDA_DOOR), CLINIC: [number, number] = pw(PL.health.x, PL.health.z + PL.health.d / 2 + 2.4), SPIRE: [number, number] = pw(PL.spire.x, PL.spire.z + PL.spire.d / 2 + 2.4);
const z10 = ({ flags: f }: QuestCtx): SideQuest | null => {
  if (!f.z10_job) return null;
  const how = f.z10_rule ? 'По Правилу двенадцать из цеха вышли все, кто был там больше года' : f.z10_buy ? 'Костю выкупили за триста крышек' : f.z10_riot ? 'Конвейер встал, Костя ушёл наверх с толпой' : '';
  const r = q('z10', 'Подземный цех', f.z10_paid ? ['done', `Костя дома. ${how}`, ''] :
    f.z10_home ? ['back', 'Костя свободен. Вернитесь к Лиде Воронец в Сто первый', 'Лачуга у главной улицы, дверь к дороге', LIDA] :
    f.z10_rule12 ? ['tseh', 'Спуститесь грузовым лифтом клиники в цех и заберите Костю', 'Старшина Глухарёв отпускает за 300 крышек, Правило двенадцать он знает только со стены. Есть ещё рубильник', CLINIC] :
    ['clinic', 'Узнайте в клинике «Здоровье», куда увезли Костю', 'Белый павильон с зелёным крестом в южной части Выставки. Доктор Смолина знает про грузовой лифт', CLINIC]);
  r.story = 'Лида Воронец живёт в Сто первом впятером в одной комнате. Её сына Костю забрали за разбитую ванну в клинике «Здоровье» и увезли вниз, отрабатывать долг Выставке.';
  r.log = [f.z10_rule12 && 'Доктор Смолина рассказала про Правило двенадцать Устава', f.z10_home && how].filter((x): x is string => !!x);
  if (f.z10_rule12 && !f.z10_home) r.ways = [['Правило двенадцать.', 'Скажите старшине про Устав: отпустят всех, кто там больше года.'], ['Выкуп.', '300 крышек старшине, и Костя свободен. Остальные останутся.'], ['Рубильник.', 'Выключите конвейер. Цех встанет, людей выгонят наверх, старшина это запомнит.']];
  return r;
};
const BOOKIE = hallAtQ('slots', 0, -7.4), KESHA = pw(TOLK_STALLS[8][0] + 3.2, TOLK_STALLS[8][1] - 1.2), HOUSE7 = hallAtQ('house7', -5.8, -3.2);
const z05 = ({ flags: f }: QuestCtx): SideQuest | null => {
  if (!f.z05_heard && !f.z05_clue) return null;
  const how = f.z05_ally ? '«Буран» пришёл первым на пульте Оси. Ося закрыл долг Баргузиным, будка осталась при нём, с будки вам доля раз в неделю' :
    f.z05_law ? 'Мастер Ладыга снял приёмник с «Бурана». Забеги теперь честные, а долг Оси растёт' : 'Ирина Баргузина узнала про пульт. Ося теперь работает в подземном цехе';
  const r = q('z05', 'Электроипподром', f.z05_done ? ['done', how, ''] :
    f.z05_deal ? ['bet', 'Поставьте сотню Оси на «Бурана» «против всех» и дайте старт', 'Стойка ипподрома в зале автоматов. Две тысячи с выигрыша Ося заберёт на долг', BOOKIE] :
    f.z05_clue ? ['choose', 'Решите, что делать с приёмником Оси', 'Ося у стойки ипподрома, мастер Ладыга рядом с ним. Ирина Баргузина — в доме № 7 Квартала', BOOKIE] :
    ['why', 'Узнайте, почему «Буран» всегда приходит последним', 'Осмотрите «Бурана» у стойки ипподрома (нужен Ремонт 30) или спросите радиста Кешу на Толкучке, что у него покупал Ося', BOOKIE]);
  if (!f.z05_done && !f.z05_deal) r.at = f.z05_clue ? [BOOKIE, HOUSE7] : [BOOKIE, KESHA];
  r.story = 'На табло Электроипподрома «Буран» всегда стоит к тридцати и всегда приходит последним. Букмекер Ося Каплун пятую дорожку чинит сам и никого к ней не пускает.';
  r.log = [f.z05_clue && 'Под крышкой у «Бурана» самодельный приёмник: Ося рулит рысаком по радио', f.z05_deal && 'Ося признался: он должен Баргузиным две тысячи жетонов и дал сотню на ставку', f.z05_done && how].filter((x): x is string => !!x);
  if (f.z05_clue && !f.z05_done) r.ways = [['Сыграть с Осей.', 'Поставить его сотню на «Бурана»: Ося закроет долг, будка даст долю.'], ['Сказать Ладыге.', 'Мастер снимет приёмник, забеги станут честными.'], ['Сказать Ирине Баргузиной.', 'Заплатит 400 жетонов, Осю отправят в цех.']];
  return r;
};
const z02 = ({ flags: f }: QuestCtx): SideQuest | null => {
  if (!f.z02_out && !f.z02_done) return null;
  const n = Z02_STOPS.findIndex((_, i) => f[`z02_at${i + 1}`]), [place, at] = Z02_STOPS[Math.max(0, n)];
  const r = q('z02', 'Экскурсия для бедных', f.z02_done ? ['done', f.z02_dinner ? 'Экскурсия пройдена до конца. В «Орбите» вас ждёт ужин за счёт Ларисы Павловны' : 'Экскурсия пройдена до конца, путеводитель у вас', ''] :
    [`stop${n + 1}`, `Догоните Ларису Павловну ${place}`, `Остановка ${n + 1} из ${Z02_STOPS.length}. На каждой можно спросить, как там на самом деле`, pw(at[0], at[1])]);
  r.story = 'Экскурсовод Лариса Павловна двадцать лет водит экскурсию «Выставка за один день» и ни разу не довела её до конца.';
  const asked = Z02_STOPS.filter((_, i) => f[`z02_q${i + 1}`]).length;
  r.log = [asked > 0 && `Вопросов задано: ${asked} из ${Z02_STOPS.length}`, f.z02_done && 'Лариса Павловна подарила путеводитель со своими пометками', f.z02_ate && 'Поужинали в «Орбите» за её счёт'].filter((x): x is string => !!x);
  return r;
};
const z13 = ({ flags: f }: QuestCtx): SideQuest | null => {
  if (!f.m11_947) return null;
  const r = q('z13', 'Голос настоящего Лучинского', f.z13_letters && f.z13_heard ? ['done', 'Письма Галине у вас. Вера ждёт их', ''] :
    f.z13_in ? ['apt', 'Осмотрите квартиру 58: диктофон у кресла и письма на столе', 'Квартира над машинным залом', hallAtQ('apt58', 0, 0)] :
    ['stairs', 'Поднимитесь на 58-й этаж Шпиля', 'Служебная лестница — в машинном зале, у двери справа. Код на замке — время, на котором стоят часы Шпиля', SPIRE]);
  r.story = 'Директор признался, что в 9:47 «записи нет», и отправил вас на пятьдесят восьмой этаж, куда сам не ходит.';
  r.log = [f.z13_in && 'Квартира 58 открыта кодом 0947', f.z13_heard && 'Диктофон: настоящий Лучинский остался в городе в день открытия', f.z13_letters && 'Письма адресованы Галине Лучинской, конструктору ЖИВИЦЫ', f.z13_dir && 'Директор узнал почерк: он помнит, как Лучинский писал, но не что'].filter((x): x is string => !!x);
  return r;
};

const QUESTS: ((c: QuestCtx) => SideQuest | null)[] = [
  altyn, borrowed, z02, z05, z10, z13,
  ({ flags: f }) => !(f.order_seen || f.order_pass || f.order_trial || f.order_in) ? null : q('order', 'Стальной Купол',
    f.order_suit ? ['done', 'Вы — послушники Ордена, и «Молот» вам впору', ''] :
    f.order_in ? ['suit', 'Ангар открыт. Наденьте силовую броню «Молот»', 'Подойдите к спине костюма и нажмите «действие». Выйти из брони — J', [FORT_STANDS[0][0], FORT_STANDS[0][1] - 2]] :
    f.order_core ? ['back', 'Отнесите ячейку Командору Ворону в Цитадель', 'Цитадель — большое здание с колоннами напротив ворот', [FORT.hq.x, FORT.hq.z]] :
    f.order_trial ? ['wreck', 'Найдите пропавший дозор и снимите ячейку с разбитого «Молота»', 'Дозор лежит в степи к юго-западу от форта. Рядом ходят часовые машины: держите укрытие между собой и стволом', [PATROL.x, PATROL.z]] :
    f.order_pass ? ['voron', 'Пропуск получен. Поговорите с Командором Вороном в Цитадели', 'Прямо от ворот через плац. Ворон расскажет, как заслужить силовую броню', [FORT.hq.x, FORT.hq.z]] :
    ['gate', 'В форт «Арсенал-9» не пускают без пропуска. Получите его у Паладина Рубежа', f.order_tag ? 'Планшет связного у вас. Отдайте его Рубежу у ворот' : 'Рубеж стоит у ворот. Его можно уговорить, заплатить сбор или вернуть планшет связного: его мотоцикл лежит у дороги к северо-востоку от ворот', f.order_tag ? [FORT.gate.x + 3, FORT.gate.z] : [COURIER.x, COURIER.z]]),
  ({ l05: l }) => {
    if (!l || l.stage === 'idle') return null; const p = VITYAZ_PASSWORDS[0], know = l.cluesFound.includes(p.id), at: [number, number] = [l.x, l.z];
    return q('vityaz', 'Последний патруль', l.stage === 'done' ? ['done', 'Смена «Витязя» окончена', ''] :
      l.stage === 'hostile' ? ['hostile', '«Витязь» принял вас за врагов. Отбейтесь', 'Он бьёт очередями: держитесь за укрытием', at] :
      l.stage === 'challenge' ? know ? ['answer', 'Отзыв найден. Вернитесь к «Витязю» и назовите его', 'Отзыв — «Солнце». Просто поговорите с ним', at] : ['clue', '«Витязь» ждёт довоенный отзыв. Найдите его в журнале часового', 'Журнал остался на заставе Хмыря, на шоссе к востоку от Ржавого Брода', [p.clueX, p.clueZ]] :
      l.stage === 'patrol' ? ['patrol', 'Идите впереди «Витязя» и уводите людей с дороги', 'Он идёт к Медногорску и стреляет в тех, кого не узнаёт. Подойдите к людям на шоссе раньше него', at] :
      ['izdelie', `Покажите «Витязю», что война кончилась: доказательств ${l.proofsShown.length} из 3`, 'Подойдите к нему в посёлке «Изделие» и выберите, что показать', at]);
  },
  ({ flags: f }) => !f.hw_job ? null : q('water', 'Чистая вода',
    f.hw_done ? ['done', 'В Солнечных Холмах снова чистая вода', ''] : f.hw_open ? ['back', 'Вода пошла чистая. Вернитесь к деду Архипу', 'Он ждёт в Солнечных Холмах', [447, 96]] :
    f.hw_fixed ? ['valve', 'Откройте вентиль под водонапорной башней', 'Вентиль внизу, у трубы', [441.7, 80]] : f.hw_got ? ['tank', 'Поставьте фильтр в бак на водонапорной башне', 'Наверх ведёт лестница', [438, 77.5]] : ['filter', 'Найдите запасной фильтр для водонапорной башни', 'Он лежит рядом с башней', [432.5, 75.6]]),
  ({ flags: f }) => !f.senka_job ? null : q('senka', 'Клетка для Сеньки',
    f.senka_paid ? ['done', 'Сенька дома', ''] : f.freed_senka ? ['back', 'Сенька свободен. Вернитесь к старосте Агафье в Сухой Ключ', '', [336.5, 565]] : ['cage', 'Освободите Сеньку на базе «Колесо»', 'Клетки в западном углу. Замок можно вскрыть тихо или сбить — но на шум сбежится вся банда', [WHEEL.x0 + 8, 0]]),
  ({ flags: f }) => !f.kl_song ? null : { ...q('song', 'Песня для колодца', f.kl_water ? ['done', 'В Сухом Ключе снова есть вода', ''] : ['play', 'Сыграйте на больших бутылках Дерева жажды: толстая, тонкая, рыжая, зелёная, снова толстая', 'Дерево растёт у колодца в Сухом Ключе. Сбились — начните с толстой', [324.2, 556]]), story: 'Колодец в Сухом Ключе пересох ещё до войны. Бабка деда Митрича верила, что вода ушла, потому что забыла свою песню.' },
  ({ flags: f }) => !f.king_job ? null : q('king', 'Король Покрышек',
    f.king_paid ? ['done', 'Голова Гайка расплатился за Короля', ''] : f.kingDead ? ['back', 'Короля больше нет. Заберите награду у Головы Гайки на Горе Мусора', '', [1364, (GORA.z0 + GORA.z1) / 2 + 14]] : ['kill', 'Разберитесь с Королём Покрышек на «Колесе»', 'Не лезьте в ворота в лоб: по углам вышки со стрелками', [(WHEEL.x0 + WHEEL.x1) / 2, 0]]),
  post3, ...UNION_CASES.map(c => unionCase(c.tab)),
];
export const sideQuests = (c: QuestCtx): SideQuest[] => QUESTS.map(f => f(c)).filter((x): x is SideQuest => !!x);
