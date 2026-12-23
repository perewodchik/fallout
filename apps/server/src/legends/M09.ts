// «Дом, милый дом» (M09) на сервере: сигнал, дверь, четыре состояния убежища, расследование, водоочистка, «Засов», голосование и жизнь после.
// Данные и тексты — packages/shared/src/legends/m09.ts. Зовёт Towns.ts. Провалить нельзя: погибший встаёт на своём уровне, сделанное остаётся.
import { ENEMIES, ES, M09, M09_CALL, M09_PRICE, M09_WATER, PS, READ09, RULE67, WHEELS67, in67, lv67, m09RuleOf, type End09, type Interactable, type Rule67 } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, RIOT = 'm09_riot', NODE = 'm09_node', CALL_WAIT = 45;
const READ: Record<string, string> = { m09_log: 'm09_proof', m09_note: 'm09_code', m09_sklad: 'm09_ledger' };
const GO: Record<string, readonly [number, number]> = { m09_enter: M09.inside, m09_exit: M09.out, m09_lift1: [180.4, 0], m09_lift2: [0, 17.6], m09_down: [101, 10], m09_up: [142.6, 0] };
const END_LINES: Record<End09, [string, string][]> = {
  open: [['Громкая связь', 'Внимание. Дверь открыта. Повторяю: дверь открыта. Кто плачет, тому полстакана сверху.'], ['Тимур Ясный', 'Первый караван в Брод уходит утром. Нас девять. Нет, уже одиннадцать.']],
  close: [['Громкая связь', 'Дверь закрывается. На этот раз мы сами так решили.'], ['Раиса Замкова', 'Ящик у переговорного устройства ваш. Каждый день буду класть.']],
  take: [['Громкая связь', 'Внимание. Распорядок изменён. Доля хозяев — каждое утро, в восемь.'], ['Соня', 'А они разве не наши?']],
};

export class M09Quest {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0; private clock = 0; private callT = 0;
  private spawned = new Set<string>(); private wheel: { k: number; t: number } | null = null; private votes = new Map<string, End09>(); private voteT = 0; private fitter = '';
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(9, 1.4 + text.length / 15)]); }
  private get inside() { return [...this.r.players.values()].filter(p => in67(p.s.x) && p.state !== PS.Dead); }
  private on(lv: number) { return this.inside.filter(p => lv67(p.s.x) === lv); }
  private foes(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private drop(tag: string) { this.r.enemies = this.r.enemies.filter(e => e.tag !== tag); }
  private get rule() { return this.w.m09_rule as Rule67 | undefined; }

  private mirror() {
    const f = this.f, end = String(this.w.m09_end ?? ''), want: Record<string, boolean> = { m09_timur2: !!f.m09_in && !!this.rule && this.rule !== 'chaos' };
    for (const r of Object.keys(RULE67)) want[`m09_r_${r}`] = this.rule === r; for (const e of ['open', 'close', 'take']) want[`m09_${e}`] = end === e;
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } return moved;
  }

  update() {
    const f = this.f; if (!f.m09_call && !(f.m11_bye && f.m07_done && !f.m09_done)) return; this.clock += DT; this.wait -= DT;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (!f.m09_call) { if ((this.callT += DT) >= CALL_WAIT && this.r.players.size) this.call(); return; }
    if (this.wheel && this.clock - this.wheel.t > this.window()) { this.wheel = null; this.share(); this.m.say('Доктор Мирский', 'Не удержал! Давление скинуло. Ещё раз, оба вентиля!'); }
    if (this.votes.size && (this.voteT -= DT) <= 0) this.count(true);
    if ((this.slow += DT) < 0.5) return; this.slow = 0;
    if (this.mirror()) this.m.sync(); this.node(); this.riot(); this.water(); this.share67();
  }
  /** Сигнал бедствия. Тут же решаем, кто теперь правит домом, и больше не меняем */
  private call() {
    if (!this.rule) this.r.legends.set('m09_rule', m09RuleOf(this.f, String(this.m.hvat))); for (const l of M09_CALL) this.say(...l);
    if (this.f.lisa) this.say('Лиза', 'Это дом. Это папина смена у микрофона. Пойдём, пожалуйста.'); else if (this.r.klod?.on) this.say('Клод', 'Триста сорок человек и двадцать дней. Я посчитал. Лучше поторопиться.'); this.set('m09_call');
  }

  // ——— бои ———
  private wake(tag: string, id: string, x: number, z: number, who: Player[]) { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.alert = 60; if (who[0]) e.target = who[0].id; }
  private node() {
    if (!this.f.m09_drones) return; const ps = this.on(3); if (!ps.length) { this.drop(NODE); this.spawned.delete(NODE); return; }
    if (!this.spawned.has(NODE)) { this.spawned.add(NODE); const n = Math.max(2, Math.round(2 * this.r.scale()[1])); for (let i = 0; i < n; i++) this.wake(NODE, 'drone', 97 + (i % 3) * 1.4, 9.6 + (i % 2) * 0.8, ps); return; }
    if (!this.foes(NODE).length) { delete this.f.m09_drones; this.r.giveXp(150, 'Дроны узла'); this.m.sync(); this.r.saveAll(); }
  }
  private riot() {
    if (this.w.m09_riot !== 'fight' || this.f.m09_calm) return; const ps = this.on(1); if (!ps.length) { this.drop(RIOT); this.spawned.delete(RIOT); return; }
    if (!this.spawned.has(RIOT)) {
      this.spawned.add(RIOT); const n = Math.max(2, Math.round((this.rule === 'hvat' || this.rule === 'council' ? 2 : 3) * this.r.scale()[1])), at = [[2, -8.4], [-2.6, -8.6], [5.8, -7.6], [-4, -9.4]];
      for (let i = 0; i < n; i++) this.wake(RIOT, 'guard', at[i % 4][0], at[i % 4][1] + Math.floor(i / 4) * 0.9, ps); return;
    }
    if (this.foes(RIOT).length) return;
    delete this.f.m09_raisa_gone; this.r.legends.set('m09_riot', 'blood'); this.r.giveXp(200, 'Рычаг отбит'); this.say('Раиса Замкова', 'Хватит! Хватит. Берите свой рычаг. Там мой племянник лежит, вы с ним в одном классе сидели.'); this.set('m09_calm');
  }
  /** В затопленном реакторном зале вода светит, пока не заработают насосы */
  private water() { if (this.rule !== 'chaos' || this.f.m09_water) return; for (const p of this.on(3)) if (p.s.z > 17.5 && p.state === PS.Ok && p.rads < 300) { p.rads += 1; this.r.syncRadHp(p); } }

  // ——— точки ———
  private window() { return this.on(3).length > 1 ? WHEELS67.duo : WHEELS67.solo; }
  private share() { this.r.legends.set('m09_wheel', this.wheel?.k ?? -1); }
  use(p: Player, it: Interactable): string | null {
    const id = it.id, f = this.f; if (it.npc) return null;
    if (id === 'm09_buy' && (p.inv.caps ?? 0) < M09_PRICE) return `Клапан стоит ${M09_PRICE} крышек`;
    if (id === 'm09_fit' && !f.m09_node_off) return 'Заслонку держит узел. Сначала снимите приказ в серверной';
    if (id.startsWith('m09_wheel_') && this.wheel?.k === +id.slice(10)) return 'Этот держат. Крутите второй';
    if (id === 'm09_box' && Number(this.w[`m09_box_${p.name}`] ?? 0) === this.r.worldDay + 1) return 'На сегодня пусто. Раиса кладёт по утрам';
    if (it.hold <= 0) this.complete(p, id); else p.use = { id, t: 0, hold: it.hold, how: '' }; return '';
  }
  complete(p: Player, id: string) {
    const f = this.f;
    if (GO[id]) { this.m.teleport(p, [...GO[id]] as [number, number]); if (id === 'm09_enter') this.first(); return; }
    if (READ[id]) { const k = READ[id]; if (f[k]) return; const d = READ09[k]; this.m.say(...d.say); this.r.giveXp(d.xp, d.why); this.set(k); return; }
    if (id.startsWith('m09_wheel_')) { this.turn(p, +id.slice(10)); return; }
    switch (id) {
      case 'm09_crank': if (f.m09_in) return; f.m09_forced = true; this.m.say(p.name, 'Пошла! Двести лет никто не крутил её снаружи.'); this.openDoor(); return;
      case 'm09_pump': if (f.m09_seen) return; this.m.say(p.name, 'Клапан треснул, но это полбеды. Заслонка закрыта приказом. Из серверной.'); this.r.giveXp(100, 'Водоочистка осмотрена'); this.set('m09_seen'); return;
      case 'm09_spare': if (f.m09_valve) return; f.m09_core = true; p.rads = Math.min(900, p.rads + 60); this.r.syncRadHp(p); this.m.say(p.name, 'Снял. Реактор загудел ниже. Запаса у него больше нет.'); this.valve(p); return;
      case 'm09_buy': if (f.m09_valve || (p.inv.caps ?? 0) < M09_PRICE) return; this.r.take(p, 'caps', M09_PRICE); this.m.say('Михалыч', 'Купол-строевский, латунь! Хранил на чёрный день. Для ваших, говоришь? Ну, значит, вот он, чёрный день.'); this.valve(p); return;
      case 'm09_fit': { if (f.m09_fitted) return; const h = [...this.r.players.values()].find(q => q.inv.valve67); if (h) this.r.take(h, 'valve67', 1); this.fitter = p.id; this.m.say('Доктор Мирский', 'Я спустился помочь. Два вентиля, сброс и подача. Открывать только вместе!'); this.set('m09_fitted'); return; }
      case 'm09_box': this.r.legends.set(`m09_box_${p.name}`, this.r.worldDay + 1); this.r.give(p, { stim: f.m09_core ? 1 : 2 }, 'Ящик у двери 67'); this.m.say('Записка в ящике', '«Не благодарите. Р.»'); return;
    }
  }
  private openDoor() { this.r.giveXp(150, 'Дверь 67 открылась'); this.set('m09_in'); }
  private first() {
    if (this.f.m09_seen_home) return; const r = this.rule ?? 'gluh'; this.set('m09_seen_home');
    this.say('Громкая связь', r === 'chaos' ? 'Говорит… кто-нибудь. Свет держим до вечера. Вода внизу не питьевая.' : r === 'hvat' ? 'Вторая смена, к баку. По одному. Двое у двери — свои.' : r === 'council' ? 'Это Лиза. Они вернулись! Не бегите все сразу, у нас мало сил.' : 'Говорит смотритель. В убежище гости. Прошу… прошу вести себя прилично.');
    if (this.f.m09_forced) this.say('Раиса Замкова', 'Сами дверь вскрыли. Опять. Ничему вас жизнь не учит.');
  }
  private valve(p: Player) { this.r.give(p, { valve67: 1 }, 'клапан'); this.r.giveXp(150, 'Клапан найден'); this.set('m09_valve'); }
  private turn(p: Player, k: number) {
    if (this.f.m09_water || !this.f.m09_fitted) return;
    if (this.wheel && this.wheel.k !== k) {
      this.wheel = null; this.share(); this.queue = []; this.r.giveXp(400, 'Вода пошла'); this.m.say('Доктор Мирский', 'Слышите? Она бежит. Она бежит наверх!'); this.wait = 3; this.set('m09_water');
      this.say('Громкая связь', 'Говорит Раиса Замкова. Вода есть. Теперь мы закрываем дверь. Навсегда. Рычаг у нас.'); return;
    }
    const duo = this.on(3).length > 1; this.wheel = { k, t: this.clock }; this.share(); this.m.say(duo ? p.name : 'Доктор Мирский', duo ? 'Мой открыт! Давай второй!' : 'Держу! Восемнадцать секунд, у меня руки доктора, а не слесаря! Второй!');
  }

  // ——— разговоры ———
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f; if (!p) return; const vote = /^m09_v_(open|close|take)$/.exec(end);
    if (vote) { if (!f.m09_calm || f.m09_done) return; this.votes.set(p.id, vote[1] as End09); if (this.votes.size === 1) this.voteT = 30; this.count(false); return; }
    switch (end) {
      case 'm09_word': if (!f.m09_in) this.openDoor(); return;
      case 'm09_gift': if (f.m09_in) return; if ((p.inv.water ?? 0) < M09_WATER) { this.m.say('Динамик', `Шлюз пуст. Нужно ${M09_WATER} фляги воды.`); this.set('m09_refused'); return; }
        this.r.take(p, 'water', M09_WATER); f.m09_gift = true; this.say('Динамик', 'Четыре фляги. Это восемьдесят детских глотков. Открываем.'); this.openDoor(); return;
      case 'm09_refuse': if (!f.m09_refused && !f.m09_in) this.set('m09_refused'); return;
      case 'm09_job': if (!f.m09_job) this.set('m09_job'); return;
      case 'm09_node_off': case 'm09_node_bad': if (f.m09_node_off || !f.m09_seen) return; if (end === 'm09_node_bad') { this.spawned.delete(NODE); f.m09_drones = true; } this.r.giveXp(end === 'm09_node_bad' ? 50 : 200, 'Приказ о воде снят'); this.set('m09_node_off'); return;
      case 'm09_valve_quiet': case 'm09_valve_loud': if (f.m09_valve || !f.m09_ledger) return; f[end === 'm09_valve_quiet' ? 'm09_quiet' : 'm09_loud'] = true; this.valve(p); return;
      case 'm09_calm': if (!f.m09_water || f.m09_calm) return; this.r.legends.set('m09_riot', 'word'); this.r.giveXp(300, '«Засов» услышал'); this.set('m09_calm'); return;
      case 'm09_fight': if (!f.m09_water || f.m09_calm) return; this.spawned.delete(RIOT); this.r.legends.set('m09_riot', 'fight'); this.set('m09_raisa_gone'); return;
    }
  }
  /** Голосуют все, кто в атриуме; ничью решает тот, кто поставил клапан; молчащих ждут полминуты */
  private count(late: boolean) {
    const here = this.on(1), wait = here.filter(p => !this.votes.has(p.id)); if (wait.length && !late) { this.m.say('Рычаг двери', `Голос учтён. Ждём: ${wait.map(p => p.name).join(', ')}.`); return; }
    const sum = new Map<End09, number>(); for (const v of this.votes.values()) sum.set(v, (sum.get(v) ?? 0) + 1); const top = Math.max(...sum.values()), best = [...sum].filter(([, n]) => n === top).map(([k]) => k), own = this.votes.get(this.fitter);
    this.votes.clear(); this.finish(own && best.includes(own) ? own : best[0]);
  }
  private finish(end: End09) {
    if (this.f.m09_done) return; this.r.legends.setMany({ m09_end: end, m09_day: this.r.worldDay }); this.queue = []; this.wait = 0; this.set('m09_done'); this.r.giveXp(1000, 'Дом, милый дом');
    this.r.reward(end === 'open' ? { caps: 250, stim: 2 } : end === 'close' ? { caps: 150, stim: 5 } : { caps: 400 }, 'Убежище 67'); for (const l of END_LINES[end]) this.say(...l);
    if (this.f.lisa) this.say('Лиза', end === 'open' ? 'Папа стоит на пороге и щурится. Подождите минуту. Просто постоим.' : end === 'close' ? 'Я дома была час. И всё равно пойду с вами.' : 'Я иду с вами только потому, что там, наверху, вода ещё нужна другим. Запомните.');
  }
  /** Доля хозяев: каждое утро после восьми */
  private share67() {
    if (!this.f.m09_take || this.r.worldTime < 8 * 60 || Number(this.w.m09_share_day ?? this.w.m09_day ?? 0) >= this.r.worldDay || !this.r.players.size) return;
    this.r.legends.set('m09_share_day', this.r.worldDay); this.r.reward({ caps: 40 }, 'Доля из Убежища 67'); this.m.say('Рация', 'Убежище 67, доля за сутки: сорок. Больше сказать нечего.');
  }

  spawn(slot: number, at: { x: number; z: number }): [number, number] | null {
    if (!this.f.m09_in || !in67(at.x)) return null; const d = (slot % 4) * 0.8 - 1.2, lv = lv67(at.x); return lv === 1 ? [d, 15.5] : lv === 2 ? [144 + d, 0] : [96 + d, 10];
  }
  foesLost() { this.spawned.clear(); }
}
