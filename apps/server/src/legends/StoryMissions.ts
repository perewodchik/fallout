// Серверный контроллер сюжетных заданий M03 «Пожарный пикап», M06 «Своя заправка», M07 «Король Покрышек» и M08 «Кассеты Веры».
// Общие данные — packages/shared/src/legends/storyMissions.ts; журнал — packages/shared/src/quests.ts.
import {
  ENEMIES, ES, M03_AT, M03_CHASE_RAIDERS, M03_FUEL_RAIDERS, M06_AT, M06_RAID_SPAWNS, M06_SQUATTERS,
  M07_AT, M07_HEIR_GUARDS, M07_RACE_POINTS, M07_RACE_TIME, PS, S, STATION, VERA_TAPES,
  addItems, levelAt, powerOf, type Interactable,
} from '@db/shared';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';
import { valueOf } from '../Mission.ts';

const DT = 1 / 30;
export type M07Outcome = 'race' | 'deal' | 'storm' | 'sabotage' | 'heir_trade';

export class StoryMissions {
  private slow = 0;
  private raceT: number | null = null;   // null — гонка не идёт в этом запуске сервера
  private raceCp = 0;

  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.m.sync(); this.r.saveAll(); }
  private alivePlayers() { return [...this.r.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4); }
  private hasMateNear(p: Player, dist = 5): boolean {
    for (const o of this.r.players.values()) if (o !== p && o.state === PS.Ok && Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z) <= dist) return true;
    const k = this.r.klod?.body;
    return !!(k && k.state === PS.Ok && Math.hypot(k.s.x - p.s.x, k.s.z - p.s.z) <= dist);
  }
  private countAlive(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead).length; }

  /** Тик: автозапуск M06/M07, финиш поездки M03, чекпоинты гонки M07, синхронизация L09 саботажа и M08 */
  update() {
    const f = this.f;
    if (f.m07_race_active && this.raceT === null) {   // мир загружен посреди гонки: часов нет — снять без проигрыша
      f.m07_race_active = false; this.raceCp = 0; this.r.legends.set('m07_race_cp', 0); this.m.sync();
      this.m.say('Ржавый', 'Заезд сорвался, не считаем. Готовы заново — подходите к воротам.');
    }
    if (f.m07_race_active && this.raceT !== null) {
      this.raceT -= DT;
      const cp = M07_RACE_POINTS[this.raceCp];
      const ps = this.alivePlayers();
      if (cp && ps.some(p => this.r.garage.of(p.id) && Math.hypot(p.s.x - cp.at[0], p.s.z - cp.at[1]) < 16)) {   // вешку берут на колёсах, пешком не считается
        this.raceCp++;
        this.r.legends.set('m07_race_cp', this.raceCp);
        if (this.raceCp >= M07_RACE_POINTS.length) {
          this.raceT = null; this.finishRace();
        } else {
          const next = M07_RACE_POINTS[this.raceCp];
          this.m.say('Ржавый', `Вешка пройдена! Следующая точка — ${next.name}. Осталось ${Math.max(1, Math.ceil(this.raceT))} с!`);
        }
      } else if (this.raceT <= 0) {
        f.m07_race_active = false;
        this.raceCp = 0;
        this.r.legends.set('m07_race_cp', 0);
        this.m.say('Ржавый', 'Время вышло! Король смеётся на троне. Хотите реванш — подходите к воротам.');
        this.m.sync();
      }
    }

    if ((this.slow += DT) < 0.5) return;
    this.slow = 0;
    const ps = this.alivePlayers();
    if (!ps.length) return;

    // M03: доехать на починенном пикапе до моста Ржавого Брода
    if (f.m03_fixed && !f.m03_done) {
      const atBridge = ps.some(p => this.r.garage.of(p.id)?.[0].type === 'farmer' && Math.hypot(p.s.x - M03_AT.bridge[0], p.s.z - M03_AT.bridge[1]) < 40);
      if (atBridge) this.completeM03();
    }

    // M06: автоматический старт при подходе к заправке «Атом-Ойл»
    if (!f.m06_started && !f.m06_done && this.m.stage >= S.light && ps.some(p => Math.hypot(p.s.x - STATION.x, p.s.z - STATION.z) < 24)) {
      this.startM06();
    }
    if (f.m06_started && !f.m06_cleared && ps.some(p => Math.hypot(p.s.x - STATION.x, p.s.z - STATION.z) < 90)) this.putSquatters();
    // Если уже построили базу до того, как расчистили заправку
    if (f.m06_cleared && !f.m06_built) this.onBaseChanged();

    // M07: старт после кассеты Веры № 4, M11 или заказа Гайки
    if (!f.m07_started && !f.m07_done && (f.volna_tape || f.m11_bye || f.king_job)) {
      this.set('m07_started');
    }
    // Интеграция L09: саботаж топлива в «Чужом лице» сразу работает и для M07
    if (!f.m07_sabotaged && this.r.legends.mednogorsk.isL09FuelSabotaged()) {
      this.applyM07Sabotage();
    }
    // M08: сверка счётчика кассет Веры
    this.checkM08();
  }

  // =========================================================================
  // M03 «Пожарный пикап»
  // =========================================================================
  startM03() {
    if (this.f.m03_started || this.f.m03_done) return;
    this.set('m03_started');
    if (!this.countAlive('m03_fuel')) {
      const [, k] = this.r.scale();
      for (const [x, z, id] of M03_FUEL_RAIDERS.slice(0, Math.max(2, Math.round(2 * k)))) {
        const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = 'm03_fuel';
      }
    }
  }

  private repairPickup(p: Player) {
    const f = this.f;
    if (f.m03_fixed) return;
    for (const q of this.r.players.values()) {
      for (const id of ['m03_wheel_part', 'm03_battery_part', 'm03_fuel_part']) {
        if (q.inv[id]) this.r.take(q, id, q.inv[id]);
      }
    }
    // Починить и усилить пожарный пикап (PARKING[0])
    const car = this.r.garage.cars[0];
    if (car) {
      car.gone = 0; car.fuse = 0; car.hp = car.def.hp;
    }
    this.r.giveXp(100, 'Ремонт пожарного пикапа');
    this.set('m03_fixed');
    this.m.say('Механик Михалыч', 'Завелась, родная! Слышите, как ровно бьёт? Садитесь в пикап, прогоните его до моста Ржавого Брода — а сирена на гудок работает!');
    if (!this.countAlive('m03_chase')) {
      const [, k] = this.r.scale();
      for (const [x, z, id] of M03_CHASE_RAIDERS.slice(0, Math.max(2, Math.round(2 * k)))) {
        const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = 'm03_chase';
      }
    }
    void p;
  }

  private completeM03() {
    if (this.f.m03_done) return;
    this.set('m03_done');
    this.r.legends.setMany({ m03_done: true, perk_driving: true });
    for (const p of this.r.players.values()) this.r.give(p, { caps: 120 }, 'Пожарный пикап');
    this.r.giveXp(400, 'Пожарный пикап «Фермер-56»');
    this.m.say('Механик Михалыч', 'Отличная езда! Красный «Фермер-56» теперь ваш насовсем. Держите перк «Вождение» и сто двадцать крышек на бензин.');
  }

  // =========================================================================
  // M06 «Своя заправка»
  // =========================================================================
  startM06() {
    if (this.f.m06_started || this.f.m06_done) return;
    this.set('m06_started');
    this.putSquatters();
    this.m.say('Главарь «Бензобак»', 'Эй, синие! Заправка занята! Подходите ко мне, поговорим — не лезьте к колонкам без спроса!');
  }

  /** Банда Бензобака на заправке, пока место не расчищено. Зовётся и из update: после гибели отряда или перезапуска банда возвращается */
  private putSquatters() {
    if (this.f.m06_cleared || this.countAlive('m06_squat')) return;
    for (const [x, z, id] of M06_SQUATTERS) { const e = this.r.spawnAt(ENEMIES[id], x, z, { passive: true }); e.tag = 'm06_squat'; }
  }
  /** Враги исчезли не победой (Mission.foesLost): с Бензобаком можно говорить снова, рубильник снова включает налёт */
  foesLost() {
    const f = this.f;
    if (f.m06_started && !f.m06_cleared) f.m06_benzobak_gone = false;
    if (f.m06_raid_active) { f.m06_raid_active = false; this.r.legends.set('m06_sign_on', false); this.m.say('Кривой Лёня', 'Вывеска на «Атом-Ойл» погасла. Отдышитесь и щёлкните рубильник ещё раз.'); }
  }

  private startM06Fight() {
    if (this.f.m06_cleared) return;
    this.f.m06_benzobak_gone = true;
    for (const e of this.r.enemies) if (e.tag === 'm06_squat' && e.state !== ES.Dead) { e.passive = false; e.alert = 60; }
    if (!this.r.enemies.some(e => e.tag === 'm06_squat' && e.def.name === 'Главарь «Бензобак»' && e.state !== ES.Dead)) {
      const boss = this.r.spawnAt({ ...ENEMIES.raider_shot, name: 'Главарь «Бензобак»' }, M06_AT.benzobak[0], M06_AT.benzobak[1]);
      boss.tag = 'm06_squat'; boss.alert = 60;
    }
    this.m.sync();
  }

  private clearM06Squatters(cook: boolean) {
    this.r.enemies = this.r.enemies.filter(e => e.tag !== 'm06_squat');
    this.f.m06_cleared = true;
    if (cook) {
      this.f.m06_cook = true;
      this.r.legends.set('m06_cook', true);
      this.r.giveXp(120, 'Бензобак стал поваром');
      this.m.say('Повар Бензобак', 'База ваша, кухня моя! Ставьте генератор и первые стены (клавиша B) — заживём!');
    } else {
      this.f.m06_benzobak_gone = true;
      this.r.giveXp(120, 'Заправка «Атом-Ойл» очищена');
      this.m.say('Пустошь', 'На заправке «Атом-Ойл» чисто! Постройте генератор и первые две постройки базы (клавиша B).');
    }
    this.m.sync();
    this.onBaseChanged();
    this.r.saveAll();
  }

  /** Вызывается из Base.ts при постройке любой детали базы */
  onBaseChanged() {
    const f = this.f;
    if (!f.m06_cleared || f.m06_built || f.m06_done) return;
    const pieces = [...this.r.base.pieces.values()];
    if (powerOf(pieces).make > 0 && pieces.length >= 3) {
      this.set('m06_built');
      this.r.giveXp(150, 'Первая стройка на «Атом-Ойл»');
      this.m.say('Кривой Лёня', 'На шоссе седьмом зашумел генератор! Включайте рубильник вывески «Атом-Ойл» у дороги — пусть вся долина увидит вашу базу!');
    }
  }

  private startM06Raid() {
    const f = this.f;
    if (!f.m06_built || f.m06_done || f.m06_raid_active) return;
    this.set('m06_raid_active');
    this.r.legends.set('m06_sign_on', true);
    this.m.say('Кривой Лёня', 'Внимание долине! На шоссе седьмом загорелась вывеска «Атом-Ойл» — здесь новая банда! Только держитесь: рейдеры уже идут на огонёк.');
    const [, k] = this.r.scale();
    const n = Math.min(M06_RAID_SPAWNS.length, Math.max(3, Math.round(3 * k)));
    for (const [x, z, id] of M06_RAID_SPAWNS.slice(0, n)) {
      const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = 'm06_raid'; e.state = ES.Chase; e.alert = 999;
    }
  }

  /** Вызывается при победе в пробном налёте M06 или в налёте Base.ts по колоколу */
  onBaseRaidWon() {
    const f = this.f;
    if (!f.m06_built || f.m06_done) return;
    f.m06_raid_active = false;
    this.set('m06_done');
    this.r.legends.setMany({ m06_done: true, base_claimed: true, h1_unlocked: true });
    for (const p of this.r.players.values()) this.r.give(p, { caps: 200 }, 'Своя заправка');
    addItems(this.r.base.stock, { steel: 20, wood: 15, concrete: 15, elec: 4, copper: 6 });
    this.r.broadcast('base', this.r.base.full());
    this.r.giveXp(800, 'Своя заправка «Атом-Ойл»');
    this.m.say('Кривой Лёня', 'Налёт на «Атом-Ойл» отбит! В долине появилась настоящая банда. Открыт общий склад, гараж и доска планирования (ограбление каравана «Золотой Брамин» доступно).');
  }

  // =========================================================================
  // M07 «Король Покрышек»
  // =========================================================================
  calmWheel() {
    for (const e of this.r.enemies) if (e.tag.startsWith('wild:wheel') && e.state !== ES.Dead) { e.passive = true; e.alert = 0; e.target = ''; e.state = ES.Idle; }
  }

  private startRace() {
    this.f.m07_started = true;
    this.f.m07_race_active = true;
    this.raceCp = 0;
    this.raceT = M07_RACE_TIME;
    this.r.legends.set('m07_race_cp', 0);
    this.calmWheel();
    this.m.sync();
    this.m.say('Ржавый', `Гонка пошла! Первая вешка — ${M07_RACE_POINTS[0].name}. Садитесь в машину: ${M07_RACE_TIME} секунд на круг!`);
  }

  private finishRace() {
    this.f.m07_race_active = false;
    this.f.m07_race_won = true;
    this.f.wheel_ally = true;
    this.r.legends.setMany({ m07_race_won: true, wheel_ally: true, car_paint_crown: true });
    this.calmWheel();
    this.r.giveXp(250, 'Победа в гонке «Колеса»');
    this.m.sync();
    this.m.say('Король Покрышек', 'Обставили моих ребят на моём же Кольце?! Ха! Держу слово: ворота открыты, краска «Корона» ваша, а «аппарат» забирайте из старого грузовика во дворе.');
  }

  private applyM07Sabotage() {
    if (this.f.m07_sabotaged) return;
    this.f.m07_started = true;
    this.f.m07_sabotaged = true;
    this.r.legends.set('m07_sabotaged', true);
    for (const e of this.r.enemies) {
      if (e.tag.startsWith('wild:wheel') && e.state !== ES.Dead) {
        e.hp = Math.max(1, Math.ceil(e.hp * 0.5));
        e.stun = Math.max(e.stun, 4);
      }
    }
    this.r.giveXp(150, 'Саботаж топлива «Колеса»');
    this.m.sync();
    this.m.say('Пустошь', 'Моторы рейдеров «Колеса» зачихали и встали от подмешанного топлива! Пока на дворе переполох, забирайте Катализатор из грузовика.');
  }

  private canTakeCatalyst(): string {
    const f = this.f;
    if (f.wheel_ally || f.m07_sabotaged) return '';
    if (f.kingDead) {
      if (f.m07_heir_ok) return '';
      if (f.m07_heir_hostile) return this.countAlive('m07_heir_guard') ? 'Охрана «Штуцера» ещё дерётся — сперва разберитесь с ними' : '';
      return 'У грузовика стоит «Штуцер», наследник Короля. Поговорите с ним или заберите силой';
    }
    return 'Грузовик стережёт Король Покрышек. Вызовите его на гонку у Ржавого, договоритесь, устройте саботаж цистерн или победите Короля';
  }

  private takeCatalyst(p: Player) {
    const f = this.f;
    if (f.m07_done) return;
    const outcome: M07Outcome = f.m07_race_won ? 'race' : f.m07_deal_ok ? 'deal' : f.m07_sabotaged ? 'sabotage' : f.m07_heir_ok ? 'heir_trade' : 'storm';
    f.m07_started = true; f.m07_catalyst = true; f.m07_done = true;
    this.r.legends.setMany({ m07_outcome: outcome, m07_catalyst: true });
    for (const q of this.r.players.values()) {
      this.r.give(q, { catalyst_zhivitsa: 1, luchinskaya_waybill: 1, caps: 600 }, 'Катализатор ЖИВИЦЫ');
    }
    if (outcome === 'storm') {
      this.r.legends.set('m07_buggy_trophy', true);
      this.r.give(p, { steel: 15, elec: 3 }, 'Трофейный багги Короля');
    }
    this.r.giveXp(1200, 'Король Покрышек');
    this.m.sync();
    this.m.say(p.name, 'Катализатор снят! В бардачке лежит накладная с подписью Г. С. Лучинской: «Не трясти. Не пить. Вернуть к полудню».');
    if (outcome === 'race') {
      this.m.say('Жгут', 'Без самогона «Колесо» трезвеет впервые за десять лет… Я уже записал поэму — отправлю Лёне на «Волну».');
    }
    this.m.say('Вера', f.m11_regulator
      ? 'Катализатор у вас, и Регулятор уже с вами! Две части ЖИВИЦЫ собраны — собирайте мои кассеты, чтобы открыть путь к Ядру в Убежище 12.'
      : 'Катализатор у вас! Отлично. Остался Регулятор потока — ищите его след на востоке, в городе «Прогресс».');
  }

  // =========================================================================
  // M08 «Кассеты Веры»
  // =========================================================================
  veraCount(): number {
    const f = this.f;
    let n = 0;
    if (this.m.stage >= S.med || f.m00_tape || [...this.r.players.values()].some(p => (p.inv.tape1 ?? 0) > 0)) n++;
    if (f.tape2) n++;
    if (f.m08_tape3) n++;
    if (f.volna_tape) n++;
    if (f.m08_tape5) n++;
    if (f.m08_tape6) n++;
    return n;
  }

  checkM08() {
    const n = this.veraCount();
    if (Number(this.r.legends.get('m08_count') ?? 0) !== n) this.r.legends.set('m08_count', n);
    if (n >= VERA_TAPES.length && !this.f.m08_code_ready) {
      this.set('m08_code_ready');
      this.r.legends.setMany({ m08_code_ready: true, m08_vault12_code: true });
      this.r.giveXp(500, 'Шесть кассет Веры: код Убежища 12');
      this.m.say('Вера', this.f.z13_letters
        ? 'Все шесть кассет собраны, да ещё и письма Галины из «Прогресса» у вас! Код Убежища 12 сложился — теперь мы знаем всю правду о ЖИВИЦЕ.'
        : 'Все шесть кассет собраны! Их дорожки сложились в код Убежища 12. Вы прошли весь мой путь до «Прогресса».');
    }
  }

  private takeVeraTape(p: Player, id: 'm08_tape3' | 'm08_tape5' | 'm08_tape6') {
    if (this.f[id]) return;
    const def = VERA_TAPES.find(t => t.flag === id)!;
    this.set(id);
    if (id === 'm08_tape6') this.set('m11_shurup_hint');
    for (const q of this.r.players.values()) this.r.give(q, { [def.item]: 1 }, def.place);
    this.r.giveXp(100, def.title);
    this.m.say(`Вера (кассета № ${def.num})`, def.quote);
    this.checkM08();
    void p;
  }

  // =========================================================================
  // Точки E, диалоги и события боя (вызывает Towns.ts)
  // =========================================================================
  use(p: Player, it: Interactable): string | null {
    const f = this.f;
    if (it.id === 'm03_pickup') {
      if (!f.m03_started) {
        this.startM03();
        this.m.say(p.name, 'Красный пожарный «Фермер-56». Нет колеса, сел аккумулятор, бак пустой. Поговорим с Михалычем или сразу соберём детали.');
        return '';
      }
      const miss = [
        !f.m03_wheel && 'колесо (Солнечные Холмы)',
        !f.m03_battery && 'аккумулятор (школа № 1)',
        !f.m03_fuel && 'бензин (стоянка рейдеров)',
      ].filter(Boolean);
      if (miss.length) return `Не хватает деталей: ${miss.join(', ')}`;
      const fast = valueOf(p, 'Ремонт') >= 20 || this.hasMateNear(p);
      p.use = { id: it.id, t: 0, hold: fast ? 1.5 : 3.0, how: fast ? 'Ремонт вместе / Ремонт 20' : 'Установка деталей' };
      return '';
    }
    if (it.id === 'm03_wheel') {
      const fast = this.hasMateNear(p) || valueOf(p, 'СИЛ') >= 6;
      p.use = { id: it.id, t: 0, hold: fast ? 1.5 : 3.5, how: fast ? 'Подняли вдвоём / сила' : 'Домкратом в одиночку' };
      return '';
    }
    if (it.id === 'm03_battery' || it.id === 'm03_fuel' || it.id === 'm07_sabotage') {
      return null; // стандартная обработка skill/fallback/hold в Mission.ts
    }
    if (it.id === 'm06_sign_switch') {
      if (f.m06_raid_active) return 'Налёт уже идёт — отбейте атаку на заправку!';
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Включить вывеску' };
      return '';
    }
    if (it.id === 'm07_truck') {
      const why = this.canTakeCatalyst();
      if (why) return why;
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Снять Катализатор' };
      return '';
    }
    if (it.id === 'm08_tape3') {
      if (!f.mayorDone && !f.mayorPaid && valueOf(p, 'Взлом') < 40) {
        return 'Сейф мэра заперт: нужен Взлом 40 или выполните поручение мэра Ковыля («Течь на барже»)';
      }
      p.use = { id: it.id, t: 0, hold: it.hold, how: f.mayorDone || f.mayorPaid ? 'Ключ мэра' : 'Взлом 40' };
      return '';
    }
    if (it.id === 'm08_tape5' || it.id === 'm08_tape6') {
      p.use = { id: it.id, t: 0, hold: it.hold, how: '' };
      return '';
    }
    return null;
  }

  complete(p: Player, id: string): boolean {
    const f = this.f;
    if (id === 'm03_wheel' && !f.m03_wheel) {
      this.set('m03_wheel'); this.r.give(p, { m03_wheel_part: 1 }, 'остов машины'); this.r.giveXp(50, 'Колесо для пикапа');
      this.m.say(p.name, 'Колесо снято, протектор живой! Отнесём к пожарному пикапу Михалыча.'); return true;
    }
    if (id === 'm03_battery' && !f.m03_battery) {
      this.set('m03_battery'); this.r.give(p, { m03_battery_part: 1 }, 'кабинет физики'); this.r.giveXp(50, 'Аккумулятор для пикапа');
      this.m.say(p.name, 'Аккумулятор «Заряд-56» цел и держит заряд. Пора к пикапу.'); return true;
    }
    if (id === 'm03_fuel' && !f.m03_fuel) {
      this.set('m03_fuel'); this.r.give(p, { m03_fuel_part: 1 }, 'стоянка рейдеров'); this.r.giveXp(50, 'Бензин для пикапа');
      this.m.say(p.name, 'Полная канистра бензина! Отнесём к пикапу.'); return true;
    }
    if (id === 'm03_pickup') { this.repairPickup(p); return true; }
    if (id === 'm06_sign_switch') { this.startM06Raid(); return true; }
    if (id === 'm07_sabotage') { this.applyM07Sabotage(); return true; }
    if (id === 'm07_truck') { this.takeCatalyst(p); return true; }
    if (id === 'm08_tape3' || id === 'm08_tape5' || id === 'm08_tape6') { this.takeVeraTape(p, id); return true; }
    return false;
  }

  startNode(npc: string): string | undefined {
    const f = this.f;
    if (npc === 'mikhalych') {
      if (f.m03_done) return 'done';
      if (f.m03_fixed) return 'drive';
      if (f.m03_started && f.m03_wheel && f.m03_battery && f.m03_fuel) return 'ready';
      if (f.m03_started) return 'wait';
      return 'start';
    }
    if (npc === 'm06_benzobak') {
      if (f.m06_cook) return f.m06_done ? 'cook_done' : 'cook';
      return 'start';
    }
    if (npc === 'm07_heir') {
      return f.m07_heir_ok ? 'allowed' : 'start';
    }
    if (npc === 'wheel_rzhavy') {
      if (f.m07_race_active) return 'race_on';
      if (f.wheel_ally) return 'ally';
    }
    return undefined;
  }

  dialogEnd(end: string, _sp: Player | undefined): boolean {
    switch (end) {
      case 'm03_start': this.startM03(); return true;
      case 'm06_start': this.startM06(); return true;
      case 'm06_benzobak_cook': this.clearM06Squatters(true); return true;
      case 'm06_benzobak_flee': this.clearM06Squatters(false); return true;
      case 'm06_benzobak_fight': this.startM06Fight(); return true;
      case 'm07_race_start': this.startRace(); return true;
      case 'm07_deal':
        this.f.m07_started = true; this.f.m07_deal_ok = true; this.f.wheel_ally = true;
        this.r.legends.set('wheel_ally', true); this.calmWheel(); this.m.sync();
        this.m.say('Ржавый', 'Договор есть договор. Ворота «Колеса» открыты, забирайте свой «аппарат» из грузовика.');
        return true;
      case 'm07_heir_deal':
        this.f.m07_started = true; this.f.m07_heir_ok = true; this.m.sync(); return true;
      case 'm07_heir_fight':
        this.f.m07_started = true; this.f.m07_heir_hostile = true;
        if (!this.countAlive('m07_heir_guard')) {
          for (const [x, z, id] of M07_HEIR_GUARDS) {
            const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = 'm07_heir_guard'; e.alert = 60;
          }
        }
        this.m.sync(); return true;
    }
    return false;
  }

  onEnemyHurt(e: Enemy) {
    if (e.tag === 'm06_squat' && !this.f.m06_cleared) this.startM06Fight();
  }

  onEnemyKilled(e: Enemy) {
    if (e.tag === 'm06_squat' && !this.f.m06_cleared && !this.countAlive('m06_squat')) {
      this.clearM06Squatters(false);
    }
    if (e.tag === 'm06_raid' && this.f.m06_raid_active && !this.countAlive('m06_raid')) {
      this.onBaseRaidWon();
    }
  }
}
