// «Опекун» (M13) и вся жизнь Убежища 12 на сервере: дверь на шесть кассет, правила Улицы и замечания, три пути к лифту, лаборатория, экзамен,
// Вера, довод и узлы, Ядро «Сад», голосование и три развязки, побочные дела жителей. Провалить нельзя: погибший встаёт у входа своего яруса.
// Данные и тексты — packages/shared/src/vaults/v12.ts и legends/m13.ts. Зовёт Towns.ts. Документ — docs/missions/m13-guardian.md
import { ENEMIES, ES, FINDS13, FOUND13, KLOD12, M13_DOOR, M13_TAPE12, PAIR_WINDOW, PS, READ12, SPRINT, STAMPS12, TAGS12, V12, WALK, in12, isBetween, pair13, room12, setV12, skillValue, tier12, type End13, type Interactable, type Node12 } from '@db/shared';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, STREET = 'v12_orderly', GARDEN = 'm13_guard';
/** Где нельзя шуметь: изнанка, бельевая и дом-декорация Опекуну не видны */
const WATCHED = new Set(['recept', 'street', 'shop', 'school', 'bar', 'post']);
type End = End13;
const END_LINES: Record<End, [string, string][]> = {
  off: [['Опекун', 'Спасибо, что соблюдали.'], ['Вера', 'Слышите? Ничего. Двести лет он не замолкал ни на минуту.'], ['Вера', 'Свет на Улице аварийный. Живых я выведу сама. Встретимся у плотины «Ясное», она выше по Медянке, на востоке.']],
  reform: [['Опекун', 'Борис Ладушкин, две тысячи сто двенадцатый. Нина Ладушкина, на день позже. Я буду читать до утра. Не ждите меня.'], ['Вера', 'Он плачет. Я не знаю, чем, но он плачет.'], ['Вера', 'Встретимся у плотины «Ясное», она выше по Медянке, на востоке. Дроны он обещал прислать.']],
  deal: [['Опекун', 'Договор записан. Я буду очень внимателен к долине. Ко всей.'], ['Вера', 'Вы уверены? Я сидела под его заботой две недели.'], ['Вера', 'Ладно. Вода важнее. Встретимся у плотины «Ясное», она выше по Медянке, на востоке.']],
};

export class M13 {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0;
  /** Замечания: сколько секунд подряд каждый бежит, держит ствол, гуляет ночью */
  private bad = new Map<string, { run: number; gun: number; late: number; since: number }>(); private calm = 0;
  private spawned = new Set<string>(); private heard = new Set<string>(); private hour = '';
  private lever: { k: Node12; t: number; by: string } | null = null; private clock = 0;
  private holder = ''; private votes = new Map<string, End>(); private voteT = 0; private taker = '';
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(9, 1.4 + text.length / 15)]); }
  private now(who: string, text: string) { this.queue = []; this.m.say(who, text); this.wait = Math.min(9, 1.4 + text.length / 15); }
  private inside() { return [...this.r.players.values()].filter(p => in12(p.s.x) && p.state !== PS.Dead); }
  private on(t: number) { return this.inside().filter(p => p.state === PS.Ok && tier12(p.s.x) === t); }
  private foes(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private get strikes() { return Number(this.w.v12_strikes ?? 0); }
  /** Регулятор стоит на стойке, пока рядом человек; одному его держит Вера */
  get regHeld() { const p = this.r.players.get(this.holder); return !!p && p.state === PS.Ok && Math.hypot(p.s.x - 4193, p.s.z) < 1.9; }
  private get alone() { return this.on(3).length < 2; }

  /** Булевы зеркала: по ним живут двери, точки и реплики */
  private mirror() {
    const f = this.f, w = this.w, v = this.r.vaults?.flags as Record<string, unknown> | undefined, end = String(w.m13_end ?? '');
    const want: Record<string, boolean> = {
      m13_off: end === 'off', m13_reform: end === 'reform', m13_deal: end === 'deal', m13_klod: !!this.r.klod?.on, v12_tags_all: TAGS12.every((_, i) => f[`v12_tag${i}`]),
      m13_can_reform: FINDS13.every(k => f[k]) && !!f.v12_tact_done && !!f.v12_tags_done, m13_argued: ['174', '156', '163', '10', 'tosya'].some(k => f[`m13_arg_${k}`]),
      m13_arg_can156: ['open', 'ksenia'].includes(String(v?.v156_door ?? '')), m13_arg_can163: ['freed', 'jailed'].includes(String(v?.v163_outcome ?? '')),
    };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; }
    setV12(f); return moved;
  }

  update() {
    this.clock += DT; this.wait -= DT;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (this.lever && this.clock - this.lever.t > this.window()) { this.lever = null; this.share(); this.m.say('Опекун', 'Щит на месте. Пожалуйста, не ушибитесь о рубильник.'); }
    if (this.holder && !this.regHeld) { this.holder = ''; this.share(); if (!this.f.m13_core) this.m.say('Вера', 'Регулятор отпустили! Ядро пошло греться. Держите стойку!'); }
    if (this.votes.size && (this.voteT -= DT) <= 0) this.count(true);
    if ((this.slow += DT) < 0.5) return; this.slow = 0;
    if (this.mirror()) this.m.sync();
    const ps = this.inside(); if (!ps.length) { this.bad.clear(); if (this.r.enemies.some(e => e.tag === STREET || e.tag === GARDEN)) this.r.enemies = this.r.enemies.filter(e => e.tag !== STREET && e.tag !== GARDEN); this.spawned.clear(); return; }
    this.rules(); this.klod(ps); this.day(); this.alarm(); this.garden();
  }

  // ——— правила Улицы ———
  private rules() {
    const f = this.f; this.calm = Math.max(0, this.calm - 0.5); if (f.v12_alarm || f.m13_done) return;
    for (const p of this.on(1)) {
      const b = this.bad.get(p.id) ?? this.bad.set(p.id, { run: 0, gun: 0, late: 0, since: this.clock }).get(p.id)!, room = room12(p.s.x, p.s.z)?.id ?? '';
      if (!WATCHED.has(room) || this.clock - b.since < 12) { b.run = b.gun = b.late = 0; continue; }   // первые секунды — осмотреться и убрать ствол
      b.run = Math.hypot(p.s.vx, p.s.vz) > (WALK + SPRINT) / 2 ? b.run + 0.5 : 0; b.gun = p.weapon && !p.holstered ? b.gun + 0.5 : 0;
      b.late = room === 'street' && isBetween(this.r.worldTime, ...V12.curfew) ? b.late + 0.5 : 0;
      if (this.calm > 0) continue;
      if (b.run >= 1.5) { b.run = 0; this.remark(p, 'у нас не бегают. Вы торопитесь? Куда?'); } else if (b.gun >= 6) { b.gun = 0; this.remark(p, 'уберите, пожалуйста, оружие. Дети смотрят.'); } else if (b.late >= 14) { b.late = 0; this.remark(p, 'уже отбой. Зайдите под любую крышу, вам везде рады.'); }
    }
  }
  private remark(p: Player, why: string) {
    const n = this.strikes + 1; this.r.legends.set('v12_strikes', n); this.calm = 8;
    this.now('Опекун', n >= 3 ? `${p.name}, это третье замечание. Мне очень жаль. Сейчас о вас позаботятся.` : `Замечание ${n === 1 ? 'первое' : 'второе'}. ${p.name}, ${why}`);
    if (n >= 3) this.raise(); else this.r.saveAll();
  }
  /** Выстрел на Улице — тревога сразу */
  shot(p: Player) {
    if (!in12(p.s.x) || tier12(p.s.x) !== 1 || this.f.v12_alarm || this.f.m13_done || !WATCHED.has(room12(p.s.x, p.s.z)?.id ?? '')) return;
    this.now('Опекун', 'Выстрел. На Улице Счастья. Граждане, пройдите в дома. Санитары, прошу вас.'); this.raise();
  }
  private raise() { if (this.f.v12_alarm) return; this.r.legends.set('v12_strikes', 3); this.spawned.delete('street'); this.set('v12_alarm'); }
  /** Санитары выходят из клиники; побеждены — с последнего снимают ключ от лифтовой */
  private alarm() {
    const f = this.f; if (!f.v12_alarm || f.m13_lift || f.m13_done || !this.on(1).length) return;
    if (!this.spawned.has('street')) {
      this.spawned.add('street'); const n = Math.max(2, Math.round(3 * this.r.scale()[1]));
      for (let i = 0; i < n; i++) this.guard(STREET, 4055 + (i % 3 - 1) * 1.6, 10.6 - Math.floor(i / 3) * 1.6); return;
    }
    if (!this.foes(STREET).length) { this.r.giveXp(200, 'Санитары улеглись сами'); this.now('Улица Счастья', 'У старшего санитара на поясе ключ с жёлтой полосой. Лифтовая открыта.'); this.lift('force'); }
  }
  private guard(tag: string, x: number, z: number, id = 'orderly') { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.alert = 60; const t = this.inside()[0]; if (t) e.target = t.id; return e; }
  private lift(way: 'guest' | 'back' | 'force') { if (this.f.m13_lift) return; this.r.legends.set('m13_way', way); this.set('m13_lift'); }

  // ——— распорядок и голоса ———
  private day() {
    const t = this.r.worldTime, f = this.f; if (!this.on(1).length || f.v12_alarm) return;
    const h = isBetween(t, '06:50', '07:20') ? 'gym' : isBetween(t, '19:00', '19:40') ? 'waltz' : isBetween(t, '22:00', '22:20') ? 'night' : ''; if (!h) { this.hour = ''; return; } if (this.hour === h) return; this.hour = h;
    if (f.m13_off) return;
    if (h === 'gym') this.say('Громкоговоритель', f.m13_reform ? 'Доброе утро. Зарядка по желанию. Я узнал, что бывает желание.' : 'Доброе утро, Улица Счастья! Ноги на ширине плеч. Улыбка на ширине лица. И раз!');
    if (h === 'night') this.say('Громкоговоритель', f.m13_reform ? 'Десять вечера. Ложитесь, когда устанете.' : 'Десять часов. Отбой. Небо выключится через минуту. Спасибо за ещё один прекрасный день.');
    if (h === 'waltz') {
      if (f.v12_tact_done) { this.say('Аполлон Ветошкин', 'Такт сто тринадцатый! Дальше… дальше сами!'); if (!f.v12_waltz_heard) { this.set('v12_waltz_heard'); this.r.giveXp(150, 'Вальс до конца'); } this.say('Тося', 'Галочка, танцуй! Там новое! Я не знаю, что там дальше!'); }
      else this.say('Аполлон Ветошкин', 'Такт сто двенадцатый… Благодарю. Концерт окончен. Кажется.');
    }
  }
  private klod(ps: Player[]) {
    if (!this.r.klod?.on) return; const room = room12(ps[0].s.x, ps[0].s.z)?.id ?? '', k = room === 'lock' ? 'lock' : room === 'street' ? 'street' : room === 'garden' ? 'garden' : '';
    if (k && !this.f.m13_done) this.klodSay(k);
  }
  private klodSay(k: string) { const body = this.r.klod; if (!body?.on || this.heard.has(k) || this.f[`v12_klod_${k}`]) return; this.heard.add(k); this.f[`v12_klod_${k}`] = true; this.say('Клод', KLOD12[k]); }

  // ——— Сад: санитары и дроны чередуются с узлами ———
  private garden() {
    const f = this.f; if (!f.m13_nodes || f.m13_open || !this.on(3).length) return;
    const second = !!(f.m13_off_a && f.m13_off_d), k = second ? 'drones' : 'guards'; if (this.spawned.has(k)) return; this.spawned.add(k);
    const n = Math.max(1, Math.round((second ? 2 : 2 + (this.w.m13_way === 'back' ? 1 : 0)) * this.r.scale()[1]));
    const at: [number, number][] = second ? [[4212, -2], [4212, 2], [4211, -6], [4211, 6]] : [[4211, 0], [4207, -13], [4207, 13], [4212, 5], [4212, -5]];
    for (let i = 0; i < n; i++) this.guard(GARDEN, ...at[i % at.length], second ? 'drone' : 'orderly');
    this.say('Опекун', second ? 'Санитары устали. Садовые дроны, проводите гостей. Не заденьте розы.' : 'Осторожно, пожалуйста. Под ногами люди.');
  }
  private window() { return this.alone ? PAIR_WINDOW.solo : PAIR_WINDOW.duo; }
  private pull(p: Player, k: Node12) {
    const f = this.f, pair = pair13(f); if (!pair.includes(k)) { this.r.fx.push({ k: 'deny', id: `m13_node_${k}`, text: 'Этот узел спит. Сейчас горит другая пара, она стоит наискосок' }); return; }
    const other = pair.find(q => q !== k);
    if (!other) { this.off(k); return; }   // напарника узла Опекун отпустил сам
    if (this.lever && this.lever.k === other && this.clock - this.lever.t <= this.window()) { this.lever = null; this.off(k, other); return; }
    if (this.lever?.k === k) return;
    this.lever = { k, t: this.clock, by: p.id }; this.share();
    this.m.say(this.alone ? 'Вера' : p.name, this.alone ? 'Держу его с пульта! Четырнадцать секунд, бегите ко второму, наискосок!' : 'Мой опущен! Давай второй, сразу!');
  }
  private off(...ks: Node12[]) {
    this.set(...ks.map(k => `m13_off_${k}`)); this.share(); this.r.giveXp(150, 'Узел Опекуна'); this.r.fx.push({ k: 'used', id: `m13_node_${ks[0]}`, by: '', how: '' });
    if (pair13(this.f).length) this.say('Опекун', 'Я перестал слышать школу. Там был урок. Пожалуйста, не надо дальше.');
    else { for (const e of this.foes(GARDEN)) this.r.enemies = this.r.enemies.filter(o => o !== e); this.set('m13_open'); this.now('Вера', 'Щиты упали! Регулятор на стойку, и держать. Второй к Ядру!'); }
  }
  /** Клиент рисует рубильник и стойку по этим флагам */
  private share() { this.r.legends.setMany({ m13_lever: this.lever?.k ?? '', m13_reg: this.regHeld }); }

  // ——— точки ———
  use(p: Player, it: Interactable): string | null {
    const f = this.f, id = it.id; if (it.npc) return null;
    const hold = () => { if (it.hold <= 0) { this.complete(p, id); return ''; } p.use = { id, t: 0, hold: it.hold, how: '' }; return ''; };
    if (id === 'm13_pad' && !(f.m08_code_ready || this.w.m08_vault12_code)) return 'Плита ждёт шесть кассет Веры Сомовой';
    if (id === 'v12_lift_door') { if (f.v12_alarm) return 'Карточка не работает: на Улице тревога'; const n = STAMPS12.filter(k => f[k]).length; if (n < 3) return `Нужны три штампа в карточке гостя. Есть ${n}`; }
    if (id === 'v12_grate' && !f.v12_philip_open && (p.profile.stats['СИЛ'] ?? 5) < 7 && !this.on(1).some(q => q !== p && Math.hypot(q.s.x - it.x, q.s.z - it.z) < 3)) return 'Туго. Нужна СИЛ 7, напарник рядом или монтировка Филиппа';
    if (id === 'v12_camera' && !this.strikes) return 'Замечаний нет. Но улыбка вам идёт';
    if (id === 'v12_camera' && f.v12_alarm) return 'Камера мигает красным. Сначала Зебров';
    if (id === 'v12_linen_door') return null;   // обычный замок
    if (id === 'm13_reg' || id === 'm13_take') { if (!f.m11_regulator) return 'Без Регулятора потока Ядро пойдёт в разгон'; if (id === 'm13_reg' && this.regHeld) return 'Регулятор уже держат'; if (id === 'm13_take' && !this.regHeld && !this.alone) return 'Пусть напарник держит Регулятор на стойке'; }
    if (id.startsWith('m13_node_') && !f.m13_nodes) return 'Узел закрыт щитом';
    return hold();
  }
  complete(p: Player, id: string) {
    const f = this.f, go = (at: [number, number]) => this.m.teleport(p, at);
    if (READ12[id] && !id.startsWith('m13_f')) { this.m.say(...READ12[id]); if (id === 'v12_spares' && !f.v12_saw_spares) this.set('v12_saw_spares'); if (id === 'v12_sheet' || id === 'v12_faces') this.first(id, 25, 'Любопытство'); return; }
    if (FOUND13[id]) { if (f[id]) return; const [who, text, xp] = FOUND13[id]; this.now(who, text); this.set(id); this.r.giveXp(80, xp); if (id === 'm13_f_zero') this.klodSay('zero');
      if (FINDS13.filter(k => f[k]).length === 3) this.say('Опекун', 'Вы много прочли. Зайдите ко мне в экзаменационную, в конце коридора. Без спешки.'); return; }
    if (id.startsWith('m13_node_')) { this.pull(p, id.slice(9) as Node12); return; }
    if (id.startsWith('v12_tag')) { const i = +id.slice(7), t = TAGS12[i]; if (!t || f[id]) return; this.set(id); const n = TAGS12.filter((_, k) => f[`v12_tag${k}`]).length; this.m.say(`Бирка: ${t.name}`, `«${t.line}». Бирок: ${n} из ${TAGS12.length}.`); this.r.giveXp(20, 'Бирка'); return; }
    switch (id) {
      case 'm13_pad': if (f.m13_door) return; this.queue = []; for (const l of M13_DOOR) this.say(...l); this.wait = 0; this.set('m13_door'); this.r.giveXp(300, 'Убежище 12'); return;
      case 'v12_enter': go(V12.inside); if (!f.v12_seen) { this.set('v12_seen'); this.now('Опекун', 'Добро пожаловать домой, дорогие гости. У нас четыре правила. Не бегайте. Уберите оружие. Не шумите. После десяти вечера будьте под крышей.'); this.say('Опекун', 'Сестра Забота ждёт вас в приёмной. Я так рад, что вы наконец внутри.'); } return;
      case 'v12_exit': go(V12.surfaceOut); return;
      case 'v12_guns': for (const q of this.on(1)) if (q.weapon && !q.holstered && Math.hypot(q.s.x - 4027.4, q.s.z + 6.6) < 4) this.r.putAway(q.id); this.m.say('Шкаф для оружия', 'Стволы в чехлах. На дверце детский рисунок: пистолет с цветком в дуле.'); return;
      case 'v12_linen_door': this.set('v12_linen'); this.m.say(p.name, 'Открыто. Пахнет новой пластмассой.'); this.r.giveXp(50, 'Дверь «Бельё»'); return;
      case 'v12_camera': this.r.legends.set('v12_strikes', Math.max(0, this.strikes - 1)); this.m.say('Опекун', this.strikes ? 'Прекрасно. Осталось ещё одно замечание. Улыбнитесь ещё раз, не стесняйтесь.' : 'Чудесная улыбка. Замечание снято. Я сохраню снимок.'); this.r.saveAll(); return;
      case 'v12_marks': this.m.say('Зарубки', '«Тося: 5 лет, 6, 7, 8, 9». Каждая выше прошлой. Рядом вторая колонка: «Галочка: 9, 9, 9, 9, 9».'); if (!f.v12_saw_marks) { this.set('v12_saw_marks'); this.r.giveXp(60, 'Зарубки на косяке'); } return;
      case 'v12_letter': this.set('v12_letter'); this.m.say('Письмо', '«Зоечка, поднимайся наверх, я жду у лифта. Не бойся». Бумага протёрта на сгибах до дыр.'); return;
      case 'v12_mailbox': this.set('v12_posted', 'v12_st_post'); this.stamp('Зоя Конвертова'); return;
      case 'v12_crate': this.set('v12_crate'); this.m.say(p.name, 'Он ничего не весит. Там даже не булькает.'); return;
      case 'v12_crate_put': this.set('v12_crated', 'v12_st_bar'); this.stamp('Лидия Незабудова'); return;
      case 'v12_grate': this.now('Служебный ход', 'Решётка отогнута. За ней лифтовая, и там никого.'); this.lift('back'); this.r.giveXp(150, 'Изнанка Улицы'); return;
      case 'v12_repin_door': this.set('v12_repin_back'); return;
      case 'v12_lift_door': this.now('Опекун', 'Три штампа! Вы образцовые гости. Лифт ваш. Пожалуйста, не бегите по лестнице. Лестницы нет.'); this.lift('guest'); this.r.giveXp(150, 'Образцовые гости'); return;
      case 'v12_down': go(V12.lift2); this.first('lab', 0, '', ['Опекун', 'Лаборатория. Здесь немного не убрано. Я обычно не показываю её гостям.']); return;
      case 'v12_up': go(V12.lift1); return; case 'v12_down3': go(V12.lift3); this.first('tier3', 0, '', ['Опекун', 'Третий ярус. Говорите, пожалуйста, тише. Здесь отдыхают.']); return; case 'v12_up2': go(V12.lift2down); return;
      case 'v12_page': this.set('v12_page'); this.r.give(p, { v12_waltz: 1 }, 'архив лент'); this.m.say('Футляр «Ветошкин А. П.»', 'Поверх катушки лежит листок. Две строчки нот карандашом и приписка: «Дальше сами».'); return;
      case 'm13_cell': this.set('m13_cell'); this.m.say('Камера', 'Замок щёлкнул. Из щели бьёт свет, ровный, как в операционной.'); return;
      case 'm13_reg': this.holder = p.id; this.share(); this.m.say(p.name, 'Держу Регулятор. Он гудит в ладони. Бери Ядро!'); return;
      case 'm13_take': this.take(p); return;
    }
  }
  private first(k: string, xp: number, why: string, line?: [string, string]) { const key = `v12_first_${k}`; if (this.f[key]) return; this.set(key); if (xp) this.r.giveXp(xp, why); if (line) this.now(...line); }
  private stamp(who: string) { const n = STAMPS12.filter(k => this.f[k]).length; this.r.giveXp(80, 'Доброе дело на Улице'); this.now(who, n >= 3 ? 'Третий штамп! Вас ждут в лифтовой, на северной стороне, дверь с жёлтой полосой.' : `Штамп! В карточке их ${n} из 3.`); }
  private take(p: Player) {
    if (this.f.m13_core) return; this.taker = p.id; this.r.give(p, { core_garden: 1 }, 'Убежище 12'); this.set('m13_core'); this.r.legends.set('m13_core', true); this.r.giveXp(500, 'Ядро «Сад»'); this.holder = ''; this.share();
    this.now('Вера', 'Есть. Оно тёплое, как хлеб. Слышите? Сад вздохнул и дышит дальше сам.'); this.say('Опекун', 'Я… Подождите. Подойдите к пульту. Решите вслух. Я хочу хотя бы услышать.'); this.klodSay('garden');
  }

  // ——— разговоры ———
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f; if (!p) return; const arg = /^m13_arg_(174|156|163|10|tosya)$/.exec(end), vote = /^m13_v_(off|reform|deal)$/.exec(end);
    if (arg) {
      if (f[end] || f.m13_nodes) return; const free = (['a', 'b'] as Node12[]).filter(k => !f[`m13_off_${k}`]); this.set(end, ...(free.length ? [`m13_off_${free[0]}`] : [])); this.r.giveXp(200, 'Довод живых');
      if (free.length === 1) this.say('Вера', 'Два узла погасли сами! Больше он не уступит. Рубильники.'); return;
    }
    if (vote) { if (!f.m13_core || f.m13_done) return; if (vote[1] === 'reform' && !(f.m13_can_reform || f.m13_klod || skillValue(p.profile, 'Наука') >= 80)) return; this.votes.set(p.id, vote[1] as End); if (this.votes.size === 1) this.voteT = 30; this.count(false); return; }
    switch (end) {
      case 'v12_guest': if (!f.v12_guest) { for (const q of this.r.players.values()) this.r.give(q, { v12_card: 1 }, 'Сестра Забота'); this.set('v12_guest'); } return;
      case 'v12_philip_open': if (!f.v12_philip_open) { this.set('v12_philip_open', 'v12_real_philip', 'v12_repin_back'); this.r.giveXp(120, 'Филипп настоящий'); } return;
      case 'v12_real_tosya': if (!f.v12_real_tosya) { this.set('v12_real_tosya'); this.r.giveXp(120, 'Тося настоящая'); } return;
      case 'v12_lidia_truth': case 'v12_lidia_quiet': if (!f.v12_real_lidia) { this.set('v12_real_lidia', ...(end === 'v12_lidia_truth' ? ['v12_lidia_knows'] : [])); this.r.giveXp(120, 'Лидия настоящая'); } return;
      case 'v12_job_bar': case 'v12_job_post': if (!f[end]) this.set(end); return;
      case 'v12_st_school': if (!f.v12_st_school) { this.set('v12_st_school'); this.stamp('Роза Марковна'); } return;
      case 'v12_sorry': if (f.v12_alarm) { delete f.v12_alarm; this.r.legends.set('v12_strikes', 0); this.r.enemies = this.r.enemies.filter(e => e.tag !== STREET); this.spawned.delete('street'); this.bad.clear(); this.set('v12_apologized'); } return;
      case 'v12_tact': if (!f.v12_tact) this.set('v12_tact'); return;
      case 'v12_tact_done': { const h = [...this.r.players.values()].find(q => q.inv.v12_waltz); if (h) this.r.take(h, 'v12_waltz', 1); if (!f.v12_tact_done) { this.set('v12_tact_done'); this.r.giveXp(300, 'Последний такт'); for (const q of this.r.players.values()) this.r.give(q, { caps: 120 }, 'Аполлон Ветошкин'); } return; }
      case 'v12_tags_ask': if (!f.v12_tags_ask) this.set('v12_tags_ask'); return;
      case 'v12_tags_done': if (!f.v12_tags_done) { this.set('v12_tags_done'); this.r.giveXp(400, 'Двенадцать имён'); for (const q of this.r.players.values()) this.r.give(q, { honey: 1, caps: 150 }, 'Семён Грядкин'); } return;
      case 'm13_exam': if (!f.m13_exam) { this.set('m13_exam'); this.r.giveXp(200, 'Экзамен Опекуна'); } return;
      case 'm13_vera': if (!f.m13_vera) { this.r.give(p, { vera_tape12: 1 }, 'Вера Сомова'); this.set('m13_vera'); this.r.giveXp(400, 'Вера найдена'); this.queue = []; for (const l of M13_TAPE12) this.say(...l); } return;
      case 'm13_nodes': if (!f.m13_nodes) { this.spawned.delete('guards'); this.spawned.delete('drones'); this.set('m13_nodes'); if (!pair13(f).length) this.set('m13_open'); } return;
    }
  }

  // ——— развязка ———
  /** Голосуют все, кто в Саду; ничью решает тот, кто вынул Ядро. Не ответили за полминуты — решают ответившие */
  private count(late: boolean) {
    const here = this.on(3), all = here.every(p => this.votes.has(p.id)); if (!all && !late) { this.m.say('Пульт', `Голос учтён. Ждём остальных: ${here.filter(p => !this.votes.has(p.id)).map(p => p.name).join(', ')}.`); return; }
    const sum = new Map<End, number>(); for (const v of this.votes.values()) sum.set(v, (sum.get(v) ?? 0) + 1); const top = Math.max(...sum.values()), best = [...sum].filter(([, n]) => n === top).map(([k]) => k), own = this.votes.get(this.taker);
    this.votes.clear(); this.finish(own && best.includes(own) ? own : best[0]);
  }
  private finish(end: End) {
    const f = this.f; if (f.m13_done) return; this.r.legends.setMany({ m13_end: end, m13_done: true, m13_end_day: this.r.worldDay }); this.queue = [];
    delete f.v12_alarm; this.set('m13_done'); this.r.giveXp(3000, 'Опекун'); for (const p of this.r.players.values()) this.r.give(p, { caps: 400, stim: 3 }, 'Убежище 12');
    for (const l of END_LINES[end]) this.say(...l); this.klodSay(end);
    if (end === 'off') {
      this.set('v12_left'); const found = f.v12_real_philip || f.v12_real_tosya || f.v12_real_lidia;
      if (found) this.r.legends.set('v12_ford', true); else this.r.legends.scheduleIn('v12_out', 1, 0, { setFlags: { v12_ford: true }, say: { who: 'Кривой Лёня', text: 'В Брод пришли трое. Старик, женщина и девочка. Девочка полчаса гладила дождевую бочку. Говорят, сами вышли, в темноте.' } });
    }
    this.r.saveAll();
  }

  /** Погиб — встаёт у входа своего яруса, сделанное остаётся */
  spawn(slot: number, at: { x: number; z: number }): [number, number] | null {
    if (!in12(at.x)) return null; const t = tier12(at.x), d = (slot % 4) * 0.8 - 1.2;
    return t === 1 ? [4016.4, d] : t === 2 ? [4123, d * 0.7] : [4174.4, d];
  }
  /** Враги исчезли не победой: волна придёт заново */
  foesLost() { this.spawned.clear(); }
  onKilled(_e: Enemy) { /* счёт санитаров ведёт alarm() */ }
}
