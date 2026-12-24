// Ограбление H1 «Золотой Телец» на сервере: подготовка, караван (тягач, прицеп, багги), три способа, сейф, погоня, вскрытие, злость Синдиката.
// Данные и тексты — packages/shared/src/legends/h1.ts. Зовёт Towns.ts. Провал (отряд пал, все вышли, перезапуск) откатывает к месту засады; снятый сейф остаётся в мире.
import { CARS, CHASE_V, CONVOY_V, ENEMIES, ES, H1_AT, HEAT_PRICE, INTERACT, LOOT1, MARTA, NEED1, PLANS1, PS, ROUTE1, RUN1, along, floorAt, hook1, levelAt, pathLen, plan1, ready1, type Interactable, type Plan1 } from '@db/shared';
import type { Enemy, Player, Target, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';
import { carPath } from '../CarPath.ts';
import { Haul } from './Haul.ts';

const DT = 1 / 30, MA = 'Марта Копейка', RYA = 'Старший каравана Рябой', POST = 'Дозорный Счетовод', MEN = 'h1_men', TRUCK = 'h1_truck', BUGGY = 'h1_buggy', CHASE = 'h1_chase', GUARD = 'h1_guard', RUNNER = 'h1_runner';
const SAFE = INTERACT.find(i => i.id === 'h1_safe')!, COUR_BACK = 60;
type P2 = [number, number];
export class H1Quest {
  readonly haul: Haul;
  private d = 0; private waves = 0; private fightT = 0; private waveT = 0; private awayT = 0; private yieldT = 0; private noticeT = 0; private slow = 0;   // караван
  private chase = 0; private chaseT = 0; private crumbs: P2[] = []; private leg = new Map<number, number>(); private runLeg = 0; private runBack = 0; private head = 0;
  private hail = 0; private duns = 0; private fuse = 0; private by = ''; private queue: [string, string, number][] = []; private wait = 0;
  constructor(private m: Mission, private r: WorldRoom) { this.haul = new Haul(r, 'h1_haul', 'Сейф'); if (this.f.h1_go && !this.f.h1_loose) this.back(); delete this.f.h1_run; }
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
  private put(tag: string, id: string, x: number, z: number, passive = false) { const e = this.r.spawnAt(ENEMIES[id], x, z, { passive }); e.tag = tag; if (!passive) e.alert = 90; return e; }
  private get plan(): Plan1 | null { return plan1(this.f); }
  get heat() { return Number(this.w.synd_heat ?? 0); }
  private mirror() {
    const f = this.f, p = this.plan, two = ready1(f), calm = this.duns <= 0 && !f.h1_fight_post, want: Record<string, boolean> = {
      h1_two: two, ...Object.fromEntries(PLANS1.map(k => [`h1_two_${k}`, two && !!f[NEED1[k]]])), h1_dun: !!f.h1_done && this.heat > 0, h1_heat1: this.heat === 1, h1_heat2: this.heat === 2, h1_heat3: this.heat > 2,
      h1_cour_on: !!f.h1_met && !f.h1_sched && !f.h1_run, h1_post_on: calm && (!!f.h1_met && !f.h1_uniform || !!f.h1_done && this.heat > 0),
      ...Object.fromEntries(PLANS1.map(k => [`h1_at_${k}`, !!f.h1_stop && p === k])), h1_senior_on: !!f.h1_stop && p === 'quiet' && !f.h1_hot && !f.h1_away && !f.h1_loose,
    };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } return moved;
  }

  update() {
    const f = this.f; this.wait -= DT; if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (!f.h1_met) return;
    this.haul.update(); const g = this.haul.grip(); if (g) { SAFE.x = g[0]; SAFE.z = g[1]; }
    this.runner(); this.post(); if (f.h1_go) this.convoy(); if (f.h1_loose && !f.h1_home) this.road(); if (this.fuse > 0 && (this.fuse -= DT) <= 0) this.blast();
    if ((this.slow += DT) < 0.5) return; this.slow = 0; if (this.mirror()) this.m.sync();
  }

  // ——— подготовка: курьер и дозор ———
  private runner() {
    const f = this.f; if (f.h1_sched) return; if (this.runBack > 0 && (this.runBack -= DT) <= 0) { this.unset('h1_run'); return; }
    const e = this.mine(RUNNER)[0]; if (!f.h1_run || !e) { if (f.h1_run && !e && this.runBack <= 0) this.runBack = 3; return; }
    this.head -= DT; const by = this.near([e.x, e.z], 1.9)[0]; if (by && this.head <= 0) { this.drop(RUNNER); this.m.say('Курьер Жетон', 'Всё, всё! Берите лист, только не бейте по сумке, там бутерброд.'); this.sched(); }
  }
  private sched() { if (this.f.h1_sched) return; this.r.giveXp(150, 'Путевой лист каравана'); this.set('h1_sched'); this.unset('h1_run'); this.say(MA, 'Позывной «Телец-три»? Девять лет не меняют. Горжусь и плачу.'); }
  private armPost() { if (this.mine(GUARD).length) return; for (let i = 0; i < 2; i++) this.put(GUARD, i ? 'synd_rifle' : 'synd_smg', 1433.4, 194.4 + i * 8, true).yaw = -Math.PI / 2; }
  private post() {
    const f = this.f, here = this.near(H1_AT.post, 80); this.hail -= DT; if (this.duns > 0 && (this.duns -= DT) <= 0) { this.mirror(); this.m.sync(); }
    if (f.h1_fight_post) {   // бой у дозора: враги пропали не победой — встанут снова
      if (!here.length) return; if (!this.mine(GUARD).length) { this.war(); }
      return;
    }
    if (!f.h1_post_on) { if (this.mine(GUARD).length) this.drop(GUARD); return; }
    if (!here.length) { if (this.mine(GUARD).length) this.drop(GUARD); return; }
    this.armPost(); const by = this.near(H1_AT.post, 16)[0];
    if (this.hail <= 0 && by && !f.h1_form_ok) { this.hail = 90; this.m.say(POST, f.h1_dun ? 'Стоять! Вы у меня в отчёте. Подойдите, вопрос решается деньгами.' : 'Дорога Синдиката! Проходите мимо, не задерживайтесь.'); if (f.h1_dun) this.think = 45; }
    // за сейф спрашивают: дали время подумать, а отряд стоит и молчит
    if (f.h1_dun && this.think > 0 && by && ![...this.m.talks.values()].some(t => t.npc === 'h1_post') && (this.think -= DT) <= 0) { this.m.say(POST, 'Время вышло. Володя, проводи.'); this.war(); }
  }
  private think = 0;
  private war() {
    this.m.dropTalk('h1_post'); this.f.h1_fight_post = true; this.armPost(); const n = this.n(this.f.h1_dun ? 4 : 3); while (this.mine(GUARD).length < n) this.put(GUARD, this.mine(GUARD).length % 2 ? 'synd_smg' : 'synd_rifle', 1436 + this.mine(GUARD).length, 190 + this.mine(GUARD).length * 4);
    for (const e of this.mine(GUARD)) { e.passive = false; e.alert = 90; } this.mirror(); this.m.sync();
  }

  // ——— караван ———
  /** Дело сорвалось: караван ушёл, место засады снова ждёт. Вещи и план остаются */
  private back(why = '') {
    const f = this.f; for (const k of ['h1_go', 'h1_stop', 'h1_hot', 'h1_away', 'h1_sent', 'h1_known', 'h1_yield_on', 'h1_gave', 'h1_loose']) delete f[k];
    this.d = this.waves = this.fightT = this.waveT = this.awayT = this.yieldT = this.noticeT = this.chase = this.chaseT = 0; this.crumbs = []; this.leg.clear(); this.haul?.clear(); if (this.r.enemies) this.drop(MEN, TRUCK, BUGGY, CHASE);
    this.mirror(); if (why) { this.say(MA, why); this.m.sync(); }
  }
  private go() { this.back(); this.set('h1_go'); this.say(MA, { loud: 'Шипы лежат? Тогда за насыпь и ждите. Идут с востока.', quiet: 'Спину ровно, лицо скучное. Синдикат узнаёт своих по скуке.', trick: 'Дымит? Хорошо. Я бы сама остановилась.' }[this.plan!]); }
  /** Где сейчас машина каравана: k-я от головы */
  private spot(k: number) { return along(ROUTE1[this.plan!], this.d - [0, 15, 24][k]); }
  private convoy() {
    const f = this.f, p = this.plan; if (!p) { this.back(); return; } if (f.h1_loose) return;
    const path = ROUTE1[p], len = pathLen(path), h = hook1(p), t = this.mine(TRUCK)[0];
    if (!t) {   // выехал; прицеп рисует клиент за тягачом
      if (!this.near(h.hook, 170).length) { this.back('Караван прошёл мимо пустого места. Он вернётся. Вы тоже возвращайтесь.'); return; }
      const e = this.put(TRUCK, 'synd_truck', path[0][0], path[0][1], true); e.yaw = -Math.PI / 2; for (let i = 0; i < (p === 'trick' ? 1 : this.n(2)); i++) { const s = this.spot(i + 1); this.put(BUGGY, 'synd_buggy', s.x, s.z, true).yaw = s.yaw; } return;
    }
    t.hp = t.maxHp;
    if (!f.h1_stop) {
      this.d = Math.min(len, this.d + Math.min(CONVOY_V, 1.5 + (len - this.d) * 0.6) * DT); [t, ...this.mine(BUGGY)].forEach((e, i) => { const s = this.spot(i); e.x = s.x; e.z = s.z; let a = s.yaw - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += a * Math.min(1, DT * 3); });
      if (this.d >= len - 0.05) this.stand(p); return;
    }
    if (!this.near(h.hook, 130).length) { if ((this.waveT -= DT) < -25) this.back('Вы ушли, караван тоже. Через час он снова пойдёт: касса ждать не любит.'); return; } this.waveT = Math.max(this.waveT, 0);
    if (f.h1_hot) { this.battle(p, h.end); return; }
    if (p === 'quiet') {
      const talk = [...this.m.talks.values()].some(d => d.npc === 'h1_senior'), hooking = [...this.r.players.values()].some(q => q.use?.id === 'h1_hook_quiet' && (q.use.t ?? 0) > 0.4);
      if (f.h1_away && (this.awayT -= DT) <= 0) { this.unset('h1_away'); this.m.say(RYA, 'Нет там никакого дерева! Вы где вообще?'); }
      if (hooking && !talk && !f.h1_away) { this.alarm('Эй! Ты что у сцепки забыл?! К оружию!'); return; }
      if (!talk && !f.h1_away && (this.noticeT += DT) > 100) this.alarm('Перекур кончился, а этих двоих в списке нет. Огонь!');
    }
    if (p === 'trick' && f.h1_yield_on && ![...this.m.talks.values()].some(d => d.npc === 'h1_yield') && (this.yieldT -= DT) <= 0) this.alarm('Пикап пустой. Это засада!');
  }
  private men(n: number, passive: boolean, x: number, z: number, yaw: number) {
    const s = Math.sin(yaw), c = Math.cos(yaw); for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, f = -2 - i * 1.6, w = 3.1 + (i % 3) * 0.7; this.put(MEN, i % 3 === 2 ? 'synd_rifle' : 'synd_smg', x + s * f + c * side * w, z + c * f - s * side * w, passive).yaw = yaw + side * 1.2; }
  }
  private stand(p: Plan1) {
    const { end } = hook1(p); this.waves = 0; this.fightT = this.waveT = 0; this.set('h1_stop');
    if (p === 'loud') { this.r.fx.push({ k: 'boom', x: end.x - 3, y: floorAt(end.x, end.z) + 0.3, z: end.z, by: '', hits: 0 }); this.alarm('Шипы! Засада! Все из машин!'); return; }
    if (p === 'quiet') { this.men(2, true, end.x + 9, end.z, end.yaw); this.noticeT = 0; this.m.say(RYA, 'Стой, перекур! Эй, форма, подойди. Лица не узнаю.'); return; }
    this.men(1, true, end.x, end.z - 9, end.yaw); this.yieldT = 40; this.set('h1_yield_on'); this.m.say(RYA, 'Двое в поле, гляньте, кому там плохо. Я у пикапа.');
  }
  private alarm(text: string) {
    if (this.f.h1_hot || this.f.h1_loose) return; this.m.dropTalk('h1_senior'); this.m.dropTalk('h1_yield'); delete this.f.h1_away; delete this.f.h1_yield_on; this.set('h1_hot'); this.m.say(RYA, text); this.fightT = this.waves = 0; this.waveT = 0;
    for (const e of this.mine(MEN, BUGGY)) { e.passive = false; e.alert = 90; }
  }
  /** Бой: первая группа сразу, вторая — когда от первой остался один или прошло 25 с, потом подходит ещё одна багги */
  private battle(p: Plan1, end: { x: number; z: number; yaw: number }) {
    this.fightT += DT; const left = this.mine(MEN).length, gap = this.fightT - this.waveT, sizes = p === 'loud' ? [3, 3] : p === 'quiet' ? [2, 2] : [2];
    if (this.waves < sizes.length && (this.waves === 0 ? gap > 0.6 : left <= 1 && gap > 7 || gap > 25)) { this.men(this.n(sizes[this.waves]), false, end.x, end.z, end.yaw); if (this.waves) this.m.say(RYA, 'Вторая смена, из прицепа! Сейф не отдавать!'); this.waves++; this.waveT = this.fightT; }
    if (this.waves === sizes.length && p !== 'trick' && gap > 22) { this.waves++; const s = along(ROUTE1[p], 0); this.put(CHASE, 'synd_buggy', s.x, s.z).yaw = s.yaw; this.m.say(MA, 'К ним багги с Заставы. Снимайте сейф и уезжайте, всех не перестреляете.'); this.crumbs = [...ROUTE1[p].slice(1), hook1(p).drop]; }
  }
  private unhitch() {
    const p = this.plan; if (!p || this.f.h1_loose) return; const h = hook1(p), clean = !this.f.h1_hot;
    this.w.h1_end = p === 'trick' && this.f.h1_gave ? 'give' : clean ? 'clean' : 'war'; this.m.dropTalk('h1_senior'); this.haul.place(...h.drop); this.chase = 0; this.chaseT = 0; if (this.crumbs.length < 2) this.crumbs = [...ROUTE1[p].slice(1), h.drop];
    this.r.giveXp(500, 'Сейф снят с прицепа'); this.set('h1_loose'); this.say(MA, clean ? 'Тихо и чисто. Теперь в машину, пока они не пересчитали прицепы.' : 'Есть! Грузите и ко мне, на поддон.'); this.noticeT = clean ? 30 : 0;
  }

  // ——— дорога домой ———
  private road() {
    const at = this.haul.pos(), p = this.plan; if (!at || !p) { this.back(); return; } const h = hook1(p), far = Math.hypot(at[0] - h.drop[0], at[1] - h.drop[1]), home = Math.hypot(at[0] - MARTA.drop[0], at[1] - MARTA.drop[1]);
    if (!this.crumbs.length) this.crumbs = [...ROUTE1[p].slice(1), h.drop, ...(far > 25 ? carPath(...h.drop, at[0], at[1]) ?? [] : [])];   // игру загрузили посреди дороги
    const last = this.crumbs[this.crumbs.length - 1]; if (Math.hypot(at[0] - last[0], at[1] - last[1]) > 4) { this.crumbs.push([at[0], at[1]]); }
    if (!this.f.h1_hot && !this.f.h1_gave && this.noticeT > 0 && (this.noticeT -= DT) <= 0) { this.m.say(RYA, 'Сейф! Где сейф?! Заводи!'); if (this.near([h.end.x, h.end.z], 25).length) { delete this.f.h1_loose; this.alarm('Вот они! Огонь!'); this.f.h1_loose = true; this.w.h1_end = 'war'; this.m.sync(); } }
    const waves = this.w.h1_end === 'give' ? 1 : 2, alive = this.mine(CHASE).length; this.chaseT += DT;
    if (this.chase < waves && far > 40 && home > 110 && (this.chase === 0 || !alive && this.chaseT > 9 || this.chaseT > 40)) {
      this.chase++; this.chaseT = 0; const from = Math.max(0, this.back100()), n = this.n(1 + (this.r.players.size > 1 ? 1 : 0)); this.drop(TRUCK, BUGGY);
      for (let i = 0; i < n; i++) { const c = this.crumbs[Math.max(0, from - i * 3)], e = this.put(CHASE, 'synd_buggy', c[0], c[1]); this.leg.set(e.id, Math.max(1, from - i * 3 + 1)); }
      this.say(MA, this.chase === 1 ? 'За вами хвост! Один рулит, второй стреляет. Не останавливайтесь.' : 'Ещё машины! Дотяните до меня, сюда они не сунутся.');
    }
    if (home < 8 && !(this.haul.at!.by.length && home > 3.5)) { const h = this.haul.at!, c = h.car ? this.r.garage.cars.find(c => c.id === h.car) : null; if (!c || Math.hypot(c.s.vx, c.s.vz) < 2) this.arrive(); }
  }
  /** Точка следа примерно в ста метрах позади груза */
  private back100() { let d = 0, i = this.crumbs.length - 1; for (; i > 0 && d < 100; i--) d += Math.hypot(this.crumbs[i][0] - this.crumbs[i - 1][0], this.crumbs[i][1] - this.crumbs[i - 1][1]); return i; }
  private arrive() {
    this.haul.clear(); this.drop(CHASE, MEN, BUGGY, TRUCK); this.r.giveXp(700, 'Сейф доставлен'); this.set('h1_home'); this.say(MA, 'Ставьте на поддон. Аккуратно! …Красавец. Дальше решайте, кто открывает.');
  }
  private open(how: 'pick' | 'boom' | 'marta', p?: Player) {
    if (!this.f.h1_home || this.f.h1_done) return; this.r.reward(LOOT1[how], '«Золотой Телец»', p); this.r.giveXp(1500, '«Золотой Телец»');
    // тихо снятый сейф никого не выдал; уговорённые запомнили голос, перестрелянные — всё остальное
    const add = { clean: 0, give: 1 }[String(this.w.h1_end)] ?? 2; this.r.legends.setMany({ h1_how: how, h1_end: String(this.w.h1_end ?? 'war'), synd_heat: this.heat + add }); this.set('h1_done');
    this.say(MA, { pick: 'Как масло. Вы точно раньше этого не делали? Тогда не рассказывайте.', boom: 'Химия испарилась, купюры с дырками. Зато какой звук.', marta: 'Моя пятая, ваши четыре. Впервые за девять лет сошлось с первого раза.' }[how]);
    if (add) this.say(MA, `Лица ваши запомнили. Дозор на Выставочном шоссе спросит за сейф: ${HEAT_PRICE * Math.min(3, this.heat)} крышек, и вопрос закрыт.`);
  }
  private blast() {
    const [x, z] = MARTA.drop, y = floorAt(x, z) + 0.5; this.r.fx.push({ k: 'boom', x, y, z, by: this.by, hits: 0 }); for (const p of this.near([x, z], 5)) this.r.hurt(p, 45, -1); this.open('boom', this.r.players.get(this.by));
  }

  // ——— машины и люди каравана: шаг врага; true — дальше обычный бой не нужен ———
  step(e: Enemy, targets: Target[]): boolean {
    if (e.tag === RUNNER) {
      const c = RUN1[this.runLeg]; if (!c) { this.drop(RUNNER); this.runBack = COUR_BACK; return true; }
      const slow = this.near([e.x, e.z], 7).length ? 1 : 0.55; e.state = ES.Chase; if (Math.hypot(c[0] - e.x, c[1] - e.z) < 0.7) this.runLeg++; else { this.r.moveEnemy(e, c[0], c[1], e.def.speed * slow); e.yaw = Math.atan2(c[0] - e.x, c[1] - e.z); } return true;
    }
    if (e.tag === TRUCK) { e.state = ES.Idle; return true; }
    if (e.passive) { e.state = ES.Idle; return true; }
    if (e.def.id !== 'synd_buggy') return false;
    if (e.tag === CHASE) this.follow(e);
    let t: Target | null = null, d = e.def.gun!.far; for (const q of targets) { const k = Math.hypot(q.s.x - e.x, q.s.z - e.z); if (levelAt(q.s.x) === 4 && k < d) { d = k; t = q; } }
    e.state = ES.Chase; e.target = t?.id ?? ''; if (t) this.r.gunTick(e, t, d, this.r.los(e.x, e.z, t.s.x, t.s.z)); return true;
  }
  /** Едет по следу груза; ближе 15 м держит дистанцию */
  private follow(e: Enemy) {
    const at = this.haul.pos() ?? this.crumbs[this.crumbs.length - 1]; if (!at || !this.crumbs.length) return; const gap = Math.hypot(at[0] - e.x, at[1] - e.z); if (gap < 15) return;
    let i = Math.min(this.leg.get(e.id) ?? 1, this.crumbs.length - 1);
    if (gap > 170 && !this.near([e.x, e.z], 90).length) { i = Math.max(1, this.back100()); [e.x, e.z] = this.crumbs[i - 1]; }
    const [x, z] = this.crumbs[i], dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), v = Math.min(CHASE_V, 4 + gap * 0.5) * DT; if (d < Math.max(1.5, v)) { this.leg.set(e.id, i + 1); if (d < 0.01) return; }
    e.x += dx / d * Math.min(d, v); e.z += dz / d * Math.min(d, v); let a = Math.atan2(dx, dz) - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += a * Math.min(1, DT * 4);
  }
  /** Машины каравана — помеха для машин отряда */
  bodies() { return this.mine(TRUCK, BUGGY, CHASE).map((e, i) => ({ id: -10 - i, x: e.x, y: floorAt(e.x, e.z), z: e.z, yaw: e.yaw + Math.PI, def: e.def.id === 'synd_truck' ? CARS.bus : CARS.sand, v: 0 })); }
  onHurt(e: Enemy) {
    if (e.tag === GUARD && !this.f.h1_fight_post) this.war();
    if ([MEN, BUGGY].includes(e.tag) && e.passive) { if (this.f.h1_stop && !this.f.h1_gave) this.alarm('Стреляют! К оружию!'); else if (this.f.h1_gave) { delete this.f.h1_gave; this.w.h1_end = 'war'; this.alarm('Мы же договорились! Огонь!'); } }
    if (e.tag === TRUCK && this.f.h1_stop) this.alarm('Стреляют! К оружию!');
  }
  onKilled(e: Enemy) {
    if (e.tag === RUNNER) { this.sched(); return; } this.leg.delete(e.id);
    if (e.tag === GUARD && this.f.h1_fight_post && !this.mine(GUARD).length) {
      const dun = !!this.f.h1_dun; delete this.f.h1_fight_post; this.duns = dun ? 900 : 0; if (dun) { this.r.legends.set('synd_heat', this.heat - 1); this.r.giveXp(200, 'Дозор разбит'); this.say(MA, this.heat > 0 ? 'Одну строчку долга вычеркнули. Пришлют других, злость ещё не вся.' : 'Всё, списали: Синдикат дешевле закупит новый сейф, чем новый дозор.'); this.mirror(); this.m.sync(); this.r.saveAll(); } else this.set('h1_form_ok');
    }
  }

  // ——— точки и разговоры ———
  use(p: Player, it: Interactable): string | null {
    const f = this.f; if (it.id === 'h1_trunk' && !f.h1_form_ok) { this.war(); return 'Сундук чужой, и хозяин рядом'; }
    if (it.id === 'h1_boom' && (p.inv.nade ?? 0) < 2) return 'Нужны две гранаты'; if (/^h1_(boom|pick)$/.test(it.id) && this.fuse > 0) return 'Отойдите! Сейчас рванёт';
    if (it.id === 'h1_safe' && (this.haul.at?.by.length ?? 0) > 1) return 'Вдвоём уже несут'; return null;
  }
  complete(p: Player, id: string) {
    const f = this.f; if (id.startsWith('h1_hook_')) { this.unhitch(); return; }
    switch (id) {
      case 'h1_spikes': this.r.giveXp(150, 'Лента шипов'); this.set('h1_spikes'); return;
      case 'h1_trunk': this.r.giveXp(150, 'Форма охраны'); this.set('h1_uniform'); return;
      case 'h1_lay': case 'h1_stand': case 'h1_beacon': if (!f.h1_go) this.go(); return;
      case 'h1_safe': this.haul.take(p); return;
      case 'h1_pick': this.open('pick', p); return;
      case 'h1_boom': if ((p.inv.nade ?? 0) >= 2) { this.r.take(p, 'nade', 2); this.r.sendInv(p); this.by = p.id; this.fuse = 4; this.m.say(MA, 'Ложись!'); } return;
    }
  }
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f, plan = /^h1_plan_(loud|quiet|trick)$/.exec(end)?.[1] as Plan1 | undefined;
    if (plan) { if (f.h1_go || !ready1(f) || !f[NEED1[plan]]) return; for (const k of PLANS1) delete f[`h1_plan_${k}`]; this.set(end); return; }
    switch (end) {
      case 'h1_met': if (!f.h1_met) { this.r.giveXp(50, 'Марта Копейка'); this.set('h1_met'); } return;
      case 'h1_weld': if (f.h1_spikes || !p) return; if ((p.inv.steel ?? 0) < 10) { this.r.fx.push({ k: 'deny', id: 'h1_weld', text: 'Нужно 10 стали' }); return; } this.r.take(p, 'steel', 10); this.r.sendInv(p); this.r.giveXp(100, 'Шипы своей сварки'); this.set('h1_spikes'); return;
      case 'h1_sched': this.sched(); return;
      case 'h1_run': if (!f.h1_sched && !f.h1_run) { this.runLeg = 1; this.runBack = 0; this.head = 2; this.set('h1_run'); this.put(RUNNER, 'synd_courier', ...RUN1[0], true); this.say(MA, 'Побежал? Догоняйте, он через минуту выдохнется.'); } return;
      case 'h1_form': this.set('h1_form_ok'); return;
      case 'h1_war': this.war(); return;
      case 'h1_think': this.think = 20; return;
      case 'h1_paid': this.r.legends.set('synd_heat', 0); this.r.giveXp(100, 'Дело закрыто'); this.mirror(); this.m.sync(); this.r.saveAll(); return;
      case 'h1_away': if (f.h1_stop && !f.h1_hot) { this.awayT = 30; this.f.h1_sent = true; this.set('h1_away'); } return;
      case 'h1_alarm': if (f.h1_stop) this.alarm('К оружию!'); return;
      case 'h1_give': if (!f.h1_yield_on) return; delete f.h1_yield_on; this.set('h1_gave'); this.r.giveXp(300, 'Рябой сложил оружие'); this.drop(MEN); return;
      case 'h1_marta': this.open('marta', p); return;
    }
  }
  foesLost() {
    const f = this.f; this.leg.clear(); this.runBack = f.h1_run ? 3 : 0; this.think = 0;
    if (f.h1_go && !f.h1_loose) { this.back(); this.m.sync(); return; }
    if (f.h1_loose && !f.h1_home) { if (this.r.players.size) { this.back('Сейф увезли обратно. Караван пойдёт снова, место вы знаете.'); this.m.sync(); } else { this.chase = 0; this.chaseT = 0; } }
  }
}
