// «Постояльцы «Зенита»» (M10) на сервере: звонок, портье, оборона подвала в три волны, вентиль Синдиката, номер 404 и танец, расплата и жизнь после.
// Данные и тексты — packages/shared/src/legends/m10.ts. Зовёт Towns.ts. Провалить нельзя: погибший встаёт на своём этаже, заваренное остаётся.
import { BREAK10, DANCE10, ENEMIES, ES, HOTEL, M10_CALL, PS, READ10, WAVES10, ZENIT, in14, part14, type Interactable } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, CELLAR = 'm10_ghoul', SYN = 'm10_syn', CALL_WAIT = 60, BED = { good: 20, rude: 40 };
export class M10Quest {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0; private callT = 0; private rest = 0; private live = false; private synOn = false; private dance = new Map<string, number>();
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(9, 1.4 + text.length / 15)]); }
  private get inside() { return [...this.r.players.values()].filter(p => in14(p.s.x) && p.state !== PS.Dead); }
  private on(k: number) { return this.inside.filter(p => part14(p.s.x) === k); }
  private get yard() { return [...this.r.players.values()].filter(p => p.state !== PS.Dead && Math.hypot(p.s.x - ZENIT.valve[0], p.s.z - ZENIT.valve[1]) < 45); }
  private foes(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private drop(tag: string) { this.r.enemies = this.r.enemies.filter(e => e.tag !== tag); }
  private wake(tag: string, id: string, x: number, z: number, who: Player[]) { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.alert = 60; if (who[0]) e.target = who[0].id; }
  /** Скарлетт в долгу после мирного исхода M11; Галина уезжает, когда отряд добрался до плотины */
  private mirror() {
    const f = this.f, want: Record<string, boolean> = { m10_peace: ['swapped', 'rest'].includes(String(this.w.m11_sun ?? '')), m10_tank: !!f.m10_reg, m10_g_left: !!f.m10_goes && !!f.m13_done, m14_a_gal: !!f.m10_goes && !f.m14_done };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } return moved;
  }

  update() {
    const f = this.f; if (!f.m10_call && !(f.m09_done && f.m11_bye && f.m07_done && !f.m10_done)) return; this.wait -= DT;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (!f.m10_call) { if ((this.callT += DT) >= CALL_WAIT && this.r.players.size) { for (const l of M10_CALL) this.say(...l); this.set('m10_call'); } return; }
    this.waltz(); if ((this.slow += DT) < 0.5) return; this.slow = 0; if (this.mirror()) this.m.sync(); this.cellar(); this.syn();
  }

  // ——— подвал ———
  private cellar() {
    const f = this.f; if (!f.m10_waves || f.m10_waves_done) return; const ps = this.on(3); if (!ps.length) { if (this.live) { this.drop(CELLAR); this.live = false; this.rest = 5; } return; }
    const n = Number(this.w.m10_wave ?? 0);
    if (!this.live) { if ((this.rest -= 0.5) > 0) return; this.live = true; this.spawnWave(Math.max(0, n - 1), ps); return; }
    if (this.foes(CELLAR).length) return; this.live = false; this.r.giveXp(100, `Подвал: волна ${n} из ${WAVES10.length}`);
    if (n >= WAVES10.length) { this.say('Филипп (по трубе)', 'Кажется, всё. Там внизу кто-то остался. Он… он говорит «чего изволите».'); this.set('m10_waves_done'); return; }
    this.rest = BREAK10; this.r.legends.set('m10_wave', n + 1); this.m.say('Филипп (по трубе)', n === 1 ? 'Ушли за подкреплением. Успеете заварить решётку!' : 'Последняя смена, судя по топоту. Держитесь!'); this.m.sync();
  }
  /** Третья волна — с тяжёлым: он вышибает из-за спин. Заваренные решётки убавляют гулей */
  private spawnWave(i: number, ps: Player[]) {
    const open = HOTEL.grates.filter((_, k) => k === 2 || !this.f[`m10_welded${k}`]), n = Math.max(2, Math.round(WAVES10[i] * (open.length + 1) / 4 * this.r.scale()[1]));
    for (let k = 0; k < n; k++) { const [x, z] = open[k % open.length], j = Math.floor(k / open.length) * 1.1; this.wake(CELLAR, 'ghoul', x === 4491.2 ? x - 0.6 : x + j - 1, x === 4491.2 ? z + j - 1 : z * 0.93, ps); }
  }
  // ——— вентиль ———
  private syn() {
    if (this.w.m10_syn !== 'fight' || this.f.m10_water || this.w.m10_syn_won) return; const ps = this.yard; if (!ps.length) { if (this.synOn) { this.drop(SYN); this.synOn = false; } return; }
    if (!this.synOn) { this.synOn = true; const n = Math.max(3, Math.round(3 * this.r.scale()[1])); for (let i = 0; i < n; i++) this.wake(SYN, i % 3 === 1 ? 'synd_rifle' : 'synd_smg', 1322 + (i % 4) * 2.2, 393 + Math.floor(i / 4) * 1.6, ps); return; }
    if (this.foes(SYN).length) return; this.r.legends.setMany({ m10_syn_won: true, m10_syn: 'beaten' }); this.r.giveXp(300, 'Вентиль отбит'); this.m.say('Филипп', 'Я видел из окна. Записал как «ремонт отменён».'); this.set('m10_syn_gone');
  }
  // ——— танец ———
  private waltz() {
    if (this.f.m10_danced || !this.dance.size) return;
    for (const [id, t] of this.dance) {
      const p = this.r.players.get(id); if (!p || p.state !== PS.Ok || Math.hypot(p.s.x - HOTEL.galina[0], p.s.z - HOTEL.galina[1]) > 3) { this.dance.delete(id); this.m.say('Галина Лучинская', 'Куда? Вальс не закончился. Я заметила.'); continue; }
      if (t + DT < DANCE10) { this.dance.set(id, t + DT); continue; }
      this.dance.clear(); this.r.emotes.stop(id); this.r.giveXp(300, 'Последний танец'); this.set('m10_danced');
      this.say('Плёнка № 8', '«Лучинская, рабочая запись. Катализатор любит тишину. Регулятор любит порядок. Ядро любит, когда с ним разговаривают. Аркаша, убери руки от микрофона».'); return;
    }
  }

  // ——— точки ———
  use(p: Player, it: Interactable): string | null {
    const id = it.id, f = this.f; if (it.npc) return null;
    if (id === 'm10_sleep' && (p.inv.caps ?? 0) < this.bed) return `Номер стоит ${this.bed} крышек за ночь`;
    if (id.startsWith('m10_weld_') && this.foes(CELLAR).some(e => Math.hypot(e.x - it.x, e.z - it.z) < 3)) return 'Они уже здесь. Сначала отбейтесь';
    if (it.hold <= 0) this.complete(p, id); else p.use = { id, t: 0, hold: it.hold, how: '' }; return '';
  }
  private get bed() { return this.f.m10_rude ? BED.rude : BED.good; }
  complete(p: Player, id: string) {
    const f = this.f, go: Record<string, [number, number]> = { m10_enter: HOTEL.inside, m10_exit: ZENIT.out, m10_l_up: HOTEL.lift4, m10_l_down: [4420.6, -5.6], m10_l_cellar: HOTEL.lift0, m10_l_back: [4417.6, -5.6], m10_in404: HOTEL.inside404, m10_out404: [4456, 0.6] };
    if (READ10[id]) { this.m.say(...READ10[id]); return; }
    if (go[id]) { this.m.teleport(p, [...go[id]] as [number, number]); if (id === 'm10_enter' && !f.m10_seen) { this.set('m10_seen'); this.r.giveXp(100, 'Отель «Зенит»'); if (this.r.klod?.on) this.say('Клод', 'Люстра чистая. Двести лет, и чистая люстра. Я хочу здесь работать.'); } return; }
    if (id.startsWith('m10_weld_')) { const k = `m10_welded${id.slice(9)}`; if (f[k]) return; this.r.giveXp(50, 'Решётка заварена'); this.set(k); return; }
    switch (id) {
      case 'm10_bell': if (f.m10_waves) return; this.live = false; this.rest = 6; this.r.legends.set('m10_wave', 1); this.m.say('Филипп (по трубе)', 'Слышу рельс. Они тоже слышат. Шесть секунд!'); this.set('m10_waves'); return;
      case 'm10_open': if (f.m10_water) return; this.r.giveXp(250, 'Вода в «Зените»'); this.m.say('Горничная Пелагея', 'Из душа пошла вода! В 212-м кричат от счастья. Или от холода.'); this.set('m10_water'); return;
      case 'm10_dance': if (f.m10_danced) return; this.r.emotes.on(p, { e: 'dance' }); this.dance.set(p.id, 0); this.m.say('Галина Лучинская', 'Раз-два-три. Не смотрите на ноги, они сами знают.'); return;
      case 'm10_sleep': this.r.take(p, 'caps', this.bed); p.hp = p.maxHp; p.rads = Math.max(0, p.rads - 50); this.r.syncRadHp(p); this.m.say(p.name, 'Настоящая простыня. Я и забыл, что они бывают.'); return;
    }
  }

  // ——— разговоры ———
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f; if (!p) return;
    switch (end) {
      case 'm10_reg': case 'm10_reg_rude': if (f.m10_reg) return; if (end === 'm10_reg_rude') f.m10_rude = true; this.set('m10_reg'); return;
      case 'm10_sorry': delete f.m10_rude; this.mirror(); this.m.sync(); this.r.saveAll(); return;
      case 'm10_syn_ok': if (f.m10_syn_gone) return; this.r.legends.set('m10_syn', 'talked'); this.r.giveXp(300, 'Синдикат ушёл'); this.set('m10_syn_gone'); return;
      case 'm10_syn_fight': if (f.m10_syn_gone) return; this.synOn = false; this.r.legends.set('m10_syn', 'fight'); return;
      case 'm10_bell_end': case 'm10_blow_end': { if (!f.m10_waves_done || f.m10_cellar) return; const bell = end === 'm10_bell_end'; this.r.legends.set('m10_sewer', bell ? 'bell' : 'blown'); this.r.giveXp(250, 'Коллектор закрыт'); this.say(bell ? 'Повар Кастрюлькин' : 'Филипп (по трубе)', bell ? 'Колокольчик? Повешу у плиты. Лёва всегда звонил дважды.' : 'Люстра качнулась. …Там был Лёва. Он работал у нас с первого дня. Я понимаю. Я запишу.'); this.set('m10_cellar'); return; }
      case 'm10_404': if (f.m10_404) return; if (!f.m11_regulator) return; this.set('m10_404'); this.m.teleport(p, HOTEL.inside404); return;
      case 'm10_ask': if (!f.m10_404) return; this.set('m10_met', 'm10_ask'); return;
      case 'm10_letters': if (!f.m10_404 || !f.z13_letters) return; this.r.giveXp(300, 'Письма дошли'); this.set('m10_met', 'm10_ask', 'm10_goes'); return;
      case 'm10_goes': if (f.m10_goes || !f.z13_letters) return; this.r.giveXp(300, 'Письма дошли'); this.set('m10_goes'); return;
      case 'm10_pay': if (f.m10_done || !(f.m10_cellar && f.m10_water && f.m10_danced)) return; this.set('m10_done'); this.r.giveXp(1500, 'Постояльцы «Зенита»'); this.r.reward({ caps: f.m10_rude ? 600 : 800 }, 'Отель «Зенит»'); return;
    }
  }
  spawn(slot: number, at: { x: number; z: number }): [number, number] | null { if (!in14(at.x)) return null; const d = (slot % 4) * 0.8 - 1.2, k = part14(at.x); return k === 1 ? [4403, d] : k === 2 ? [4448, d] : [4470.6, d - 0.6]; }
  foesLost() { this.live = false; this.synOn = false; this.rest = 5; }
}
