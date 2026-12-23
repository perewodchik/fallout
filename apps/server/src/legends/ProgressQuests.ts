// Задания города «Прогресс» в мире (решение Р4, docs/locations/progress-v2.md):
// Z10 «Подземный цех» — Лида Воронец, клиника, цех под ней; три развязки: Правило 12, выкуп, рубильник.
// Z05 «Электроипподром» — Ося Каплун и его пульт: подставной забег, Ладыга или Баргузины.
// Z02 «Экскурсия для бедных» — Лариса Павловна ведёт по пяти остановкам; кто спрашивал, тому ужин в «Орбите» (Halls.ts).
// Z03 «Книга Баргузиных» — тётя Глаша, Илья у колеса, Книга должников в доме № 7; четыре развязки.
// Z04 «Секач по-крупному» — афиша у Эдуарда, запись у Скарлетт (500 жетонов или за Баргузиных), финал — legends/Zavtra.ts.
// Z06 «Железный ринг» — шасси «Метёлка» от Ладыги, рука и перфокарта за Аркой, бой с «Молотом» в Яме; Гвоздь просит лечь.
// Z07 «Карнавальная ночь» — труппа Эраста раздевает атташе Союза Прядко: четыре сцены в «Авроре»; сыграть, переиграть, предупредить, сдать Бравиной.
// Z08 «Оружейная палата» — ящики Артели трём покупателям на караванном дворе, книга заказов в столе Ладыги; молчать, выбрать сторону, сдать Директору, перековать.
// Z09 «Сто первый» — неделю без хлеба: мука у Баргузиных, штурм с Гвоздём, Книга Баргузиных про его мать, служебные ворота с Адой по Уставу.
// Z11 «Ограбление „Космоса“» — Вета про казну в баке; вход через боковую дверь (ключ Ильи) или шахту, куплет Веты, Наука 80 или резак Ладыги у люка.
// Z13 «Голос настоящего Лучинского» — после M11: лестница из машинного зала, квартира 58, диктофон, письма Галине (зацепка к главному сюжету).
// Люди, разговоры, вещи — packages/shared/src/legends/progress.ts и halls.ts; журнал — packages/shared/src/quests.ts
import { CHIP_ITEM_ID, HALLS, PLATEAU, skillValue, Z02_STOPS, Z13_RECORDER, TAPE_PARTS, hallAt, pw, type Interactable } from '@db/shared';
import { Uprising } from './Uprising.ts';
import { Armory } from './Armory.ts';
import { Heist } from './Heist.ts';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const ERAST = 'Эраст Вольный', PRYADKO = 'Ростислав Прядко', LUSYA = 'Комиссар Бравина (по телефону)';
const LADYGA = 'Мастер Самсон Ладыга', GVOZD = 'Лёха «Гвоздь» Пряхин', BARKER = 'Зазывала Ямы';
/** Z06: мощь робота по шкале Ладыги. Шасси 20 и штатное ядро 10, рука (пила 20, кувалда 28), карта (своя 10, «Акробат» 24). «Молот» держит до 70 */
export const RING_WIN = 70;
export const ringPower = (f: Record<string, unknown>) => 30 + (f.z06_rhammer ? 28 : f.z06_rsaw ? 20 : 0) + (f.z06_rcard ? 24 : 10);
const GLUHAR = 'Старшина цеха Глухарёв', VERA = 'Вера, по рации', LARISA = 'Экскурсовод Лариса Павловна';

export class ProgressQuests {
  readonly uprising: Uprising; readonly armory: Armory; readonly tank: Heist;
  constructor(private m: Mission, private room: WorldRoom) { this.uprising = new Uprising(m, room, (path, sp) => { this.z09(path, sp); }); this.armory = new Armory(m, room); this.tank = new Heist(m, room, clean => this.loot(clean)); }
  /** Враги исчезли не победой (Mission.foesLost) */
  foesLost() { this.uprising.foesLost(); this.armory.foesLost(); this.tank.foesLost(); }
  /** Отложенные реплики: [когда, кто, что, где слышно] */
  private queue: [number, string, string, [number, number, number] | undefined][] = [];

  private flag(id: string) { if (this.m.flags[id]) return false; this.m.flags[id] = true; this.m.sync(); return true; }
  private unflag(id: string) { if (!this.m.flags[id]) return; this.m.flags[id] = false; this.m.sync(); }
  private later(dt: number, who: string, text: string, near?: [number, number, number]) { this.queue.push([this.m.t + dt, who, text, near]); }
  private hallNear(id: 'apt58' | 'tseh'): [number, number, number] { const H = HALLS[id]; return [H.cx, (H.z0 + H.z1) / 2, 30]; }

  update() {
    const t = this.m.t;
    this.uprising.update(); this.armory.update(); this.tank.update();
    if (this.ringEnd && t >= this.ringEnd.at) { const e = this.ringEnd; this.ringEnd = null; e.run(); this.room.saveAll(); }
    if (this.room.legends.get('ring_fight') && t >= this.ringBusy) this.room.legends.set('ring_fight', '');   // бой кончился или мир загружен посреди боя
    if (this.room.legends.get('cosmos_alarm') && t >= this.alarmEnd && !this.tank.ringing) this.room.legends.set('cosmos_alarm', '');
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const [at, who, text, near] = this.queue[i]; if (t < at) continue;
      this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who, text, ...(near ? { near } : {}) });
    }
    // Z13: куски плёнки Лучинского собираются сами из того, что отряд уже сделал в городе, — но только когда известно, что искать
    if (this.m.knows('z13_heard')) for (const q of TAPE_PARTS) if (this.m.knows(q.flag) && this.room.legends.zavtra.tapePart(q.id)) this.later(3, 'Клод', `Кусок плёнки Лучинского: ${q.name.toLowerCase()}. ${q.got}`);
    // Z13: впервые вошли в квартиру 58 — шаг задания и тишина вместо гула машинного зала
    if (!this.m.flags.z13_in && [...this.room.players.values()].some(p => hallAt(p.s.x)?.id === 'apt58')) {
      this.flag('z13_in'); this.room.legends.zavtra.openApt58(); this.room.giveXp(20, 'Квартира 58');
      this.later(1.5, 'Клод', 'Часы стоят. Тут все часы стоят, даже наручные на руке у того, кто в кресле.', this.hallNear('apt58'));
    }
  }

  /** Нажали E у точки zq_*. true — обработано */
  use(p: Player, it: Interactable): boolean {
    if (it.id === 'zq_recorder') { this.recorder(); return true; }
    if (it.id === 'zq_letters') { this.letters(p); return true; }
    if (it.id === 'zq_punch') { if (this.flag('z13_punch')) this.later(1, 'Клод', 'Перфолента Лучинского. Рабочие записи: он диктовал, машина пробивала дырки. Переписал себе.', this.hallNear('sun')); return true; }
    if (it.id === 'zq_breaker') { this.breaker(); return true; }
    if (it.id === 'zq_ledger') { this.ledger(p); return true; }
    if (it.id === 'zq_ring') { this.ring(p); return true; }
    if (it.id === 'zq_phone') { this.phone(); return true; }
    if (it.id === 'zq_scripts') { this.scripts(p); return true; }
    if (it.id === 'zq_orders') { this.orders(p); return true; }
    if (it.id === 'zq_pit') { if (this.flag('z11_pit')) this.later(4, 'Клод', 'Шахта сухая наполовину. Крысы, ржавые скобы, и вы прямо под ракетой. Люк бака над вами, охрана смотрит в зал.'); return false; }   // дальше — обычный переход: rides.ts
    if (it.id === 'zq_tank') return this.tank.use(p, it);
    return false;
  }

  /** Диктофон: три записи с паузой; голос другой, чем у Директора внизу, — Клод это замечает */
  private recorder() {
    const near = this.hallNear('apt58');
    Z13_RECORDER.forEach((line, i) => this.later(i * 7, 'Голос с диктофона', line, near));
    this.later(Z13_RECORDER.length * 7 + 1, 'Клод', 'Это не тот голос, что внизу в мозаике. Похож, но живой. Директор внизу — запись того, кто сидит в кресле.', near);
    if (this.flag('z13_heard')) {
      this.room.giveXp(30, 'Голос настоящего Лучинского');
      this.later(Z13_RECORDER.length * 7 + 9, 'Клод', 'Половина плёнки осыпалась. Куски могли уцелеть у других: перфолента внизу, в машинном зале, семейная плёнка Эраста, экскурсия Ларисы Павловны и последний куплет у Веты.', near);
    }
  }

  /** Письма: вещь всем в квартире, Вера по рации узнаёт фамилию конструктора ЖИВИЦЫ */
  private letters(p: Player) {
    if (!this.flag('z13_letters')) return;
    this.room.give(p, { gen_pass_1: 1, luchinsky_jacket: 1, mech_bird: 1 }, 'Квартира 58');
    for (const q of this.room.players.values()) if (hallAt(q.s.x)?.id === 'apt58' && !q.inv.galina_letters) this.room.give(q, { galina_letters: 1 }, 'Квартира 58');
    this.room.giveXp(60, 'Письма Галине Лучинской');
    this.later(4, VERA, 'Лучинская? Галина Сергеевна? Так подписаны чертежи ЖИВИЦЫ. Я думала, это просто фамилия на штампе. Выходит, у неё был муж, и он ждал её здесь.');
    this.later(12, VERA, 'Привезите письма ко мне. Если она писала, куда везёт Регулятор, мы узнаем, где искать остальное.');
    this.room.saveAll();
  }

  /** Z03: Книга должников из шкафа Баргузиных — тому, кто взял */
  private ledger(p: Player) {
    if (!this.flag('z03_book')) return;
    this.room.give(p, { barguzin_ledger: 1 }, 'Дом № 7');
    this.room.giveXp(30, 'Книга должников');
    this.later(1.5, 'Клод', 'Двести фамилий. Глаша на сто сорок второй странице: сорок взяла, сто восемьдесят отдала, двести осталось. У соседей по странице то же самое.', [HALLS.house7.cx, 0, 30]);
    this.room.saveAll();
  }
  /** Z03: развязка. Книга уходит из рук (Илье, в Дирекцию или в огонь); Ося в Z05 был должен тем же Баргузиным */
  private z03(f: string, xp: number, why: string, sp: Player | undefined, chips: number) {
    if (this.m.flags.z03_done) return true;
    this.flag(f); this.flag('z03_done'); this.room.legends.set('z03_outcome', { z03_paid: 'paid', z03_sold: 'sold', z03_law: 'law', z03_burn: 'burned' }[f] ?? f);
    if (f === 'z03_burn') this.room.legends.set('debt_ledger_burned', true);
    if (f !== 'z03_paid') for (const q of this.room.players.values()) if (q.inv.barguzin_ledger) this.room.take(q, 'barguzin_ledger', q.inv.barguzin_ledger);
    if (chips) this.room.reward({ [CHIP_ITEM_ID]: chips }, f === 'z03_law' ? 'Дирекция Выставки' : 'Илья Баргузин');
    this.room.giveXp(xp, why);
    this.room.saveAll(); return true;
  }

  /** Z04: запись в финал. За Баргузиных или если обыграли Скарлетт в M11 — бесплатно, иначе 500 жетонов с того, кто говорит */
  private z04entry(sp: Player | undefined) {
    if (this.m.flags.z04_seat || this.m.flags.z04_done) return true;
    const freeByM11 = this.m.knows('m11_scarlett_won') || this.room.legends.get('m11_scarlett') === 'won';
    if (!this.m.flags.z04_ilya && !freeByM11) {
      if (!sp || (sp.inv[CHIP_ITEM_ID] ?? 0) < 500) { this.later(0.5, 'Скарлетт «Сияние»', 'Пятьсот, мои дорогие. Жетонами, у Сберкассы у Арки их меняют. Я не торгуюсь.'); return true; }
      this.room.take(sp, CHIP_ITEM_ID, 500);
    }
    this.flag('z04_seat'); this.room.saveAll(); return true;
  }

  /** Z06: у кого из отряда вещь — тот её и отдаёт */
  private takeAny(id: string): boolean {
    for (const q of this.room.players.values()) if ((q.inv[id] ?? 0) > 0) { this.room.take(q, id, 1); return true; }
    return false;
  }
  private yama(): [number, number, number] { return [...pw(PLATEAU.yama.x, PLATEAU.yama.z), 40]; }
  /** Z06: сборка на верстаке Ладыги. Детали уходят из сумок в робота; лучшая рука и «Акробат» остаются, если принесли позже */
  private build() {
    if (this.m.flags.z06_done) return;
    const f = this.m.flags;
    if (!f.z06_rchassis) { if (!this.takeAny('ring_chassis')) { this.later(1, LADYGA, 'А шасси где? «Метёлку» я вам отдал, несите её сюда.'); return; } this.flag('z06_rchassis'); }
    let news = false;
    if (!f.z06_rhammer && this.takeAny('ring_hammer')) { this.flag('z06_rhammer'); news = true; }
    if (!f.z06_rhammer && !f.z06_rsaw && this.takeAny('ring_saw')) { this.flag('z06_rsaw'); news = true; }
    if (!f.z06_rcard && this.takeAny('ring_card')) { this.flag('z06_rcard'); news = true; }
    if (!f.z06_rhammer && !f.z06_rsaw) { this.later(1, LADYGA, 'Шасси есть, а рук нет. Чем ей драться, шваброй? Пилу спросите у Тараса за Аркой, кувалду у Грини на Толкучке.'); return; }
    if (!news && f.z06_built) { this.later(1, LADYGA, 'Нового ничего не вижу. Робот тот же, и «Молот» тот же.'); return; }
    const power = ringPower(f), first = this.flag('z06_built');
    if (first) this.room.giveXp(50, 'Робот собран');
    if (power >= RING_WIN) {
      this.flag('z06_strong');
      this.later(1, LADYGA, f.z06_rcard ? `По моей шкале ${power}. С этой картой «Метёлка» вертится, как я в молодости. Ведите её в Яму, я буду там с «Молотом».` : `По моей шкале ${power}. Хватит. Ведите в Яму.`);
    } else this.later(1, LADYGA, `Собрал. По моей шкале ${power}, а «Молот» держит до семидесяти. Честно? Он её сложит: «Метёлка» стоит и ждёт удара. Ей нужна перфокарта поживее. Мотя-старьёвщик скупал архив Выставки, поройтесь у него.`);
    this.room.saveAll();
  }

  /** Z06: бой в Яме. Первый раз Гвоздь зовёт к себе; потом — три раунда, исход по мощи или по сговору */
  private ringBusy = 0;
  /** Итог боя: выдаётся с последним ударом, а не с первым */
  private ringEnd: { at: number; run: () => void } | null = null;
  private ring(sp: Player) {
    const f = this.m.flags;
    if (f.z06_done || this.m.t < this.ringBusy) return;
    const near = this.yama();
    if (!f.z06_asked) {
      this.flag('z06_call');
      this.room.fx.push({ k: 'say', who: GVOZD, text: 'Стой, не выпускай пока. Подойди к контейнерам, разговор есть. Две минуты.', near });
      return;
    }
    const power = ringPower(f), thrown = !!f.z06_throw, win = !thrown && power >= RING_WIN;
    const say = (dt: number, who: string, text: string) => this.later(dt, who, text, near);
    this.ringBusy = this.m.t + 22;
    this.room.legends.set('ring_fight', thrown ? 'thrown' : win ? 'win' : 'lost');   // по этой записи клиент показывает бой (RingFight.tsx)
    const end = (run: () => void) => { this.ringEnd = { at: this.m.t + 16, run }; }, who = () => this.room.players.get(sp.id) ?? [...this.room.players.values()][0];
    say(0, BARKER, 'Кубок Ладыги! Слева «Молот», три года никто не устоял. Справа «Метёлка», бывший уборщик с Выставки. Ставки закрыты!');
    say(5, BARKER, f.z06_rhammer ? 'Кувалда в кувалду! Звон на весь Сто первый!' : '«Метёлка» пилит «Молоту» колено, искры до первого ряда!');
    say(10, BARKER, f.z06_rcard ? 'Это что, кувырок? «Метёлка» кувыркается! «Молот» бьёт в пустое место!' : '«Метёлка» стоит и ждёт. «Молот» ждать не любит.');
    if (thrown) {
      say(15, BARKER, 'Третий раунд, и «Метёлка» падает сама! «Молот» даже не замахнулся! Чемпион тот же!');
      say(19, LADYGA, 'Сама упала. Руки у пилота дрожали, что ли. Ладно. Не моё дело.');
      say(22, GVOZD, 'Вот это я понимаю. Котлован сегодня гуляет, а завтра вооружается.');
      end(() => {
        this.flag('z06_thrown'); this.flag('z06_done'); this.room.legends.set('ring_robot_built', 'thrown');
        this.room.legends.zavtra.crowdAnger(15);
        this.room.reward({ caps: 150 }, 'Лёха «Гвоздь»');
        this.room.giveXp(200, 'Железный ринг: ставка Гвоздя');
      });
    } else if (win) {
      say(15, BARKER, '«Молот» лежит! Впервые за три года! Кубок Ладыги уходит банде!');
      say(19, LADYGA, 'Кувыркается, зараза. Я так не умею. Кубок ваш, а чертежи «Пахаря» покажу в «Автоматике», заходите.');
      if (f.z06_asked && !f.z06_throw) say(23, GVOZD, 'Выиграли. Котлован остался без денег. Запомню.');
      end(() => {
        this.flag('z06_win'); this.flag('z06_done'); this.room.legends.set('ring_robot_built', true);
        this.room.reward({ [CHIP_ITEM_ID]: 900 }, 'Кубок Ладыги');
        this.room.giveXp(300, 'Железный ринг: Кубок Ладыги');
      });
    } else {
      say(15, BARKER, '«Метёлка» лежит, «Молот» стоит. Чемпион тот же!');
      say(19, LADYGA, 'Железо у вас честное, а карта пустая. Найдите поживее и приходите, ринг никуда не денется.');
      end(() => this.flag('z06_lost'));
    }
    this.room.saveAll();
  }

  private aurora(): [number, number, number] { const H = HALLS.aurora; return [H.cx, 13, 30]; }
  /** Z07, сцена «Звонок»: актриса Люся играет комиссара Бравину, атташе слышит это из трубки в фойе */
  private phone() {
    if (this.m.flags.z07_done || !this.flag('z07_s3')) return;
    const near = this.aurora();
    this.room.fx.push({ k: 'say', who: LUSYA, text: 'Прядко? Бравина. Отчёт по облигациям у меня на столе к семи утра. Не будет отчёта — будет трибунал. Всё.', near });
    this.later(5, PRYADKO, 'Да, товарищ комиссар… Конечно, товарищ комиссар… К семи.', near);
    this.later(9, 'Клод', 'Голос в трубке молодой. Комиссар Бравина, если верить его лицу, старше лет на тридцать. Прядко этого не слышит.', near);
    this.room.giveXp(30, 'Сцена «Звонок»'); this.room.saveAll();
  }
  /** Z07: суфлёрская тетрадь — доказательство для Прядко и чистый бланк договора, чтобы переиграть Эраста */
  private scripts(p: Player) {
    if (!this.flag('z07_scripts')) return;
    this.room.give(p, { troupe_script: 1 }, 'Суфлёрская будка');
    this.later(1.5, 'Клод', '«Сцена третья. Звонок. Люся — комиссар Бравина». Атташе в тетради зовут «клиент». Между страниц чистый бланк договора с печатью «Авроры».', this.aurora());
    this.room.saveAll();
  }
  /** Z07: развязка. con_attache читают Z12 и Z14 (foiled — караваны Союза) */
  private z07(kind: 'done' | 'outplayed' | 'foiled' | 'reported' | 'blown', sp: Player | undefined) {
    if (this.m.flags.z07_done) return true;
    this.flag('z07_done'); this.flag(`z07_${kind}`); this.room.legends.set('con_attache', kind);
    const near = this.aurora(), [chips, xp] = ({ done: [750, 200], outplayed: [1000, 300], foiled: [500, 250], reported: [0, 150], blown: [0, 50] } as const)[kind];
    if (chips) this.room.reward({ [CHIP_ITEM_ID]: chips }, kind === 'foiled' ? PRYADKO : ERAST);
    this.room.giveXp(xp, 'Карнавальная ночь');
    if (kind === 'foiled') for (const q of this.room.players.values()) if (q.inv.troupe_script) this.room.take(q, 'troupe_script', q.inv.troupe_script);
    if (kind === 'reported' || kind === 'blown') this.flag('z07_gone');
    const line = {
      done: 'Занавес! Атташе подписал. Ваша доля — три тысячи облигаций, по курсу Выставки семьсот пятьдесят жетонов. Приходите ещё, у меня на каждый сезон по атташе.',
      outplayed: 'Подменили бланк в четвёртом акте? У меня на глазах? Браво! Тридцать лет на сцене, лучшего не видел. Договор ваш, я аплодирую стоя.',
      foiled: 'Вы унесли мою суфлёрскую тетрадь. В «Аврору» вам теперь только с билетом, и на галёрку.',
      blown: 'Провал. Он ушёл сдаваться сам. Ни подписи, ни премьеры, ни гонорара. Учите роль, товарищи.',
      reported: '',
    }[kind];
    if (line) this.later(kind === 'foiled' ? 6 : 2, ERAST, line, near);
    if (kind === 'reported') this.later(12, 'Комиссар Бравина (радиограмма)', 'Сигнал получен. Атташе Прядко отозван в Элеватор, вместо него приедет другой. Благодарим за бдительность.');
    this.room.saveAll(); return true;
  }

  /** Z11: люк бака. Нужны вход (ключ или шахта) и способ открыть (Наука 80 или резак). Тихо — когда вход свой, поёт Вета и замок вскрыт без огня */
  private alarmEnd = 0;
  private loot(clean: boolean) {
    const f = this.m.flags; if (f.z11_done || !this.room.legends.zavtra.heistDone(clean)) return;
    this.flag('z11_done'); this.flag(clean ? 'z11_clean' : 'z11_loud'); this.unflag('z11_crack1'); this.unflag('z11_crack2');
    if (!clean) { this.alarmEnd = this.m.t + 30; this.room.legends.set('cosmos_alarm', true); }   // ещё полминуты сирены и красных огней: вид — RocketHatch (ZavtraHalls.tsx)
    const chips = (clean ? 600 : 400) + (f.z06_win ? 300 : 0);
    this.room.reward({ [CHIP_ITEM_ID]: chips, sun1_report: 1, cosmos_gold_chip: clean ? 3 : 1 }, 'Топливный бак «Космоса»');
    this.later(4, 'Клод', `Считаю: золото, жетоны${f.z06_win ? ', и «Метёлка» унесла вдвое больше' : ''}. И папка: отчёт о «Солнце-1», на нём рукой Скарлетт: «Пусть горит».`);
    if (!clean) this.later(11, 'Скарлетт «Сияние», по рации', 'Лица у вас запоминающиеся. Столы для вас закрыты, пока я не остыну. Я остываю медленно.');
    this.room.giveXp(clean ? 400 : 300, 'Ограбление «Космоса»');
    this.room.saveAll();
  }

  /** Z09: исход для толпы (Zavtra.resolveCrowd) и сцена у Арки репликами */
  private z09(path: 'fed' | 'leader_gvozd' | 'leader_ada' | 'calmed', sp: Player | undefined) {
    if (this.m.flags.z09_done || !this.room.legends.zavtra.resolveCrowd(path)) return true;
    this.flag('z09_heard'); this.flag('z09_done'); this.flag(`z09_${path}`);
    const arch: [number, number, number] = [...pw(0, PLATEAU.wall.z1 + 10), 130], ADA = 'Доктор Ада Кесс', STARSHINA = 'Старшина Кнутов';
    if (path === 'fed') {
      this.later(3, ADA, 'Мука пришла. С печатью Союза, но мука. Котлован сегодня ест хлеб, а не крапиву.', arch);
      this.later(9, GVOZD, 'Пожрали, и сразу тише. Ладно. Пока.', arch);
      this.room.reward({ caps: 120 }, 'Доктор Ада Кесс');
    } else if (path === 'leader_gvozd') {
      if (this.m.flags.z09_quiet) { this.later(2, GVOZD, 'Просто взяли и открыли? …Сто первый! Идём спокойно. Кто тронет фонтан, того я сам!', arch); this.later(8, 'Старшина Кнутов', 'Семь лет стоял. Пойду домой, жене расскажу.', arch); }
      else { this.later(1, GVOZD, 'Бегут! Ворота наши! Раненых к Аде, всех, железных тоже волоките!', arch); this.later(7, ADA, 'Девятнадцать человек на одного врача. Поздравляю с победой.', arch); }
      this.later(12, 'Голос из динамика', 'Внимание, товарищи посетители. На Выставке нештатная ситуация. Просим оставаться в павильонах.');
    } else if (path === 'leader_ada') {
      this.later(2, ADA, 'Слышали? Днём и без железа. Рая, иди первая, ты этот проспект семь лет моешь.', arch);
      this.later(8, STARSHINA, 'Правило шесть… Есть такое. Служебные ворота открыты с девяти до шести. С оружием не пускаю, по правилу один.', arch);
    } else this.later(4, 'Голос из толпы', 'Гвоздь пошёл к Кварталу! Один, без стволов. Говорит, разговор у него к Баргузиным.', arch);
    this.room.giveXp(path === 'fed' || path === 'leader_ada' ? 300 : 250, 'Сто первый');
    this.room.saveAll(); return true;
  }

  /** Z08: два ящика покупателю. Без ящиков в сумках отряда — только ворчание */
  private deliver(end: string, sp: Player | undefined) {
    if (this.m.flags[end] || this.m.flags.z08_done) return;
    const n = [...this.room.players.values()].reduce((a, q) => a + (q.inv.arms_crate ?? 0), 0);
    if (n < 2) { this.later(1, 'Клод', 'Ящиков с собой нет. Они у Ладыги в накладной, а не у нас в руках.'); return; }
    this.takeAny('arms_crate'); this.takeAny('arms_crate'); this.flag(end);
    this.room.reward({ [CHIP_ITEM_ID]: 100 }, 'Покупатель Артели');
    this.room.giveXp(40, 'Ящики Артели доставлены');
    if (this.m.flags.z08_wheel && this.m.flags.z08_union && this.m.flags.z08_order) {
      this.flag('z08_all'); this.later(3, 'Клод', 'Три покупателя, три «только нам». Одни и те же бирки. Мастер торгует со всеми тремя войнами сразу.');
    }
    this.room.saveAll();
  }
  /** Z08: книга заказов из стола Ладыги */
  private orders(p: Player) {
    if (!this.flag('z08_book')) return;
    this.room.give(p, { ladyga_orders: 1 }, 'Стол Ладыги');
    this.room.giveXp(30, 'Книга заказов');
    this.later(1.5, 'Клод', 'Колесо — шесть ящиков. Союз — шесть. Орден — шесть. На каждой странице: «только вам». Почерк один.', this.slots());
    this.room.saveAll();
  }
  private slots(): [number, number, number] { const H = HALLS.slots; return [H.cx, -6, 30]; }
  /** Z08: развязка. arms_side читают R07, Z14 и линия «Живая вода» */
  private z08(kind: 'raiders' | 'union' | 'order' | 'everyone' | 'closed' | 'plow', sp: Player | undefined) {
    if (this.m.flags.z08_done) return true;
    this.flag('z08_done'); this.flag(`z08_${kind}_end`);
    const side = kind === 'closed' || kind === 'plow' ? 'nobody' : kind;
    this.room.legends.set('arms_side', side);
    if (kind === 'closed') this.room.legends.set('armory_closed', true);
    if (kind === 'plow') this.room.legends.set('artel_plow', true);
    const [chips, xp] = ({ raiders: [600, 200], union: [600, 250], order: [600, 250], everyone: [1200, 150], closed: [300, 250], plow: [600, 350] } as const)[kind];
    if (chips) this.room.reward({ [CHIP_ITEM_ID]: chips }, kind === 'closed' ? 'Дирекция Выставки' : 'Оружейная палата');
    this.room.giveXp(xp, 'Оружейная палата');
    for (const q of this.room.players.values()) { if (q.inv.arms_crate) this.room.take(q, 'arms_crate', q.inv.arms_crate); if (kind !== 'everyone' && q.inv.ladyga_orders) this.room.take(q, 'ladyga_orders', q.inv.ladyga_orders); }
    if (kind === 'plow') this.later(1.5, LADYGA, 'Вы знаете, как бьют, раз у вас Кубок или кресло. Ладно. С понедельника Артель делает «Пахарей». Ящики обратно на склад, переплавим на лемеха.', this.slots());
    this.room.saveAll(); return true;
  }

  /** Z10, третья развязка: выключили конвейер — цех встал, всех выгоняют наверх, Костя уходит с толпой. Старшина запомнит */
  private breaker() {
    if (this.m.flags.z10_home) return;
    this.flag('z10_riot'); this.flag('z10_home'); this.room.legends.zavtra.resolveShop('riot');
    const near = this.hallNear('tseh');
    this.room.fx.push({ k: 'say', who: GLUHAR, text: 'Кто трогал рубильник?! Стоять! Всем стоять!', near });
    this.later(3, 'Голос из толпы', 'Конвейер встал! Наверх, пока не починили!', near);
    this.later(7, GLUHAR, 'Я вас запомнил. Дирекция всё узнает, а мне за вас отвечать.', near);
    this.room.giveXp(50, 'Цех встал');
  }

  /** Исходы разговоров z10_*. true — обработано */
  dialogEnd(end: string, sp: Player | undefined): boolean {
    if (/^z08_(amb_|back|pair)/.test(end)) return this.armory.dialogEnd(end, sp);
    if (end.startsWith('z09_') && end !== 'z09_calm') return this.uprising.dialogEnd(end, sp);
    switch (end) {
      case 'z10_job': this.flag('z10_job'); return true;
      case 'z13_dir': if (this.flag('z13_dir')) this.room.giveXp(25, 'Директор узнал почерк'); return true;
      case 'z10_rule12': this.flag('z10_rule12'); return true;
      case 'z10_rule': this.flag('z10_rule'); this.flag('z10_home'); this.room.legends.zavtra.resolveShop('charter'); this.room.giveXp(80, 'Правило двенадцать'); return true;
      case 'z10_buy': this.flag('z10_buy'); this.flag('z10_home'); this.room.legends.zavtra.resolveShop('deal'); this.room.giveXp(40, 'Костя выкуплен'); return true;
      case 'z10_paid':
        if (!this.flag('z10_paid')) return true;
        this.room.reward({ caps: 40, stim: 1 }, 'Лида Воронец');
        this.room.giveXp(40, 'Костя дома'); this.room.saveAll(); return true;
      // Z02 «Экскурсия для бедных»: Лариса уходит из будки и ждёт на остановке N
      case 'z02_go': if (!this.m.flags.z02_done) { this.flag('z02_out'); this.tourAt(1); } return true;
      case 'z02_stop': this.tourAt(0); this.unflag('z02_out'); return true;
      case 'z02_end': return this.tourEnd();
      // Z02: как Лариса водит дальше. Правда — слушатели у будки и выговор Дирекции; текст — чаевые за молчание
      case 'z02_truth': if (this.flag('z02_truth')) { this.room.giveXp(60, 'Экскурсия без бумажки'); this.room.legends.zavtra.crowdAnger(-10); this.later(4, 'Голос из динамика', 'Экскурсовод Кравцова, верните текст экскурсии. Экскурсовод Кравцова!'); this.room.saveAll(); } return true;
      case 'z02_script': if (this.flag('z02_script')) { this.room.reward({ [CHIP_ITEM_ID]: 25 }, 'Лариса Павловна'); this.room.saveAll(); } return true;
      case 'z05_free': if (this.flag('z05_free')) { this.room.giveXp(80, 'Ося на свободе'); this.later(3, GLUHAR, 'Каплун! С вещами на выход! Вещей у тебя нет, так что просто на выход.', this.hallNear('tseh')); this.room.saveAll(); } return true;
      // Z04 «Секач по-крупному»: Илья сажает за стол за маму, Ладыга продаёт тоник, Скарлетт записывает в финал
      case 'z04_ilya': this.flag('z04_ilya'); return true;
      case 'z04_tonic': if (sp) this.room.give(sp, { stone_face_tonic: 1 }, 'Мастер Ладыга'); return true;
      case 'z04_entry': return this.z04entry(sp);
      // Z06 «Железный ринг»: шасси от Ладыги, детали у Тараса, Грини и Моти, сборка у Ладыги, сговор с Гвоздём
      case 'z06_chassis': if (this.flag('z06_chassis') && sp) this.room.give(sp, { ring_chassis: 1 }, 'Мастер Ладыга'); return true;
      case 'z06_saw': if (sp) this.room.give(sp, { ring_saw: 1 }, 'Механик Тарас'); return true;
      case 'z06_hammer': if (sp) this.room.give(sp, { ring_hammer: 1 }, 'Шинник Гриня'); return true;
      case 'z06_card': if (sp) this.room.give(sp, { ring_card: 1 }, 'Старьёвщик Мотя'); return true;
      case 'z06_build': this.build(); return true;
      case 'z06_throw': this.flag('z06_asked'); this.flag('z06_throw'); return true;
      case 'z06_fair': this.flag('z06_asked'); this.unflag('z06_throw'); return true;
      // Z07 «Карнавальная ночь»: сцены с атташе и Эрастом; провал проверки — подозрение (два провала — Прядко ничего не подпишет)
      case 'z07_join': this.flag('z07_join'); return true;
      // Z11: куплет Веты, ключ Ильи, резак Ладыги
      case 'z11_song': case 'z11_key': this.flag(end); return true;
      case 'z11_cutter': if (this.flag('z11_cutter') && sp) this.room.give(sp, { ladyga_cutter: 1 }, 'Мастер Ладыга'); return true;
      // Z09 «Сто первый»
      case 'z09_calm': return this.z09('calmed', sp);
      // Z08 «Оружейная палата»
      case 'z08_job': if (this.flag('z08_job') && sp) this.room.give(sp, { arms_crate: 6 }, 'Мастер Ладыга'); return true;
      case 'z08_wheel': case 'z08_union': case 'z08_order': this.deliver(end, sp); return true;
      case 'z08_raiders': return this.z08('raiders', sp);
      case 'z08_union_side': return this.z08('union', sp);
      case 'z08_order_side': return this.z08('order', sp);
      case 'z08_everyone': return this.m.flags.z08_all ? this.z08('everyone', sp) : true;
      case 'z08_closed': return this.z08('closed', sp);
      case 'z08_plow':
        if (this.m.flags.z06_win || this.m.flags.z04_win) return this.z08('plow', sp);
        this.later(1.5, LADYGA, 'Повода нет. Был бы у вас Кубок Ямы или кресло в Совете, я бы вас слушал. А пока стволы кормят.'); return true;
      case 'z07_s1': if (this.flag('z07_s1')) this.room.giveXp(30, 'Сцена «Знакомство»'); return true;
      case 'z07_s2': if (this.flag('z07_s2')) this.room.giveXp(30, 'Сцена «Ставка»'); return true;
      case 'z07_s1x': case 'z07_s2x': this.flag(end); this.flag(end.slice(0, -1)); if (this.m.flags.z07_s1x && this.m.flags.z07_s2x) this.flag('z07_sus'); return true;
      case 'z07_done_con': return this.z07('done', sp);
      case 'z07_outplay': return this.z07('outplayed', sp);
      case 'z07_foiled': return this.z07('foiled', sp);
      case 'z07_report': return this.z07('reported', sp);
      case 'z07_blown': return this.z07('blown', sp);
      // Z03 «Книга Баргузиных»: заплатили за Глашу, продали Книгу Илье, отдали Директору, сожгли в Глашином костре
      case 'z03_paid': return this.z03('z03_paid', 60, 'Глаша ничего не должна', sp, 0);
      case 'z03_sold': return this.z03('z03_sold', 30, 'Книга вернулась к Баргузиным', sp, 300);
      case 'z03_law': return this.z03('z03_law', 120, 'Займы Баргузиных отменены', sp, 300);
      case 'z03_burn': return this.z03('z03_burn', 120, 'Книга сгорела', sp, 0);
      // Z05 «Электроипподром»: Ося со своим пультом. Сам забег и доля Оси — legends/Zavtra.ts (osyaPayday)
      case 'z05_deal': if (this.flag('z05_deal') && sp) this.room.give(sp, { [CHIP_ITEM_ID]: 100 }, 'Ося Каплун'); return true;
      case 'z05_law': return this.z05('z05_law', 'law', 100, 'Приёмник снят', sp, 0);
      case 'z05_nina': return this.z05('z05_nina', 'nina', 60, 'Ося сдан Баргузиным', sp, 400);
    }
    const n = /^z02_next(\d)$/.exec(end); if (n) { this.tourAt(+n[1] + 1); return true; }
    return false;
  }

  /** Z02: Лариса на остановке n (0 — нигде, вернулась в будку) */
  private tourAt(n: number) {
    for (let i = 1; i <= Z02_STOPS.length; i++) if (i !== n) this.unflag(`z02_at${i}`);
    if (n) this.flag(`z02_at${n}`);
  }
  /** Z02: дошли до Шпиля. Путеводитель всем, опыт за каждый вопрос; три вопроса и больше — ужин в «Орбите» за её счёт */
  private tourEnd() {
    if (this.m.flags.z02_done) return true;
    const asked = Z02_STOPS.filter((_, i) => this.m.flags[`z02_q${i + 1}`]).length, [x, z] = Z02_STOPS[Z02_STOPS.length - 1][1], near: [number, number, number] = [...pw(x, z), 25];
    this.tourAt(0); this.unflag('z02_out'); this.flag('z02_done');
    for (const q of this.room.players.values()) if (!q.inv.zavtra_guidebook) this.room.give(q, { zavtra_guidebook: 1 }, 'Лариса Павловна');
    this.room.giveXp(100 + 20 * asked, 'Экскурсия для бедных');
    if (asked >= 3) { this.flag('z02_dinner'); this.later(2, LARISA, 'Вы спрашивали больше, чем вся Дирекция за двадцать лет. Скажу Эдуарду в «Орбите», чтобы ужин «Лунная дорожка» для вас был за мой счёт.', near); }
    else this.later(2, LARISA, 'Приходите ещё. В следующий раз спрашивайте: я знаю много такого, чего нет в путеводителе.', near);
    this.room.saveAll(); return true;
  }

  /** Z05: дело закрыто без подставного забега. Ладыга снимает приёмник; Ирина Баргузина платит, а Ося уходит в цех */
  private z05(f: string, val: string, xp: number, why: string, sp: Player | undefined, chips: number) {
    if (this.m.flags.z05_done) return true;
    this.flag(f); this.flag('z05_done'); this.room.legends.set('race_fixed', val);
    if (chips) this.room.reward({ [CHIP_ITEM_ID]: chips }, 'Ирина Баргузина');
    this.room.giveXp(xp, why);
    if (val === 'nina') this.later(5, 'Голос из динамика', 'Букмекер Каплун, пройдите к служебному лифту клиники. Букмекер Каплун.');
    this.room.saveAll(); return true;
  }
}
