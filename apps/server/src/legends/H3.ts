// Ограбление H3 «Арсенал-9» на сервере: жетон, ревун, лебёдка; лифт и трос возят тех, кто встал в круг; лазерные сетки; кладовщица и смена;
// ящики через шахту наверх, тревога, рыцари, броневик в погоне, расчёт. Данные и тексты — packages/shared/src/legends/h3.ts. Зовёт Towns.ts.
import { CARS, CASE3, CASE_AT, CASE_NAME, ENEMIES, ES, GRID9, GRIDS9, HATCH9, HAUL, HEAD9, INTERACT, MARTA, NEED3, PAY3, PLANS3, PS, SHIFT9, SILO, ZONE9, floorAt, gridOn, in17, levelAt, plan3, ready3, setH3, wantedFlag, type Interactable, type Plan3 } from '@db/shared';
import type { Enemy, Player, Target, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';
import { Chase } from './Chase.ts';
import { Haul } from './Haul.ts';

type P2 = [number, number];
const DT = 1 / 30, MA = 'Марта Копейка', CL = 'Сестра Накладная', RADIO = 'Рация Ордена', MEN = 'h3_men', ROB = 'h3_rob', CHASE = 'h3_chase', SUIT = 'h3_proto';
const PT = CASE3.map(id => INTERACT.find(i => i.id === id)!);
/** Что сбрасывает провал */
const RUN = ['h3_go', 'h3_hot', 'h3_store', 'h3_dark', 'h3_lid', 'h3_permit', 'h3_order', 'h3_sent', 'h3_away', 'h3_clerk_on'];
export class H3Quest {
  readonly cases: Haul[]; private road3: Chase;
  private darkT = 0; private shiftT = 0; private awayT = 0; private hoistT = 0; private goneT = 0; private waves = 0; private waveT = 0; private chase = 0; private chaseT = 0; private slow = 0; private free = 0;
  private zone = new Map<string, number>(); private burn = new Map<string, number>(); private last = new Map<string, number>(); private taken = new Set<string>(); private queue: [string, string, number][] = []; private wait = 0;
  constructor(private m: Mission, private r: WorldRoom) {
    this.cases = CASE3.map((k, i) => new Haul(r, k, CASE_NAME[i], x => levelAt(x) === 4 || in17(x))); this.road3 = new Chase(r, CHASE, () => this.loaded(), 'order_apc');
    if (this.f.h3_go) this.back(); setH3(this.f);
  }
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private unset(...ks: string[]) { for (const k of ks) delete this.f[k]; this.mirror(); this.m.sync(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(8, 1.4 + text.length / 15)]); }
  private mine(...tags: string[]) { return this.r.enemies.filter(e => tags.includes(e.tag) && e.state !== ES.Dead); }
  private drop(...tags: string[]) { this.r.enemies = this.r.enemies.filter(e => !tags.includes(e.tag)); }
  private n(k: number) { return Math.max(1, Math.round(k * this.r.scale()[1])); }
  private put(tag: string, id: string, x: number, z: number, passive = false, yaw = 0) { const e = this.r.spawnAt(ENEMIES[id], x, z, { passive }); e.tag = tag; e.yaw = yaw; if (!passive) e.alert = 90; return e; }
  private get plan(): Plan3 | null { return plan3(this.f); }
  private get below() { return [...this.r.players.values()].filter(p => in17(p.s.x) && p.state !== PS.Dead); }
  private near([x, z]: readonly number[], d: number) { return [...this.r.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - x, p.s.z - z) < d); }
  get got() { return Number(this.w.h3_in ?? 0); }
  private get live() { return this.cases.filter(g => g.at); }
  private loaded(): P2 | null { return this.live.filter(g => g.at!.car).map(g => g.pos()!).sort((a, b) => Math.hypot(b[0] - 531, b[1] - 636) - Math.hypot(a[0] - 531, a[1] - 636))[0] ?? null; }
  /** Рыцари форта стреляют: тревога уже была, и кто-то из отряда наверху. Стрелки на стенах при ревуне смотрят на север */
  hostile() { return !!this.f.h3_go && !!this.f.h3_hot; }
  /** Дело идёт: в форт пускают и без пропуска Рубежа — он занят или видит жетон */
  pass() { return !!this.f.h3_go || !!this.f.h3_plan_quiet && !this.f.h3_done; }
  bait() { return !!this.f.h3_go && this.plan === 'loud'; }
  private mirror() {
    const f = this.f, w = this.w, two = ready3(f), want: Record<string, boolean> = {
      h3_unlocked: !!f.h2_done && !!f.m12_done, h3_two: two, ...Object.fromEntries(PLANS3.map(k => [`h3_two_${k}`, two && !!f[NEED3[k]]])),
      h3_some: this.got > 0 && !f.h3_done && !this.cases.some(g => g.at?.by.length || g.at?.car), h3_knight_on: !!f.h3_met && w.h3_knight !== 'sober',
      h3_clerk_on: !!f.h3_go && this.plan === 'quiet' && !f.h3_hot && !f.h3_away,
    };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } setH3(f); return moved;
  }

  update() {
    const f = this.f; this.wait -= DT; if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if ((this.slow += DT) >= 0.5) { this.slow = 0; if (this.mirror()) this.m.sync(); if (!f.h3_go) for (const p of this.below) if (!p.ride) this.m.teleport(p, HEAD9.out); }   // дело закрыто, а кто-то внизу: наверх
    if (!f.h3_go) return;
    this.cases.forEach((g, i) => { g.update(); const at = g.grip(); if (at) { PT[i].x = at[0]; PT[i].z = at[1]; } });
    this.lifts(); this.grids(); this.job(); this.haul();
  }

  // ——— лифт и трос: встал в круг, постоял — поехал, с ящиком в руках тоже ———
  private lifts() {
    const trick = this.plan === 'trick', up: P2 = trick ? SILO.hoist : SILO.cab, top: P2 = trick ? HATCH9.drop : HEAD9.out;
    for (const p of this.r.players.values()) {
      const inside = p.state === PS.Ok && !p.ride && !p.carriedBy ? in17(p.s.x) ? Math.hypot(p.s.x - up[0], p.s.z - up[1]) < ZONE9.r ? 'up' : '' : !trick && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - HEAD9.cab[0], p.s.z - HEAD9.cab[1]) < ZONE9.r ? 'down' : '' : '';
      if (!inside) { this.zone.delete(p.id); continue; } const t = (this.zone.get(p.id) ?? 0) + DT; this.zone.set(p.id, t); if (t < ZONE9.wait) continue; this.zone.delete(p.id);
      const load = this.cases.find(g => g.at?.by.includes(p.id)), mate = load?.at!.by.map(id => this.r.players.get(id)!).filter(Boolean) ?? [p], to = inside === 'up' ? top : SILO.down;
      mate.forEach((q, i) => { this.zone.delete(q.id); this.last.delete(q.id); this.m.teleport(q, [to[0] + (i ? 1.2 : 0), to[1]]); }); this.r.fx.push({ k: 'deny', id: 'h3_lift', text: inside === 'up' ? trick ? 'Лебёдка подняла вас наружу' : 'Лифт поднялся на плац' : 'Лифт спустился в шахту' });
      if (inside === 'up' && load && trick && !this.f.h3_hot && !this.hoistT) { this.hoistT = 22; this.say(MA, 'Лебёдка воет на всю стену. Секунд двадцать у вас есть.'); }
    }
  }
  /** Сетка горит: прошёл сквозь — ожог и тревога */
  private grids() {
    const f = this.f; if (this.darkT > 0 && (this.darkT -= DT) <= 0) { this.unset('h3_dark'); this.m.say(RADIO, 'Питание сеток восстановлено.'); }
    const t = this.r.now() / 1000; for (const p of this.below) {
      const x0 = this.last.get(p.id) ?? p.s.x, x = p.s.x; this.last.set(p.id, x); if (Math.abs(x - x0) > 3) continue; const cool = (this.burn.get(p.id) ?? 0) - DT; this.burn.set(p.id, cool); if (cool > 0 || f.h3_dark || this.plan === 'trick') continue;
      const i = GRIDS9.findIndex((g, i) => gridOn(i, t) && (Math.min(x0, x) - 0.25 < g && Math.max(x0, x) + 0.25 > g)); if (i < 0) continue;
      this.burn.set(p.id, 1.2); this.r.hurt(p, GRID9.hurt, -1); this.r.fx.push({ k: 'deny', id: 'h3_grid', text: 'Сетка обожгла! Ждите, пока погаснет' }); if (!f.h3_hot) this.alarm('Сработала сетка в коридоре! Шахта, ответьте!');
    }
  }

  // ——— дело ———
  private back(why = '') {
    const f = this.f; for (const k of RUN) delete f[k]; this.darkT = this.shiftT = this.awayT = this.hoistT = this.goneT = this.waves = this.waveT = this.chase = this.chaseT = this.free = 0; this.zone.clear(); this.taken.clear(); this.road3?.clear(); for (const g of this.cases) g.clear(); this.r.legends.set('h3_left', 0);
    if (this.r.enemies) this.drop(MEN, ROB, CHASE); if (this.r.power) { this.r.power.suits = this.r.power.suits.filter(s => s.id !== SUIT || !in17(s.x) || s.by); this.r.power.send(); }
    if (this.m.talks) this.m.dropTalk('h3_clerk'); for (const p of this.r.players?.values() ?? []) if (in17(p.s.x)) this.m.teleport(p, HEAD9.out); this.mirror(); if (why) { this.say(MA, why); this.m.sync(); }
  }
  private go() {
    const p = this.plan!; this.back(); const left = 3 - this.got; CASE_AT.slice(0, left).forEach(([x, z], i) => this.cases[i + this.got]?.place(x, z)); if (p === 'trick') this.f.h3_lid = true;
    if (!this.w.h3_suit) { this.r.power.suits.push({ id: SUIT, kind: 'molot', x: SILO.suit[0], z: SILO.suit[1], yaw: Math.PI, cell: 100, hp: 100, by: '' }); this.r.power.send(); }
    this.set('h3_go');
    if (p === 'quiet') { this.shiftT = SHIFT9; this.put(MEN, 'paladin', 4843.4, 9.4, true, Math.PI / 2); this.put(MEN, 'paladin', 4862.4, -11, true, -Math.PI / 2); this.say(MA, 'Дверь поверила. Кабина внутри: встаньте в круг, она сама поедет.'); return; }
    if (p === 'loud') { this.say(RADIO, 'Северная стена! Кто-то воет у северной стены! Все туда!'); this.say(MA, 'Побежали! Теперь вы: ворота, плац, серая будка. Внизу смена осталась, она воя не слышит.'); this.guards(); for (let i = 0, n = this.n(2); i < n; i++) this.put(MEN, 'paladin', 4842.6, -3 + i * 3, false, -Math.PI / 2); this.set('h3_hot'); return; }
    for (let i = 0; i < 2; i++) this.put(ROB, 'sentry', 4845.6, i ? 7 : -7, true, Math.PI / 2); this.r.fx.push({ k: 'boom', x: HATCH9.x, y: 1, z: HATCH9.z, by: '', hits: 0 }); this.say(MA, 'Крышка сошла! Внизу зал, наверху трос. Сторожа железные и дремлют, пока ящик на месте.');
  }
  /** Ревун: охрана плаца убегает за северную стену и возвращается своим ходом */
  private guards() { this.m.towns.guards('arsenal').filter(e => e.def.id === 'paladin').forEach((e, i) => { e.x = 474 + i * 3.4; e.z = 600.5; e.passive = true; }); }
  private alarm(text: string, who = RADIO) {
    const f = this.f; if (f.h3_hot || !f.h3_go) return; this.m.dropTalk('h3_clerk'); delete f.h3_away; this.waves = 0; this.waveT = 0; this.shiftT = 0; this.r.legends.set('h3_left', 0); if (this.plan === 'trick') f.h3_store = true; this.set('h3_hot'); this.m.say(who, text);
    if (!this.mine(MEN).length) this.squad(2); for (const e of this.mine(MEN)) { e.passive = false; e.alert = 90; }
  }
  /** Новые рыцари спускаются по аварийной лестнице в холл */
  private squad(k: number) { for (let i = 0, n = this.n(k); i < n; i++) this.put(MEN, 'paladin', 4812 - (i % 2) * 1.6, 3 - i * 1.4, false, Math.PI / 2); }
  private job() {
    const f = this.f, p = this.plan, here = this.below.length + this.near([489, 650], 110).length; if (!p) { this.back(); return; }
    if (!this.live.some(g => g.at!.car || g.at!.by.length) && !here) { if ((this.goneT += DT) > 60) { this.back(this.got ? 'Шахту закрыли. Что на поддоне, то ваше.' : 'Вы ушли, шахту закрыли. Дорогу знаете.'); return; } } else this.goneT = 0;
    if (this.awayT > 0 && (this.awayT -= DT) <= 0) { this.unset('h3_away'); this.m.say(CL, 'Не искрит. Мне двадцать лет не верят, теперь я никому не верю. Так, сколько тут было?'); this.count(); }
    if (this.hoistT > 0 && (this.hoistT -= DT) <= 0) this.alarm('Люк за восточной стеной открыт! Кто открыл люк?!');
    if (p === 'quiet' && !f.h3_hot) {
      this.shiftT -= DT; const left = Math.max(0, Math.ceil(this.shiftT / 5) * 5); if (left !== Number(this.w.h3_left ?? 0)) this.r.legends.set('h3_left', left); if (this.shiftT <= 0) this.alarm('Девятая, принимаем смену. …А вы кто?');
    }
    if (!f.h3_hot || !this.below.length) return; this.waveT += DT; const max = p === 'loud' ? 3 : 2, left = this.mine(MEN).length;
    if (this.waves < max && (left <= 1 && this.waveT > 18 || this.waveT > 45)) { this.waves++; this.waveT = 0; this.squad(2); this.m.say(RADIO, ['Второе звено, вниз по лестнице!', 'Третье звено! Ящики не простреливать!', 'Последнее звено. Дальше только командор, а он не любит лестницы.'][this.waves - 1]); }
  }
  /** Накладная сверяет ящики: ушло больше, чем разрешено, — крик */
  private count() { if (this.f.h3_order || this.f.h3_hot || this.plan !== 'quiet') return; if (this.taken.size > this.free) this.alarm('Два… Два?! Где третий?! Воры в девятой!', CL); }

  // ——— вывоз ———
  private haul() {
    const f = this.f, home = MARTA.drop, at = this.loaded(), off = at ? Math.hypot(at[0] - 531, at[1] - 636) : 0;
    for (const g of this.live) {
      const q = g.pos()!, h = g.at!, d = Math.hypot(q[0] - home[0], q[1] - home[1]); if (d > 8 || h.by.length && d > 3.5) continue; const c = h.car ? this.r.garage.cars.find(c => c.id === h.car) : null; if (c && Math.hypot(c.s.vx, c.s.vz) > 2) continue;
      const i = this.cases.indexOf(g); g.clear(); const n = this.got + 1; this.r.legends.setMany({ h3_in: n, ...(i === 0 ? { h3_storm: true } : {}) }); this.r.giveXp(250, `${CASE_NAME[i]} доставлен`); this.mirror(); this.m.sync(); this.r.saveAll(); this.say(MA, ['', 'Раз. Гудит. Не прислоняйтесь.', 'Два. У меня от них радио поёт само.', 'Три! Полный комплект того, что нельзя. Идите считаться.'][n] ?? ''); if (!this.live.some(g => g.at?.car)) this.drop(CHASE);
    }
    if (at && off > 25) {
      this.road3.trail(at, [[536, 636], [560, 636]]); this.chaseT += DT; const max = f.h3_hot ? 2 : 0, far = Math.hypot(at[0] - home[0], at[1] - home[1]);
      if (this.chase < max && off > 40 && far > 60 && (!this.chase || !this.mine(CHASE).length && this.chaseT > 8)) { this.chase++; this.chaseT = 0; this.road3.send(1); this.say(MA, this.chase === 1 ? 'За вами вышла «Цитадель». Это броневик, а не комплимент. Жмите.' : 'Ещё один броневик! У меня они не сунутся.'); }
    }
    if (!this.live.length) { if (this.got) { if (!f.h3_home) { this.drop(MEN, ROB, CHASE); this.set('h3_home'); } } else this.back('Ящики вернули на место. Шахта закрыта, но дорогу вы знаете.'); }
  }
  private settle(p?: Player) {
    const f = this.f, n = this.got; if (f.h3_done || !n || this.cases.some(g => g.at?.by.length || g.at?.car)) return; const clean = !f.h3_hot && this.w.h3_end !== 'war', suit = this.r.power.suits.find(s => s.id === SUIT);
    if (suit && !in17(suit.x)) this.r.legends.set('h3_suit', true); const down = this.below; this.back(); for (const q of down) this.m.teleport(q, HEAD9.out);
    this.r.reward({ caps: PAY3.base + PAY3.crate * n, ...(this.w.h3_storm ? { tesla: 1, ammo_arc: 40 } : {}) }, 'Шахта № 9', p); this.r.giveXp(2000, 'Шахта № 9'); this.r.legends.set('h3_end', clean ? 'clean' : 'war'); delete f.h3_home; if (!clean) f[wantedFlag('arsenal')] = true; this.set('h3_done');
    this.say(MA, clean ? 'Чисто сработано. Орден будет искать мышей.' : 'Вас запомнили в лицо. К Ворону теперь только с деньгами: он берёт штраф.');
  }

  // ——— враги ———
  step(e: Enemy, targets: Target[]): boolean {
    if (e.passive) { e.state = ES.Idle; return true; }
    return e.def.id === 'order_apc' ? this.road3.step(e, targets) : false;
  }
  bodies() { return this.mine(CHASE).map((e, i) => ({ id: -50 - i, x: e.x, y: floorAt(e.x, e.z), z: e.z, yaw: e.yaw + Math.PI, def: CARS.bus, v: 0 })); }
  onHurt(e: Enemy) { if (e.tag === ROB) this.wake(); if (e.tag === MEN && e.passive) this.alarm('Стрельба в девятой! Тревога!'); }
  onKilled(e: Enemy) { this.road3.forget(e.id); }
  private wake() { if (!this.mine(ROB).some(e => e.passive)) return; for (const e of this.mine(ROB)) { e.passive = false; e.alert = 90; } this.m.say('Сторож шахты', 'ВЕС НА ПОЛУ ИЗМЕНИЛСЯ. ОБЪЯСНИТЕСЬ СТОЯ.'); }

  // ——— точки и разговоры ———
  use(p: Player, it: Interactable): string | null {
    const id = it.id, g = CASE3.indexOf(id);
    if (id === 'h3_hook' && !this.r.garage.cars.some(c => !c.gone && !c.fuse && Math.hypot(c.s.x - HATCH9.x, c.s.z - HATCH9.z) < 9)) return 'Лебёдку крепят к машине: подгоните её ближе';
    if (g >= 0) { const h = this.cases[g].at; if (!h) return 'Пусто'; if (h.by.length > 1) return 'Вдвоём уже несут'; const c = this.r.garage.cars.find(c => c.id === h.car); if (c && Math.hypot(c.s.vx, c.s.vz) > 1.5) return 'Сначала пусть машина остановится'; }
    return null;
  }
  complete(p: Player, id: string) {
    const f = this.f, g = CASE3.indexOf(id);
    if (g >= 0) {
      this.cases[g].take(p); if (p.carrying !== HAUL || !in17(p.s.x)) return; this.wake(); if (this.taken.has(id)) return; this.taken.add(id);
      if (this.plan === 'quiet' && !f.h3_away && ![...this.m.talks.values()].some(t => t.npc === 'h3_clerk')) this.count(); return;
    }
    switch (id) {
      case 'h3_take_horn': this.r.giveXp(150, 'Пастуший ревун'); this.set('h3_horn'); this.say(MA, 'Сняли? Только не заводите рядом со мной. У меня соседка воет сама.'); return;
      case 'h3_jack': this.r.giveXp(60, 'Таль опущена'); this.set('h3_jacked'); return;
      case 'h3_take_winch': this.r.giveXp(150, 'Лебёдка тягача'); this.set('h3_winch'); return;
      case 'h3_enter': case 'h3_blow': case 'h3_hook': if (!f.h3_go && this.plan) this.go(); return;
      case 'h3_rope': this.last.delete(p.id); this.m.teleport(p, SILO.rope); return;
      case 'h3_climb': this.m.teleport(p, HATCH9.drop); return;
      case 'h3_dark1': case 'h3_dark2': this.darkT = GRID9.dark; this.set('h3_dark'); return;
      case 'h3_open_pass': case 'h3_open_force': this.r.giveXp(100, 'Склад шахты открыт'); this.set('h3_store'); return;
    }
  }
  dialogEnd(end: string, _p: Player | undefined) {
    const f = this.f, plan = /^h3_plan_(quiet|loud|trick)$/.exec(end)?.[1] as Plan3 | undefined;
    if (plan) { if (f.h3_go || !ready3(f) || !f[NEED3[plan]]) return; for (const k of PLANS3) delete f[`h3_plan_${k}`]; this.set(end); return; }
    const how = /^h3_pass_(sober|sold)$/.exec(end)?.[1]; if (how) { if (f.h3_pass) return; this.r.legends.set('h3_knight', how); this.r.giveXp(150, 'Рыцарский жетон'); this.set('h3_pass'); return; }
    switch (end) {
      case 'h3_met': if (f.h2_done && f.m12_done && !f.h3_met) this.set('h3_met'); return;
      case 'h3_order': if (f.h3_go) { this.free = 3; this.set('h3_order', 'h3_permit'); } return;
      case 'h3_permit': if (f.h3_go && !f.h3_permit) { this.free = 1; this.set('h3_permit'); } return;
      case 'h3_away': if (f.h3_go && !f.h3_hot) { this.awayT = 45; f.h3_sent = true; this.set('h3_away'); } return;
      case 'h3_sum': this.settle(_p); return;
    }
  }
  spawn(slot: number, at: { x: number; z: number }): P2 | null { return in17(at.x) ? this.f.h3_go && this.plan !== 'trick' ? [SILO.down[0], (slot % 4) * 0.8 - 1.2] : [SILO.rope[0], SILO.rope[1] + 0.4 + (slot % 4) * 0.7] : null; }
  foesLost() {
    const f = this.f; if (!f.h3_go) return; if (f.h3_hot) this.w.h3_end = 'war';
    this.back(this.got ? 'Что не довезли, Орден забрал вниз. На поддоне ваше. Можно вернуться или посчитаться.' : 'Рыцари вынесли вас за ворота и вернули ящики. План остался, попробуйте иначе.'); this.m.sync();
  }
}
