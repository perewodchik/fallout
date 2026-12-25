// Ограбление H2 «Первый Атомный» на сервере: подстанция, бригада, управляющий, три способа войти, атомный замок, золото, подмога, погоня, расчёт.
// Данные и тексты — packages/shared/src/legends/h2.ts. Зовёт Towns.ts. До открытого хранилища провал откатывает к входу; дальше довезённые ящики остаются на поддоне.
import { BANK, CARS, ENEMIES, ES, floorAt, GOLD2, GOLD_AT, H2_AT, INTERACT, LOCK2, MARTA, NEED2, PAY2, PLANS2, PS, levelAt, plan2, ready2, setH2, type Interactable, type Plan2 } from '@db/shared';
import type { Enemy, Player, Target, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';
import { Chase } from './Chase.ts';
import { Haul } from './Haul.ts';

const DT = 1 / 30, MA = 'Марта Копейка', TU = 'Контролёр Тумба', ZA = 'Управляющий Пломбир', CREW = 'Бригадир труб', MEN = 'h2_men', TUR = 'h2_tur', ROB = 'h2_rob', CHASE = 'h2_chase', GANG = 'h2_crew';
const PT = GOLD2.map(id => INTERACT.find(i => i.id === id)!), SPRING = 25, CREW_AT: P2[] = [[1125.4, 351.6], [1118.6, 347.6]];
/** Что сбрасывает провал до открытого хранилища */
const RUN = ['h2_go', 'h2_hot', 'h2_front', 'h2_staff', 'h2_lock', 'h2_spin', 'h2_open', 'h2_inner', 'h2_vault', 'h2_gate', 'h2_cut1', 'h2_cut2', 'h2_away', 'h2_sent', 'h2_known', 'h2_boss_on'];
type P2 = [number, number];
export class H2Quest {
  readonly gold: Haul[]; private road2: Chase;
  private sw = [0, 0]; private lockT = 0; private noticeT = 0; private awayT = 0; private gateT = 0; private goneT = 0;
  private waves = 0; private waveT = 0; private chase = 0; private chaseT = 0; private heatT = 0; private slow = 0; private queue: [string, string, number][] = []; private wait = 0;
  constructor(private m: Mission, private r: WorldRoom) {
    this.gold = GOLD2.map(k => new Haul(r, k, 'Ящик золота')); this.road2 = new Chase(r, CHASE, () => this.loaded());
    if (this.f.h2_go && !this.f.h2_open) this.back(); setH2(this.f);
  }
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private unset(...ks: string[]) { for (const k of ks) delete this.f[k]; this.mirror(); this.m.sync(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(8, 1.4 + text.length / 15)]); }
  private mine(...tags: string[]) { return this.r.enemies.filter(e => tags.includes(e.tag) && e.state !== ES.Dead); }
  private drop(...tags: string[]) { this.r.enemies = this.r.enemies.filter(e => !tags.includes(e.tag)); }
  private get up() { return [...this.r.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4); }
  private near([x, z]: readonly number[], d: number) { return this.up.filter(p => Math.hypot(p.s.x - x, p.s.z - z) < d); }
  private n(k: number) { return Math.max(1, Math.round(k * this.r.scale()[1])); }
  private put(tag: string, id: string, x: number, z: number, passive = false, yaw = Math.PI / 2) { const e = this.r.spawnAt(ENEMIES[id], x, z, { passive }); e.tag = tag; e.yaw = yaw; if (!passive) e.alert = 90; return e; }
  private get plan(): Plan2 | null { return plan2(this.f); }
  /** Ящиков уже на поддоне */
  get got() { return Number(this.w.h2_in ?? 0); }
  /** Груз этого дела в мире */
  private get live() { return this.gold.filter(g => g.at); }
  /** За каким ящиком гонятся: в кузове, дальше всех от банка */
  private loaded(): P2 | null { return this.live.filter(g => g.at!.car).map(g => g.pos()!).sort((a, b) => Math.hypot(b[0] - BANK.x, b[1] - BANK.z) - Math.hypot(a[0] - BANK.x, a[1] - BANK.z))[0] ?? null; }
  private mirror() {
    const f = this.f, w = this.w, two = ready2(f), going = !!f.h2_go || !!f.h2_open, want: Record<string, boolean> = {
      h2_two: two, ...Object.fromEntries(PLANS2.map(k => [`h2_two_${k}`, two && !!f[NEED2[k]]])), h2_crew_on: !!f.h2_met && !f.h2_cutter && !f.h2_crew_off, h2_some: this.got > 0 && !f.h2_done && !this.gold.some(g => g.at?.by.length || g.at?.car),
      h2_zav_on: !!f.h2_met && !['work', 'fired'].includes(String(w.h2_zav)), h2_work_on: !!f.h2_done && w.h2_zav === 'work', h2_boss_on: going && this.plan === 'quiet' && !f.h2_hot && !f.h2_away, h2_spin: !!f.h2_lock && !f.h2_vault,
      h2_sw1d: this.sw[0] > 0, h2_sw2d: this.sw[1] > 0,
      h2_inner: !!f.h2_cut1 && !!f.h2_cut2 && !f.h2_vault,
    };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } setH2(f); return moved;
  }

  update() {
    const f = this.f; this.wait -= DT; if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (!f.h2_met) return; for (let i = 0; i < 2; i++) if (this.sw[i] > 0 && (this.sw[i] -= DT) <= 0 && !f.h2_jam) this.m.say('Подстанция', `Щелчок: ${i ? 'правый' : 'левый'} рубильник поднялся.`);
    this.gold.forEach((g, i) => { g.update(); const at = g.grip(); if (at) { PT[i].x = at[0]; PT[i].z = at[1]; } }); this.gang();
    if (f.h2_go || f.h2_open) this.job(); if (f.h2_open) this.haul();
    if ((this.slow += DT) < 0.5) return; this.slow = 0; if (this.mirror()) this.m.sync();
  }

  // ——— подготовка: бригада на трубе ———
  private gang() {
    const f = this.f, here = this.near(H2_AT.cutter, 70).length; if (f.h2_cutter && !this.mine(GANG).some(e => !e.passive)) { this.drop(GANG); return; }
    if (!here) { this.drop(GANG); return; } if (this.mine(GANG).length || f.h2_crew_off || f.h2_cutter) return;
    CREW_AT.forEach(([x, z], i) => this.put(GANG, i ? 'loader' : 'sentry', x, z, true, -Math.PI / 2));
  }
  private strike() { if (!this.mine(GANG).some(e => e.passive)) return; for (const e of this.mine(GANG)) { e.passive = false; e.alert = 90; } this.m.say(CREW, 'ХИЩЕНИЕ ИНВЕНТАРЯ. СМЕНА ПРИОСТАНОВЛЕНА. ПРИСТУПИТЬ К ИЗЪЯТИЮ.'); }

  // ——— банк ———
  /** Дело сорвалось: банк закрылся, план и вещи остаются, довезённое — тоже */
  private back(why = '') {
    const f = this.f; for (const k of RUN) delete f[k]; this.lockT = this.noticeT = this.awayT = this.gateT = this.goneT = this.waves = this.waveT = this.chase = this.chaseT = this.heatT = 0; this.road2?.clear(); for (const g of this.gold) g.clear(); this.r.legends.set('h2_left', 0);
    if (this.r.enemies) this.drop(MEN, TUR, ROB, CHASE); if (this.m.talks) this.m.dropTalk('h2_boss'); this.mirror(); if (why) { this.say(MA, why); this.m.sync(); }
  }
  private go() {
    const p = this.plan!, jam = !!this.f.h2_jam; this.back(); this.set('h2_go'); this.r.saveAll();
    this.put(TUR, 'turret2', 913.6, 336, true, Math.PI); this.put(TUR, 'turret2', 917.8, 322.4, true);
    if (p === 'trick') { this.say(MA, 'Внизу тихо и пахнет банком. Режьте решётку, сторожа за ней старые, но злые.'); return; }
    this.f.h2_front = true; const men = this.n(p === 'loud' ? 3 : 2); for (let i = 0; i < men; i++) this.put(MEN, i % 2 ? 'synd_rifle' : 'synd_smg', 919 + (i % 2) * 3.4, 326 + i * 3, true, Math.PI / 2);
    if (p === 'loud') { this.r.fx.push({ k: 'boom', x: H2_AT.shield[0], y: 1.4, z: H2_AT.shield[1], by: '', hits: 0 }); this.alarm(jam ? 'Свет моргнул! Турели молчат! К оружию!' : 'Нападение! К оружию!'); this.say(MA, 'Глушилка держит. Служебная дверь слева за кассой, потом замок.'); }
    else { this.noticeT = 0; this.m.say(TU, 'Закрывайте дверь, дует. Инкассация? Подойдите к линии.'); }
    this.mirror(); this.m.sync();
  }
  private alarm(text: string, who = TU) {
    const f = this.f; if (f.h2_hot || !f.h2_go) return; this.m.dropTalk('h2_boss'); delete f.h2_away; f.h2_front = true; if (this.plan === 'trick') f.h2_staff = true; this.waves = 0; this.waveT = 0; this.set('h2_hot'); this.m.say(who, text);
    if (!this.mine(MEN).length) this.squad(3); for (const e of this.mine(MEN)) { e.passive = false; e.alert = 90; }
    if (!f.h2_jam) for (const e of this.mine(TUR)) { e.passive = false; e.alert = 90; }
  }
  /** Подмога подъезжает к парадной двери */
  private squad(k: number) { for (let i = 0, n = this.n(k); i < n; i++) this.put(MEN, i % 3 === 2 ? 'synd_rifle' : 'synd_smg', H2_AT.out[0] + (i % 2) * 1.8, H2_AT.out[1] - 3 + i * 2.2, false, -Math.PI / 2); }
  private job() {
    const f = this.f, p = this.plan, here = this.near([BANK.x, BANK.z], 90).length; if (!p) { this.back(); return; }
    if (!f.h2_open && !here) { if ((this.goneT += DT) > 25) this.back('Вы ушли, банк закрылся на все засовы. Знаете дорогу — возвращайтесь.'); return; } if (here) this.goneT = 0;
    if (f.h2_lock && !f.h2_vault) {
      this.lockT -= DT; const left = Math.max(0, Math.ceil(this.lockT / 3) * 3); if (left !== Number(this.w.h2_left ?? 0)) this.r.legends.set('h2_left', left);
      if (this.lockT <= 0) { this.r.fx.push({ k: 'boom', x: BANK.vault + 0.8, y: 1.6, z: 332.2, by: '', hits: 0 }); this.set('h2_vault'); this.open(); }
    }
    if (p === 'quiet' && !f.h2_hot) this.calm();
    if (this.gateT > 0 && (this.gateT -= DT) <= 0) this.alarm('Ворота инкассации открыты! Кто открыл ворота?!');
    if (!f.h2_hot || !here) return;
    // подмога: первая сразу после тревоги уже в зале; дальше — когда зал почти пуст или прошло время
    this.waveT += DT; const max = p === 'loud' ? 4 : 3, left = this.mine(MEN).length;
    if (this.waves < max && (left <= 1 && this.waveT > 14 || this.waveT > 38)) { this.waves++; this.waveT = 0; this.squad(this.waves === max ? 3 : 2); this.m.say(this.waves === max ? 'Рация Синдиката' : TU, ['Подмога на крыльце! Держать коридор!', 'Вторая машина! Не давайте им таскать!', 'Кто там считает? Осталась последняя смена!', 'Всем, кто слышит: банк. Больше послать некого.'][this.waves === max ? 3 : this.waves - 1]); }
  }
  /** Тихий способ: пока Тумба занята, никто не смотрит на служебную дверь; после открытия хранилища терпения хватает на полторы минуты */
  private calm() {
    const f = this.f, talk = [...this.m.talks.values()].some(t => t.npc === 'h2_boss');
    if (f.h2_away && (this.awayT -= DT) <= 0) { this.unset('h2_away'); this.m.say(TU, 'Нет там ревизора. И чая он не хотел. Так, а вы где уже ходите?'); }
    const busy = talk || f.h2_away; if (busy) return; this.noticeT += DT * (f.h2_vault ? 1.4 : 1);
    if ([...this.r.players.values()].some(q => q.use?.id === 'h2_staffdoor' && (q.use.t ?? 0) > 0.4)) { this.alarm('Эй! За линию нельзя! Это не инкассация!'); return; }
    if (this.noticeT > 125) this.alarm('Инкассация за две минуты управляется, а вы всё носите. К оружию!');
  }
  private open() {
    const f = this.f; if (f.h2_open) return; GOLD_AT.slice(0, 3 - this.got).forEach(([x, z], i) => this.gold[i].place(x, z)); this.r.giveXp(400, 'Хранилище открыто'); this.set('h2_open'); this.r.legends.set('h2_left', 0);
    this.say(MA, this.got ? 'Открыто. Забирайте, что в прошлый раз не унесли.' : 'Три ящика! По одному, к северным воротам. И не роняйте на ногу, она дешевле.');
  }

  // ——— вывоз ———
  private haul() {
    const f = this.f, live = this.live, home = MARTA.drop, at = this.loaded(), off = at ? Math.hypot(at[0] - BANK.x, at[1] - BANK.z) : 0;
    for (const g of live) {
      const q = g.pos()!, h = g.at!, d = Math.hypot(q[0] - home[0], q[1] - home[1]); if (d > 8 || h.by.length && d > 3.5) continue; const c = h.car ? this.r.garage.cars.find(c => c.id === h.car) : null; if (c && Math.hypot(c.s.vx, c.s.vz) > 2) continue;
      g.clear(); const n = this.got + 1; this.r.legends.set('h2_in', n); this.r.giveXp(200, 'Ящик золота доставлен'); this.mirror(); this.m.sync(); this.r.saveAll(); this.say(MA, ['', 'Раз. Красиво лежит.', 'Два. Поддон скрипит, а я радуюсь.', 'Три! Всё сошлось. Идите сюда, считаться.'][n] ?? ''); if (!this.live.some(g => g.at?.car)) this.drop(CHASE);
    }
    if (at && off > 25) {
      this.road2.trail(at, [[936, 312], [940, 300]]); this.chaseT += DT; const far = Math.hypot(at[0] - home[0], at[1] - home[1]), max = f.h2_hot ? 2 : 1;
      if (this.chase < max && off > 60 && far > 110 && (this.chase === 0 ? f.h2_hot || this.chaseT > 20 : !this.mine(CHASE).length && this.chaseT > 9 || this.chaseT > 40)) { this.chase++; this.chaseT = 0; this.road2.send(this.n(this.r.players.size > 1 ? 2 : 1)); this.say(MA, this.chase === 1 ? 'За золотом поехали багги. Не останавливайтесь, стреляйте на ходу.' : 'Ещё хвост! У меня они не сунутся, дотяните.'); }
    }
    // банк бросили: что лежит внутри и рядом, Синдикат забирает
    const left = this.live.filter(g => !g.at!.car && !g.at!.by.length && Math.hypot(g.at!.x - BANK.x, g.at!.z - BANK.z) < 45), any = this.near([BANK.x, BANK.z], 130).length;
    if (left.length && !any && this.r.players.size) { if ((this.heatT += DT) > 240) { this.heatT = 0; for (const g of left) g.clear(); this.say(MA, 'Синдикат вернулся в банк и увёз остаток. Что успели, то ваше.'); } } else if (any) this.heatT = 0;
    if (!this.live.length) { if (this.got) { if (!f.h2_home) { this.drop(MEN, TUR, ROB, CHASE); this.set('h2_home'); } } else this.back('Золото увезли обратно. Банк снова заперт, но дорогу вы знаете.'); }
  }
  private settle(p?: Player) {
    const f = this.f, n = this.got; if (f.h2_done || !n || this.gold.some(g => g.at?.by.length || g.at?.car)) return; const clean = !f.h2_hot && this.w.h2_end !== 'war'; for (const g of this.gold) g.clear(); this.drop(MEN, TUR, ROB, CHASE);
    this.r.reward({ caps: PAY2.base + PAY2.crate * n }, '«Первый Атомный»', p); this.r.giveXp(1500, '«Первый Атомный»'); const add = clean ? 1 : 3; this.r.legends.setMany({ h2_end: clean ? 'clean' : 'war', synd_heat: Number(this.w.synd_heat ?? 0) + add }); for (const k of ['h2_open', 'h2_go', 'h2_hot', 'h2_home']) delete f[k]; this.set('h2_done');
    if (this.w.h2_zav === 'work') this.say(ZA, 'Алло? Марта? Я на работе. Да, пусто. Но окошко открыл вовремя!'); this.say(MA, 'Дозор на Выставочном шоссе теперь спросит и за банк. Недорого, если сравнить.');
  }

  // ——— враги ———
  step(e: Enemy, targets: Target[]): boolean {
    if (e.passive) { e.state = ES.Idle; return true; }
    return e.def.id === 'synd_buggy' ? this.road2.step(e, targets) : false;
  }
  /** Багги погони — помеха для машин отряда */
  bodies() { return this.mine(CHASE).map((e, i) => ({ id: -30 - i, x: e.x, y: floorAt(e.x, e.z), z: e.z, yaw: e.yaw + Math.PI, def: CARS.sand, v: 0 })); }
  onHurt(e: Enemy) {
    if (e.tag === GANG) this.strike(); if ([MEN, TUR].includes(e.tag) && e.passive && !(e.tag === TUR && this.f.h2_jam)) this.alarm('Стреляют! К оружию!');
  }
  onKilled(e: Enemy) { this.road2.forget(e.id); }

  // ——— точки и разговоры ———
  use(p: Player, it: Interactable): string | null {
    const f = this.f, id = it.id, g = GOLD2.indexOf(id);
    if (id === 'h2_torch' && this.mine(GANG).some(e => e.passive)) { this.strike(); return 'Бригада против'; } if (id === 'h2_torch' && this.mine(GANG).length) return 'Сначала разберитесь с бригадой';
    if ((id === 'h2_sw1' || id === 'h2_sw2') && this.sw[id === 'h2_sw1' ? 0 : 1] > 0) return `Рубильник внизу, пружина тянет: ${Math.ceil(this.sw[id === 'h2_sw1' ? 0 : 1])} с`;
    if (id === 'h2_coil' && !(this.sw[0] > 0 && this.sw[1] > 0)) { this.r.hurt(p, 35, -1); return 'Бьёт током! Опустите оба рубильника'; }
    if (id.startsWith('h2_grate') && !f.h2_cutter) return 'Нужен плазменный резак'; if (id === 'h2_down' && f.h2_hot && !f.h2_open) return 'Внизу уже ждут';
    if (id === 'h2_lockon' && this.plan === 'trick' && !f.h2_vault && !f.h2_hot) return 'Замок слушается только из хранилища';
    if (g >= 0) { if (f.h2_cut1 && !f.h2_vault) return 'Через решётку не пролезет. Откройте дверь хранилища изнутри'; const h = this.gold[g].at; if (!h) return 'Пусто'; if (h.by.length > 1) return 'Вдвоём уже несут'; const c = this.r.garage.cars.find(c => c.id === h.car); if (c && Math.hypot(c.s.vx, c.s.vz) > 1.5) return 'Сначала пусть машина остановится'; }
    return null;
  }
  complete(p: Player, id: string) {
    const f = this.f, g = GOLD2.indexOf(id); if (g >= 0) { this.gold[g].take(p); return; }
    switch (id) {
      case 'h2_sw1': case 'h2_sw2': { const i = id === 'h2_sw1' ? 0 : 1; this.sw[i] = SPRING; this.mirror(); this.m.sync(); this.m.say('Подстанция', this.sw[1 - i] > 0 ? 'Оба рубильника внизу. Катушка молчит.' : 'Рубильник внизу. Пружина натянута, второй ещё гудит.'); return; }
      case 'h2_coil': this.r.giveXp(150, 'Разрядник для глушилки'); this.set('h2_jam'); this.say(MA, 'Разрядник? Прекрасно. Прижмёте к щиту банка — турели уснут.'); return;
      case 'h2_crew': this.drop(GANG); this.r.giveXp(100, 'Бригада на обеде'); this.set('h2_crew_off'); this.m.say(CREW, 'ОБЕД. ПРОДОЛЖИТЕЛЬНОСТЬ: ДВЕСТИ ЛЕТ НАКОПЛЕННОГО. ИНСТРУМЕНТ НЕ ОХРАНЯЕТСЯ.'); return;
      case 'h2_torch': this.r.giveXp(150, 'Плазменный резак'); this.set('h2_cutter'); return;
      case 'h2_shield': case 'h2_enter': if (!f.h2_go && this.plan) this.go(); return;
      case 'h2_down': if (!f.h2_go && !f.h2_open && this.plan) this.go(); this.m.teleport(p, H2_AT.inside); return;
      case 'h2_up': this.m.teleport(p, [H2_AT.manhole[0], H2_AT.manhole[1] + 0.9]); return;
      case 'h2_staffdoor': this.set('h2_staff'); return;
      case 'h2_lockon': this.lockT = f.h2_card ? LOCK2.card : LOCK2.free; this.set('h2_lock'); this.r.legends.set('h2_left', this.lockT); this.say(MA, f.h2_card ? 'Карта принята. Крутится. Меньше минуты.' : 'Без карты полторы минуты. Маховиком быстрее, если руки свободны.'); return;
      case 'h2_crank': this.lockT -= LOCK2.crank; return;
      case 'h2_grate1': case 'h2_grate2': this.set(id === 'h2_grate1' ? 'h2_cut1' : 'h2_cut2'); if (f.h2_cut1 && f.h2_cut2) this.wake(); return;
      case 'h2_wheel': this.set('h2_vault'); return;
      case 'h2_lever': this.set('h2_gate'); if (!f.h2_hot) { this.gateT = 14; this.say(MA, 'Ворота гудят на весь квартал. Секунд пятнадцать у вас есть.'); } return;
      case 'h2_art': this.r.giveXp(100, '«Мона Атомика»'); this.set('h2_art'); this.say(MA, 'Картину-то зачем? …Повешу у себя. Улыбается, как мой бывший начальник.'); return;
    }
  }
  /** Решётка упала: в хранилище просыпаются сторожа. С глушилкой они остаются железом */
  private wake() {
    if (!this.f.h2_jam) { for (let i = 0, n = this.n(2); i < n; i++) this.put(ROB, 'sentry', 907.4 - (i % 2) * 1.6, 335.6 - i * 1.2, false, Math.PI); this.m.say('Сторож хранилища', 'ВКЛАДЧИК НЕ ОПОЗНАН. ПРЕДЪЯВИТЕ НОМЕРОК.'); } else this.say(MA, 'Сторожа не проснулись? Это ваш разрядник. Я же говорила, полезная вещь.');
    this.open();
  }
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f, plan = /^h2_plan_(loud|quiet|trick)$/.exec(end)?.[1] as Plan2 | undefined;
    if (plan) { if (f.h2_go || f.h2_open || !ready2(f) || !f[NEED2[plan]]) return; for (const k of PLANS2) delete f[`h2_plan_${k}`]; this.set(end); return; }
    const card = /^h2_card_(work|sold|fired)$/.exec(end)?.[1]; if (card) { if (f.h2_card) return; this.r.legends.set('h2_zav', card); this.r.giveXp(150, 'Карта управляющего'); this.set('h2_card'); return; }
    switch (end) {
      case 'h2_met': if (f.h1_done && !f.h2_met) this.set('h2_met'); return;
      case 'h2_away': if (f.h2_go && !f.h2_hot) { this.awayT = 45; f.h2_sent = true; this.set('h2_away'); } return;
      case 'h2_enough': return;   // разговор окончен: Тумба снова смотрит на зал
      case 'h2_alarm': this.alarm('Это не инкассация! К оружию!'); return;
      case 'h2_sum': this.settle(p); return;
    }
  }
  foesLost() {
    const f = this.f; if (!f.h2_go && !f.h2_open) return; if (f.h2_hot) this.w.h2_end = 'war';
    if (!f.h2_open) { this.back(); this.m.sync(); return; }
    if (!this.r.players.size) { this.chase = this.chaseT = this.waves = this.waveT = 0; return; }   // все вышли: ящики ждут там, где лежат
    this.back(this.got ? 'Что не довезли, Синдикат забрал в банк. На поддоне ваше. Можно вернуться или посчитаться.' : 'Золото увезли обратно. Банк снова заперт, но дорогу вы знаете.'); this.m.sync();
  }
}
