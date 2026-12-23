// «Живая вода» (M14, финал) на сервере: кто приехал к плотине, двор ГЭС, вентили, три части, голосование, пуск, скамья на гребне и долина после.
// Данные и тексты — packages/shared/src/legends/m14.ts. Зовёт Towns.ts. Провалить нельзя: погибший встаёт в лагере или у входа зала, сделанное остаётся.
import { BURST_WINDOW, DAM, END14, ENEMIES, ES, HALL13, ORDER14, PS, READ14, SOCKETS14, TAPS14, in13, type End14, type Interactable } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, YARD = 'm14_yard', HALL = 'm14_hall', QUIET = 25;
const near = (p: Player, [x, z]: readonly [number, number], r: number) => Math.hypot(p.s.x - x, p.s.z - z) < r;

export class M14 {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0; private clock = 0;
  private spawned = new Set<string>(); private quiet = QUIET; private lever: { k: number; t: number } | null = null; private votes = new Map<string, End14>(); private voteT = 0; private taker = '';
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(9, 1.4 + text.length / 15)]); }
  private get live() { return [...this.r.players.values()].filter(p => p.state !== PS.Dead); }
  private get hall() { return this.live.filter(p => in13(p.s.x)); }
  private get yard() { return this.live.filter(p => near(p, [DAM.x, DAM.z], 46)); }
  private foes(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private drop(tag: string) { this.r.enemies = this.r.enemies.filter(e => e.tag !== tag); }

  /** Опоры прошлого и концовка — булевыми флагами: по ним живут люди, точки и реплики */
  private mirror() {
    const f = this.f, w = this.w, v = this.r.vaults?.flags as Record<string, unknown> | undefined, end = String(w.m14_ending ?? ''), sun = String(w.m11_sun ?? '');
    const want: Record<string, boolean> = {
      m14_a_sun: ['swapped', 'rest'].includes(sun), m14_a_dark: sun === 'dark', m14_a_union: w.union_treaty === 'signed_all', m14_a_guard: w.m13_end === 'reform', m14_a_galh: !!f.m10_goes && !!f.m14_hall && !f.m14_done, m14_a_67: !!f.m09_open && !f.m14_done, m14_a_67h: !!f.m09_open && !!f.m14_hall && !f.m14_done,
      m14_a_vaults: !!f.v174_open || !!v?.v174_open || ['freed', 'jailed'].includes(String(v?.v163_outcome ?? '')), m14_can_gold: ['talked', 'paid'].includes(String(w.m14_syndicate ?? '')),
      ...Object.fromEntries((Object.keys(END14) as End14[]).map(k => [`m14_${k}`, end === k])),
    };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } return moved;
  }

  update() {
    if (!this.f.m13_done) return; this.clock += DT; this.wait -= DT; const f = this.f;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (this.lever && this.clock - this.lever.t > this.window()) { this.lever = null; this.share(); this.m.say('Вера', 'Первый клапан снова сорвало! Ещё раз, вместе!'); }
    if (this.votes.size && (this.voteT -= DT) <= 0) this.count(true);
    if (f.m14_part1 && !f.m14_ready2 && this.hall.length && (this.quiet -= DT) <= 0) { this.set('m14_ready2'); this.m.say('Вера', 'Прогрелся. Слышите, как ровно гудит? Теперь Регулятор.'); }
    if ((this.slow += DT) < 0.5) return; this.slow = 0;
    if (this.mirror()) this.m.sync(); this.fight(); this.wave(); this.kings();
  }

  // ——— двор ———
  private wake(tag: string, id: string, x: number, z: number, who: Player[]) { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.alert = 60; if (who[0]) e.target = who[0].id; return e; }
  private fight() {
    if (this.w.m14_syndicate !== 'fight' || this.f.m14_yard) return; const ps = this.yard; if (!ps.length) { if (this.spawned.size) { this.drop(YARD); this.spawned.clear(); } return; }
    const wave = (k: string, n: number, at: [number, number][]) => { this.spawned.add(k); n = Math.max(1, Math.round(n * this.r.scale()[1])); for (let i = 0; i < n; i++) this.wake(YARD, i % 3 === 1 ? 'synd_rifle' : 'synd_smg', at[i % at.length][0] + Math.floor(i / at.length) * 0.9, at[i % at.length][1], ps); };
    if (!this.spawned.has('w1')) { if (this.f.m14_a_heli) this.say('Крановщик Шуруп (рация)', 'Прикрываю сверху! Голову не поднимайте!'); wave('w1', Math.max(1, (this.f.m14_a_sun ? 2 : 4) - (this.f.m14_a_heli ? 2 : 0)), [[1429, -245.6], [1436.4, -241], [1440, -248], [1433.4, -247]]); if (this.f.m14_a_sun) this.say('Постовой Директора', 'Граждане нарушают режим завтрашнего дня. Двое задержаны до завтра.'); return; }
    if (this.foes(YARD).length) return;
    if (!this.spawned.has('w2') && !this.f.m14_a_union && !this.f.m14_flank) { wave('w2', 3, [[1417, -244.6], [1416, -242.6], [1415, -246]]); this.m.say('Вера', 'С запада! Они лезут через сетку!'); return; }
    if (this.f.m14_a_union) this.say('Шериф Колт', 'Западный лаз наш. Тут ещё трое лежат и думают о жизни.');
    this.r.legends.set('m14_syndicate', 'beaten'); this.r.giveXp(500, 'Двор ГЭС'); this.say('Казимир Безмен', 'Довольно! Мы уходим. Бумагу я, пожалуй, порву сам.'); this.set('m14_yard', 'm14_lom_gone');
  }

  // ——— зал ———
  private wave() {
    const f = this.f; if (!f.m14_part2 || f.m14_ready3) return; const ps = this.hall; if (!ps.length) { this.drop(HALL); this.spawned.delete('hall'); return; }
    if (this.w.m14_syndicate !== 'beaten' || f.m14_a_guard) {
      this.set('m14_ready3'); if (f.m14_a_guard) { this.say('Опекун', 'По нижней галерее шли люди с оружием. Я попросил дронов проводить их к выходу. Двести двенадцать и вы, я считаю.'); } else this.say('Казимир Безмен', 'Галерею мои держат, никто не войдёт. Инвестиция, понимаете?'); return;
    }
    if (!this.spawned.has('hall')) { this.spawned.add('hall'); this.m.say('Вера', 'Нижняя галерея! Они вернулись!'); const n = Math.max(2, Math.round(3 * this.r.scale()[1])); for (let i = 0; i < n; i++) this.wake(HALL, i % 3 === 2 ? 'synd_rifle' : 'synd_smg', HALL13.gallery[0] + (i % 3) * 0.9, HALL13.gallery[1] - Math.floor(i / 3) * 0.9, ps); return; }
    if (!this.foes(HALL).length) { this.r.giveXp(300, 'Зал удержан'); this.say('Вера', 'Тихо. Теперь Ядро. Осторожно, оно пугается резких движений.'); this.set('m14_ready3'); }
  }
  shot(p: Player) { if (in13(p.s.x) && this.f.m14_part1 && !this.f.m14_ready2 && this.quiet < QUIET - 1) { this.quiet = QUIET; this.m.say('Вера', 'Не стреляйте! Он сбился. Греем сначала.'); } }
  private window() { const k = this.hall.length > 1 ? 'duo' : 'solo'; return BURST_WINDOW[k] + (this.f.m09_open ? BURST_WINDOW.home[k] : 0); }
  private share() { this.r.legends.set('m14_lever', this.lever?.k ?? -1); }

  use(p: Player, it: Interactable): string | null {
    const id = it.id, f = this.f; if (it.npc) return null;
    if (id === 'm14_enter' && !f.m14_yard) return 'Ворота держит Синдикат';
    if (id.startsWith('m14_burst_') && this.lever?.k === +id.slice(10)) return 'Этот держат. Закройте второй';
    if (id.startsWith('m14_tap_') && this.tapped(p, id)) return 'На сегодня хватит. Колонка одна на всех';
    if (id.startsWith('m14_tap_') && f.m14_gold && (p.inv.caps ?? 0) < 5) return 'Фляга стоит пять крышек';
    if (it.hold <= 0) this.complete(p, id); else p.use = { id, t: 0, hold: it.hold, how: '' }; return '';
  }
  complete(p: Player, id: string) {
    const f = this.f; if (READ14[id]) { this.m.say(...READ14[id]); return; }
    if (id === 'm14_rear') { this.m.teleport(p, [1422, -244]); if (!f.m14_yard) { f.m14_flank = true; this.spawned.clear(); this.r.legends.set('m14_syndicate', 'fight'); this.m.say(p.name, 'Мы внутри. Резерву теперь не пройти.'); this.set('m14_lom_gone'); } return; }
    if (id === 'm14_enter') { this.m.teleport(p, HALL13.inside); if (!f.m14_hall) { this.set('m14_hall'); this.say('Вера', 'Машинный зал. Пыль, и ни одного следа. Они просто встали и ушли на обед.'); if (this.r.klod?.on) this.say('Клод', 'Я её уже видел. Во сне. То есть в журнале. Там она работала.'); } return; }
    if (id === 'm14_exit') { this.m.teleport(p, DAM.out); return; }
    if (id.startsWith('m14_valve_')) { this.valve(p, +id.slice(10)); return; }
    if (/^m14_part[123]$/.test(id)) { this.part(p, +id.slice(8)); return; }
    if (id.startsWith('m14_burst_')) { this.burst(p, +id.slice(10)); return; }
    if (id.startsWith('m14_tap_')) this.tap(p, id);
  }
  private valve(p: Player, k: number) {
    if (this.f.m14_valves) return; const n = Number(this.w.m14_valve_n ?? 0);
    if (ORDER14[n] !== k) { this.r.legends.set('m14_valve_n', 0); this.r.hurt(p, 12); this.r.fx.push({ k: 'deny', id: `m14_valve_${k}`, text: 'Пар! Не тот вентиль, давление сброшено' }); this.m.say('Вера', 'Назад! Смотрите на манометры: дрожит только один.'); return; }
    this.r.legends.set('m14_valve_n', n + 1); if (n < 2) { this.m.say(p.name, `Пошёл. ${n + 1} из 3.`); return; }
    this.r.giveXp(250, 'Водоводы открыты'); this.m.say('Вера', 'Вода в турбинах! Теперь части. Сначала Катализатор.'); this.set('m14_valves');
  }
  private part(p: Player, n: number) {
    const f = this.f; if (f[`m14_part${n}`]) return; this.r.giveXp(250, `ЖИВИЦА: часть ${n} из 3`);
    const item = SOCKETS14[n - 1].item; for (const q of this.r.players.values()) if (q.inv[item]) { this.r.take(q, item, 1); break; }
    if (n === 1) { this.quiet = this.f.m10_goes ? QUIET / 2 : QUIET; if (this.f.m10_goes) this.say('Галина Лучинская', 'Вполоборота влево. Вот. Теперь ему хватит и двенадцати секунд. Я его воспитывала.'); this.m.say('Вера', 'Встал как родной. Теперь тишина. Двадцать пять секунд, и ни одного выстрела.'); }
    if (n === 2) { this.spawned.delete('hall'); this.m.say('Вера', 'Регулятор держит поток. Стойте… Слышите? Внизу кто-то ходит.'); }
    if (n === 3) { this.taker = p.id; f.m14_burst = true; this.m.say('Вера', 'Есть! …Клапаны! Сорвало оба, в разных концах! Закрывайте вместе!'); }
    this.set(`m14_part${n}`);
  }
  private burst(p: Player, k: number) {
    if (this.f.m14_ready4) return;
    if (this.lever && this.lever.k !== k) { this.lever = null; this.share(); delete this.f.m14_burst; this.r.giveXp(400, 'Клапаны закрыты'); this.m.say('Вера', 'Держит. Всё держит. Подойдите к пульту, он спрашивает не меня.'); this.set('m14_ready4'); return; }
    this.lever = { k, t: this.clock }; this.share(); this.m.say(this.hall.length > 1 ? p.name : 'Вера', this.hall.length > 1 ? 'Мой закрыт! Давай второй!' : `Я держу первый! ${this.f.m09_open ? 'Петя, помогай! Полминуты' : 'Двадцать секунд'}, бегите ко второму!`);
  }

  // ——— разговоры ———
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f; if (!p) return; const vote = /^m14_v_(free|union|gold|guardian|kings)$/.exec(end);
    if (vote) { const v = vote[1] as End14; if (!f.m14_ready4 || f.m14_water || v === 'union' && !f.m14_a_union || v === 'gold' && !f.m14_can_gold || v === 'guardian' && !f.m13_deal) return; this.votes.set(p.id, v); if (this.votes.size === 1) this.voteT = 30; this.count(false); return; }
    switch (end) {
      case 'm14_camp': if (!f.m14_camp) this.set('m14_camp'); return;
      case 'm14_talked': case 'm14_paid': if (f.m14_yard) return; this.r.legends.set('m14_syndicate', end.slice(4)); this.r.giveXp(400, end === 'm14_talked' ? 'Уговорили Синдикат' : 'Откупились от Синдиката'); this.set('m14_yard', 'm14_lom_gone'); return;
      case 'm14_fight': if (f.m14_yard) return; this.spawned.clear(); this.r.legends.set('m14_syndicate', 'fight'); this.set('m14_lom_gone'); return;
      case 'm14_bench': this.finish(); return;
    }
  }
  /** Считаются голоса всех, кто в зале; ничью решает тот, кто поставил Ядро; молчащих ждут полминуты */
  private count(late: boolean) {
    const here = this.hall, wait = here.filter(p => !this.votes.has(p.id)); if (wait.length && !late) { this.m.say('Пульт ЖИВИЦЫ', `Голос учтён. Ждём: ${wait.map(p => p.name).join(', ')}.`); return; }
    const sum = new Map<End14, number>(); for (const v of this.votes.values()) sum.set(v, (sum.get(v) ?? 0) + 1); const top = Math.max(...sum.values()), best = [...sum].filter(([, n]) => n === top).map(([k]) => k), own = this.votes.get(this.taker);
    this.votes.clear(); this.launch(own && best.includes(own) ? own : best[0]);
  }
  private launch(end: End14) {
    if (this.f.m14_water) return; this.queue = []; this.wait = 0; this.r.legends.setMany({ m14_ending: end, m14_day: this.r.worldDay }); this.set('m14_water'); this.r.giveXp(1500, END14[end].name);
    this.say('Пульт ЖИВИЦЫ', 'ПУСК. ВРЕМЯ: 9:47. ВРЕМЯ: 9:48.'); this.say('Вера', 'Часы. Они пошли.'); this.say('Вера', '…Полдень, Галина Сергеевна.'); this.say('Вера', 'Я поднимусь на гребень. Приходите, когда надышитесь.');
  }
  private finish() {
    const f = this.f; if (!f.m14_water || f.m14_done) return; const end = this.w.m14_ending as End14;
    this.r.legends.setMany({ m14_done: true, m14_done_day: this.r.worldDay }); this.r.giveXp(5000, 'Живая вода'); this.r.reward({ caps: 1000, water: 5 }, 'Живая вода'); for (const p of this.r.players.values()) this.r.achievements?.unlock(p, 'noon');
    this.set('m14_done'); this.r.legends.scheduleIn('m14_radio', 0, 4 * 60, { setFlags: { m14_radio: true }, say: { who: 'Кривой Лёня', text: END14[end].radio } });
  }

  // ——— долина после ———
  private tapped(p: Player, id: string) { return Number(this.w[`${id}_${p.name}`] ?? 0) === this.r.worldDay + 1; }
  private tap(p: Player, id: string) {
    if (!this.f.m14_done || this.tapped(p, id)) return; this.r.legends.set(`${id}_${p.name}`, this.r.worldDay + 1); const at = TAPS14.find(t => t.id === id)!.at, f = this.f;
    if (f.m14_gold) this.r.take(p, 'caps', 5); this.r.give(p, { water: f.m14_union ? 2 : 3 }, `Колонка, ${at}`);
    this.m.say('Колонка', f.m14_guardian ? '«Не торопитесь. Маленькими глотками». Вода холодная и ничем не пахнет.' : f.m14_union ? 'Две фляги под расписку. Вода холодная и ничем не пахнет.' : f.m14_gold ? 'Пять крышек звякнули в ящик. Вода холодная и ничем не пахнет.' : 'Вода холодная и ничем не пахнет. Рядом кто-то моет сапоги. Просто так.');
  }
  /** Хозяева реки получают долю каждое утро */
  private kings() {
    if (!this.f.m14_done || !this.f.m14_kings || this.r.worldTime < 8 * 60 || Number(this.w.m14_share_day ?? this.w.m14_done_day ?? 0) >= this.r.worldDay || !this.r.players.size) return;
    this.r.legends.set('m14_share_day', this.r.worldDay); this.r.reward({ caps: 60 }, 'Доля хозяев реки'); this.m.say('Сборщик', 'Ваша доля за воду, хозяева. По шестьдесят. В очереди просили передать… нет, это я повторять не буду.');
  }

  spawn(slot: number, at: { x: number; z: number }): [number, number] | null {
    const d = (slot % 4) * 0.9 - 1.3; if (in13(at.x)) return [4302.6, d]; return this.f.m13_done && !this.f.m14_done && near({ s: at } as Player, [DAM.x, DAM.z], 60) ? [1429 + d, -217.6] : null;
  }
  foesLost() { this.spawned.clear(); }
}
