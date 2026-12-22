// «Всё на зеро» (M11): вызов Директора, витрина, цена Скарлетт, машинный зал, рычаг на двоих, три исхода, выход. Провалить нельзя.
// Данные и тексты — packages/shared/src/legends/m11.ts. Зовут Towns.ts (точки и разговоры) и Plateau.ts (турникет, касса)
import { ENEMIES, ES, HALLS, M11_AT, M11_CALL, M11_HOLD, M11_MEET, M11_PARTS, M11_PRICE, PLATEAU_X0, PLATEAU, PS, hallAt, inHalls, inPlateau, pw, type Interactable } from '@db/shared';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, CHIP = 'zavtra_chip';
type Won = 'won' | 'talked' | 'paid' | 'robbed';
export type Sun = 'swapped' | 'dark' | 'rest';
/** Где по дороге к Арке стоят сбойные постовые (в метрах города) */
const BOTS: [number, number][] = [[-3, 70], [3.5, 75], [-9.5, 84], [9.5, 91], [0, 99]];   // аллея от Проспекта к Арке, в обход «Дружбы»

export class M11 {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0; private holder = ''; private open = 0; private botsOut = false;
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(12, 1.6 + text.length / 13)]); }
  private ready() { return [...this.r.players.values()].filter(p => p.state === PS.Ok && !p.ride); }
  /** Идёт ли дело: представителей конструктора пускают без билета и ночью */
  get on() { return !!this.f.m11_call && !this.f.m11_bye; }
  /** Открыта ли стойка: рычаг заклинен или его держат */
  get rackOpen() { return !!this.f.m11_wedge || this.open > 0; }

  update() {
    this.wait -= DT;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (this.open > 0) {
      const p = this.r.players.get(this.holder), near = p && p.state === PS.Ok && Math.hypot(p.s.x - M11_AT.lever[0], p.s.z - M11_AT.lever[1]) < M11_HOLD;
      if (!near || this.f.m11_regulator) { this.open = 0; this.holder = ''; if (!this.f.m11_regulator) this.m.say('Машинный зал', 'Рычаг отпустили, стекло опустилось.'); this.share(); }
    }
    if ((this.slow += DT) < 0.5) return; this.slow = 0; const f = this.f, ps = this.ready(); if (!ps.length) return;
    if (f.volna_reply && !f.m11_call) { for (const [who, text] of M11_CALL) this.say(who, text); this.wait = 5; this.set('m11_call'); return; }
    if (!f.m11_call) return;
    if (!ps.some(p => hallAt(p.s.x)?.id === 'cosmos')) this.r.enemies = this.r.enemies.filter(e => e.tag !== 'm11_guard');
    if (f.m11_regulator && !f.m11_bye && this.w.m11_sun === 'dark' && !this.botsOut) this.bots();
    const inCity = ps.filter(p => inHalls(p.s.x) || inPlateau(p.s.x) && p.s.z < PLATEAU.wall.z1 - 4 && Math.abs(p.s.x - PLATEAU_X0) < PLATEAU.wall.x1);
    if (inCity.length && !f.m11_met && !f.m11_regulator) { this.say('Директор', M11_MEET); this.set('m11_met'); }
    if (!f.m11_sun2 && ['dead', 'sun'].includes(String(this.w.izdelie_bomb))) this.set('m11_sun2');   // в «Изделии» осталось кольцо «Солнца-2»
    if (!f.m11_beat && (this.w.card_champion || this.w.scarlett_beaten || this.w.scarlett_zero_ritual)) this.set('m11_beat');
    if (f.m11_regulator && !f.m11_bye && !inCity.length) this.leave();
  }

  // ——— точки ———
  use(p: Player, it: Interactable): string | null {
    if (it.id === 'm11_rack') return this.rackOpen ? null : 'Стойка закрыта стеклом. Его держит рычаг слева, у стены';
    if (it.id === 'm11_lever') { if (this.rackOpen) return this.f.m11_wedge ? 'Рычаг и так держит кресло' : 'Рычаг уже держат'; p.use = { id: it.id, t: 0, hold: it.hold, how: '' }; return ''; }
    return null;   // витрина, кресло и сейф — обычные действия
  }
  complete(p: Player, id: string) {
    const f = this.f;
    if (id === 'm11_case' && !f.m11_case) {
      this.queue = []; this.set('m11_case'); this.r.giveXp(100, 'Экспонат № 1'); this.m.say(p.name, 'Пусто. На бархате только вмятина. «Экспонат № 1. Регулятор потока установки ЖИВИЦА. Конструктор Г. С. Лучинская. Настоящий».');
      this.wait = 6; this.say('Вета Звонарёва', 'Спросите хозяйку. Она знает, что откуда пропало. Она тут полы мыла.');
    }
    if (id === 'm11_lever' && !this.rackOpen) { this.holder = p.id; this.open = 1; this.m.say('Машинный зал', `${p.name} держит рычаг, стекло поднято. Отойдёте, и оно опустится.`); this.share(); }
    if (id === 'm11_chair' && !f.m11_wedge) { this.set('m11_wedge'); this.share(); this.m.say('Директор', 'Это личное кресло генерального директора! Я в нём не сижу, но мне всё равно обидно.'); }
    if (id === 'm11_safe' && !f.m11_key) this.rob(p);
  }
  /** Клиент рисует стекло и рычаг по этому флагу */
  private share() { const v = this.rackOpen; if (!!this.w.m11_open !== v) this.r.legends.set('m11_open', v); }

  // ——— цена Скарлетт ———
  private key(how: Won) {
    if (this.f.m11_key) return; this.queue = []; this.r.legends.set('m11_scarlett', how); if (how === 'won') this.f.m11_scarlett_won = true; this.set('m11_key'); this.r.giveXp(300, 'Ключ от машинного зала');
    this.wait = Math.max(this.wait, 1.5); if (how !== 'robbed') this.say('Скарлетт «Сияние»', 'Вот страница из отчёта и ключ от лифта. Сорок пятый этаж. Мне даже интересно, что он скажет в темноте.');
    else this.say('Страница из отчёта', '«Регулятор „Солнца-1“ треснул. Запасного нет. Снят экспонат № 1 из павильона „Космос“. Держится». Рядом лежит ключ от лифта: 45-й этаж.');
  }
  private pay(p: Player) {
    const had = Number(this.w.m11_paid ?? 0), n = Math.min(p.inv[CHIP] ?? 0, M11_PRICE - had);
    if (n <= 0) { this.m.say('Скарлетт «Сияние»', 'Карманы пустые, а взгляд честный. Касса у входа слева, там меняют крышки.'); return; }
    this.r.take(p, CHIP, n); this.r.legends.set('m11_paid', had + n);
    if (had + n >= M11_PRICE) this.key('paid'); else { this.m.say('Скарлетт «Сияние»', `${n} в копилку. Осталось ${M11_PRICE - had - n}. Я не тороплю.`); this.m.sync(); this.r.saveAll(); }
  }
  private rob(p: Player) {
    this.key('robbed'); for (const q of this.r.players.values()) this.r.legends.zavtra.ban(q.id, 'cosmos', 3);
    this.m.say('Скарлетт «Сияние»', 'Мой сейф! Мальчики, покажите гостям выход. И три дня чтобы я их за столами не видела!');
    const n = Math.max(2, Math.round(3 * this.r.scale()[1])); for (let i = 0; i < n; i++) { const e = this.r.spawnAt({ ...ENEMIES.guard, name: 'Охрана «Сияния»' }, HALLS.cosmos.cx - 3 + i * 1.6, 12.4); e.tag = 'm11_guard'; e.alert = 60; e.target = p.id; }
  }

  // ——— переходник ———
  private craft(p: Player) {
    if (this.f.m11_adapter) return; const all = [...this.r.players.values()];
    const lack = M11_PARTS.filter(([id, n]) => all.reduce((s, q) => s + (q.inv[id] ?? 0), 0) < n);
    if (lack.length) { this.m.say('Мастер Самсон Ладыга', `Не хватает: ${lack.map(([id, n, name]) => `${name} ${all.reduce((s, q) => s + (q.inv[id] ?? 0), 0)} из ${n}`).join(', ')}. Принесёте, сделаю при вас.`); return; }
    for (const [id, n] of M11_PARTS) { let left = n; for (const q of [p, ...all.filter(q => q !== p)]) { const k = Math.min(left, q.inv[id] ?? 0); if (k) { this.r.take(q, id, k); left -= k; } } }
    this.adapter();
  }
  private adapter() { if (this.f.m11_adapter) return; this.set('m11_adapter'); this.r.giveXp(150, 'Переходник для «Солнца-1»'); this.m.say('Мастер Самсон Ладыга', 'Держите. Страшный, зато честный. Реактор на нём проживёт, только на праздники не включайте всё сразу.'); }

  // ——— разговоры ———
  dialogEnd(end: string, p: Player | undefined) {
    if (!p) return;
    if (end === 'm11_won' && this.f.m11_beat) this.key('won');
    if (end === 'm11_talked') this.key('talked');
    if (end === 'm11_pay') this.pay(p);
    if (end === 'm11_craft') this.craft(p);
    if (end === 'm11_sun2') this.adapter();
    if (end === 'm11_rest' && !this.f.m11_rest_ok) { this.set('m11_rest_ok'); this.r.giveXp(150, 'Санитарный день'); }
    const take = /^m11_take_(swapped|dark|rest)$/.exec(end); if (take) this.take(p, take[1] as Sun);
  }
  private take(p: Player, how: Sun) {
    const f = this.f; if (f.m11_regulator || !f.m11_key) return;
    if (!this.rackOpen) { this.m.say('Машинный зал', 'Стекло опустилось раньше. Поднимите рычаг ещё раз.'); return; }
    if (how === 'swapped' && !f.m11_adapter || how === 'rest' && !f.m11_rest_ok) return;
    this.r.give(p, { flow_regulator: 1 }, 'стойка «Солнца-1»'); this.r.legends.setMany({ m11_sun: how, m11_regulator: true, m11_rest_day: how === 'rest' ? this.r.worldDay : 0 }); this.set('m11_regulator'); this.open = 0; this.r.legends.set('m11_open', true);
    this.r.giveXp(1800, 'Регулятор потока'); this.queue = []; this.wait = 2;
    if (how === 'swapped') this.say('Директор', 'Свет горит… Все показатели в норме. Вы вошли в историю Выставки. Я велю повесить табличку.');
    if (how === 'rest') this.say('Директор', 'Внимание! Объявляется санитарный день. Реклама погашена. Сегодня ночью Выставка впускает и тех, у кого нет билета. Так сказала бы Галина Сергеевна.');
    if (how === 'dark') { this.say('Директор', 'Товарищи… темно. Прошу сохранять спокойствие. Всё будет хоро… Прошу сохранять спокойствие.'); this.say('Скарлетт «Сияние»', 'Красиво погасло. Идите быстрее, постовые в темноте хватают всех подряд.'); }
  }
  private bots() {
    this.botsOut = true; const n = Math.min(BOTS.length, 2 + this.r.players.size);
    for (const [x, z] of BOTS.slice(0, n)) { const [a, b] = pw(x, z), e = this.r.spawnAt({ ...ENEMIES.traffic_bot, name: 'Сбойный постовой', aggro: 16 }, a, b); e.tag = 'm11_bot'; }
  }
  private leave() {
    const sun = this.w.m11_sun; this.r.enemies = this.r.enemies.filter(e => e.tag !== 'm11_bot' || e.state === ES.Dead); this.set('m11_bye'); this.r.giveXp(200, 'Экспонат выдан'); this.queue = []; this.wait = 1.5;
    this.say('Директор', sun === 'dark' ? 'Экспонат выдан. Прошу вернуть. И, если не трудно, вместе со светом.' : 'Экспонат номер один выдан. Прошу вернуть в рабочем состоянии. Приходите завтра!');
    this.say('Вера', this.f.m07_done
      ? 'Это он. Я слышу, как он гудит. Регулятор у вас, и Катализатор с «Колеса» уже с вами! Осталось собрать мои кассеты и пробиться к Ядру в Убежище 12.'
      : 'Это он. Я слышу, как он гудит. Осталась третья часть, Катализатор. Он на базе «Колесо» у Шиномонтажников — ищите старый грузовик с «самогонным аппаратом».');
    this.say('Робот «Гид-7»', 'Группа не желает экскурсию? Двадцать три остановки. Я подожду у Арки. Я умею ждать.');
  }
  /** Погиб в городе — встаёт у Арки; сделанные шаги остаются */
  spawn(slot: number, at: { x: number; z: number }): [number, number] | null {
    if (!this.on || !(inPlateau(at.x) || inHalls(at.x))) return null;
    const inside = inHalls(at.x) || at.z < PLATEAU.wall.z1 && Math.abs(at.x - PLATEAU_X0) < PLATEAU.wall.x1; return pw(-2 + (slot % 4) * 1.3, inside ? PLATEAU.wall.z1 - 14 : PLATEAU.wall.z1 + 11);
  }
  onKilled(_e: Enemy) { /* охрана и постовые без последствий */ }
}
