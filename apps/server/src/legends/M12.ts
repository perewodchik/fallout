// «Стрекоза» (M12) на сервере: башня, провал и ветер, архив с Грузчиком, ремонт под дронами, груз голосованием, полёты.
// Данные и тексты — packages/shared/src/legends/m12.ts. Зовёт Towns.ts. Упал — страховка: минус здоровье и назад на площадку.
import { ENEMIES, ES, FIRST_PAD, GUST12, M12_CALL, PADS, PADS12, PS, READ_TOWER, T12, KUPOL, flyTime, heliCode, heliParse, in15, in16, pad12, part12, void12, type Interactable, type Load12 } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, CALL_WAIT = 60, F10 = 'm12_f10', BOSS = 'm12_boss', DRONE = 'm12_drone', FALL = { in: 15, out: 25 };
export class M12Quest {
  private queue: [string, string, number][] = []; private wait = 0; private slow = 0; private callT = 0; private gust = 0; private warned = false; private last = new Map<string, number>(); private up = new Set<string>(); private votes = new Map<string, Load12>(); private voteT = 0; private flight: { end: number; b: number; first: boolean } | null = null;
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); this.r.saveAll(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(9, 1.4 + text.length / 15)]); }
  private get inside() { return [...this.r.players.values()].filter(p => (in15(p.s.x) || in16(p.s.x)) && p.state !== PS.Dead); }
  private on(k: number) { return this.inside.filter(p => part12(p.s.x) === k); }
  private foes(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private drop(tag: string) { this.r.enemies = this.r.enemies.filter(e => e.tag !== tag); this.up.delete(tag); }
  private wake(tag: string, id: string, x: number, z: number, who: Player[], alert = 60) { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.alert = alert; if (alert && who[0]) e.target = who[0].id; }
  private get at() { return Number(this.w.m12_at ?? FIRST_PAD); }
  private mirror() {
    const f = this.f, want: Record<string, boolean> = { m14_a_heli: !!f.m12_done && this.w.m12_load === 'gun' && !f.m14_done, m14_a_reg: !!f.m12_done && this.w.m12_load === 'archive', ...Object.fromEntries(PADS.map((_, i) => [`m12_at${i}`, !!f.m12_done && !this.flight && this.at === i])) };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } return moved;
  }

  update() {
    const f = this.f; if (!f.m12_call && !(f.m10_done && !f.m12_done)) return; this.wait -= DT;
    if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if (!f.m12_call) { if ((this.callT += DT) >= CALL_WAIT && this.r.players.size) { for (const l of M12_CALL) this.say(...l); this.set('m12_call'); } return; }
    this.land(); if (this.votes.size && (this.voteT -= DT) <= 0) this.count(true); if (this.inside.length) this.air();
    if ((this.slow += DT) < 0.5) return; this.slow = 0; if (this.mirror()) this.m.sync(); if (!f.m12_done) { this.floor10(); this.archive(); this.roof(); }
  }

  // ——— высота ———
  private air() {
    this.gust += DT; const g = this.gust % GUST12.every, blow = g > GUST12.blow && g < GUST12.end, warn = g > GUST12.warn && !blow && g < GUST12.end;
    if (g < GUST12.warn) this.warned = false;
    for (const p of this.inside) {
      if (p.state !== PS.Ok || p.ride) continue; const k = in16(p.s.x) ? pad12(p.s.x, p.s.z) : -1, beam = k >= 0 && !!PADS12[k].beam;
      if (k >= 0 && !beam) this.last.set(p.id, k); if (warn && !this.warned && beam) this.r.fx.push({ k: 'deny', id: 'wind', to: p.id, text: 'Порыв! Присядьте на балке' });
      if (blow && beam && !p.crouch && p.s.y < 0.6) this.fall(p, 'Сдуло! Страховка держит'); else if (p.s.y < 0.12 && void12(p.s.x, p.s.z)) this.fall(p, 'Сорвались. Страховка держит');
    }
    if (warn) this.warned = true;
  }
  private fall(p: Player, text: string) {
    const out = in16(p.s.x), k = this.last.get(p.id) ?? 0, r = PADS12[k].r, at: [number, number] = out ? k === 6 ? [...T12.roof] : [(r[0] + r[1]) / 2, 0] : [p.s.x < 4535.3 ? 4531.6 : 4539, 2.6];
    this.m.teleport(p, at); this.r.hurt(p, out ? FALL.out : FALL.in, -1); this.r.fx.push({ k: 'deny', id: 'wind', to: p.id, text });
  }

  // ——— бои: враги встают, когда кто-то на этаже, и расходятся, когда никого ———
  private floor10() {
    const f = this.f, ps = this.on(1); if (f.m12_f10) return; if (!ps.length) { if (this.up.has(F10)) this.drop(F10); return; }
    if (!this.up.has(F10)) { this.up.add(F10); const n = Math.max(1, Math.round(2 * this.r.scale()[1])); for (let i = 0; i < n; i++) this.wake(F10, 'sentry', 4540 + (i % 2) * 4, i % 2 ? -2 : 7.6, ps, 0); for (let i = 0; i < 2; i++) this.wake(F10, 'drone', 4543, i * 6 - 5, ps, 0); return; }
    if (!this.foes(F10).length) { this.r.giveXp(250, 'Десятый этаж'); this.set('m12_f10'); }
  }
  private archive() {
    const f = this.f, ps = this.on(2); if (f.m12_papers) return; if (!ps.length) { if (this.up.has(BOSS)) this.drop(BOSS); return; } const n = [0, 1, 2].filter(i => f[`m12_doc${i}`]).length;
    if (n >= 2 && !f.m12_boss && !this.up.has(BOSS)) { this.up.add(BOSS); this.m.say('Грузчик «Купол-Строй»', 'ДОКУМЕНТЫ. НЕ. ВЫНОСЯТ.'); this.wake(BOSS, 'loader', 4574, 3, ps); for (let i = 0; i < this.r.scale()[1]; i++) this.wake(BOSS, 'drone', 4573, -4 + i * 2, ps); return; }
    if (this.up.has(BOSS) && !f.m12_boss && !this.foes(BOSS).length) { this.r.giveXp(400, 'Грузчик остановлен'); this.set('m12_boss'); }
    if (n === 3 && f.m12_boss) { this.say('Вера (рация)', 'Прочитали? …Значит, они знали. Не «не успели». Не захотели. Мне надо посидеть минуту. А вы лезьте выше.'); this.set('m12_papers'); }
  }
  private get fixed() { return [0, 1, 2].filter(i => this.f[`m12_fix${i}`]).length; }
  private roof() {
    const f = this.f, ps = this.on(4); if (!ps.length) { if (this.up.size && this.foes(DRONE).length) this.drop(DRONE); for (const k of ['d0', 'd1', 'd2', 'd3']) this.up.delete(k); return; }
    if (!f.m12_roof) { if (!f.m12_papers) return; this.r.giveXp(300, 'Крыша «Купол-Строя»'); this.say('Крановщик Шуруп (рация)', 'Вот она, красавица. Три узла почините, и полетит. Дроны на стук слетаются, имейте в виду.'); this.set('m12_roof'); return; }
    if (f.m12_fixed) return; const n = this.fixed, k = `d${n}`;
    if (n > 0 && !this.up.has(k)) { this.up.add(k); const q = Math.max(1, Math.round((n + 1) * this.r.scale()[1])); for (let i = 0; i < q; i++) this.wake(DRONE, 'drone', 4682 - (i % 2) * 20, (i % 3) * 8 - 8, ps); this.m.say('Опекун (дрон)', ['', 'Имущество корпорации. Отойдите, пожалуйста.', 'Я считаю вас. Вас мало. Поберегите себя.', 'Эта машина нужна мне на запчасти для людей.'][n]); return; }
    if (n === 3 && !this.foes(DRONE).length) { this.r.giveXp(400, '«Стрекоза» починена'); this.set('m12_fixed'); }
  }

  // ——— точки ———
  use(p: Player, it: Interactable): string | null {
    const id = it.id; if (it.npc) return null; if (id === 'm12_enter' && this.flight) return 'Вертолёт в воздухе';
    if (it.hold <= 0) this.complete(p, id); else p.use = { id, t: 0, hold: it.hold, how: '' }; return '';
  }
  complete(p: Player, id: string) {
    const f = this.f; if (READ_TOWER[id]) this.m.say(...READ_TOWER[id]);
    if (/^m12_doc\d$/.test(id)) { if (!f[id]) { this.r.giveXp(100, 'Архив «Купол-Строя»'); this.set(id); } return; }
    if (/^m12_fix\d$/.test(id)) { if (!f[id] && f.m12_roof) { this.r.giveXp(100, 'Ремонт «Стрекозы»'); this.set(id); } return; }
    if (id.startsWith('m12_down')) { this.m.teleport(p, KUPOL.out); return; }
    switch (id) {
      case 'm12_enter': this.m.teleport(p, f.m12_roof ? T12.roof : f.m12_papers ? T12.start : f.m12_up ? T12.lift22 : T12.lift); if (!f.m12_in) { this.set('m12_in'); this.say('Лифт', 'Этаж десятый. Дальше — пешком. Спасибо, что выбрали «Купол-Строй».'); } return;
      case 'm12_card': this.set('m12_card'); this.m.say(p.name, 'Карта охраны. На фото улыбается. Зря.'); return;
      case 'm12_up': this.m.teleport(p, T12.lift22); return;
      case 'm12_hatch': this.m.teleport(p, T12.start); if (!f.m12_outside) { this.set('m12_outside'); this.m.say(this.r.klod?.on ? 'Клод' : p.name, 'Не смотрите вниз. …Я посмотрел. Не смотрите вниз.'); } return;
      case 'm12_board': this.fly(p, 9, FIRST_PAD); return;
    }
  }

  // ——— разговоры и груз ———
  dialogEnd(end: string, p: Player | undefined) {
    const f = this.f; if (!p) return; const v = /^m12_v_(archive|gun)$/.exec(end), to = /^m12_to(\d)$/.exec(end), come = /^m12_come(\d)$/.exec(end);
    if (v) { if (!f.m12_fixed || f.m12_loaded) return; if (!this.votes.size) this.voteT = 30; this.votes.set(p.id, v[1] as Load12); this.count(false); return; }
    if (end === 'm12_up') { if (!f.m12_up) { this.r.giveXp(100, 'Лестница открыта'); this.set('m12_up'); } return; }
    if (come) { if (f.m12_done && !this.flight) { this.r.legends.set('m12_at', +come[1]); this.mirror(); this.m.sync(); } return; }
    if (to && f.m12_done) { const a = PADS.findIndex(q => Math.hypot(p.s.x - q.x, p.s.z - q.z) < 9); if (a >= 0 && a === this.at && a !== +to[1] && PADS[+to[1]]) this.fly(p, a, +to[1]); }
  }
  /** Решают все на крыше; при ничьей — первый голос; молчащих ждут полминуты */
  private count(late: boolean) {
    const wait = this.on(4).filter(p => !this.votes.has(p.id)); if (wait.length && !late) { this.m.say('Крановщик Шуруп (рация)', `Один голос есть. Что скажет ${wait.map(p => p.name).join(', ')}?`); return; }
    const all = [...this.votes.values()], n = (k: Load12) => all.filter(q => q === k).length, load: Load12 = n('archive') === n('gun') ? all[0] : n('archive') > n('gun') ? 'archive' : 'gun'; this.votes.clear();
    this.r.legends.set('m12_load', load); this.m.say('Крановщик Шуруп (рация)', load === 'archive' ? 'Шкаф на борту. Осела, но держит. Взлетайте!' : 'Пулемёт встал. Красиво. Взлетайте!'); this.set('m12_loaded');
  }

  // ——— полёт ———
  private fly(p: Player, a: number, b: number) {
    if (this.flight) return; const near = [...this.r.players.values()].filter(q => q.state === PS.Ok && !q.ride && !q.carriedBy && !this.r.garage.of(q.id) && (a === 9 ? in16(q.s.x) && part12(q.s.x) === 4 : Math.hypot(q.s.x - PADS[a].x, q.s.z - PADS[a].z) < 11)).sort((x, y) => +(y === p) - +(x === p)).slice(0, 4);
    const now = this.r.now() / 1000; near.forEach((q, i) => { q.use = null; this.r.chairs.leave(q.id, true); this.r.chairs.put(q.id, { x: q.s.x, z: q.s.z, yaw: 0, h: 0.46, park: heliCode(i, now, a, b) }); });
    this.flight = { end: now + flyTime(a, b), b, first: a === 9 }; this.r.legends.set('m12_fly', `${Math.round(now * 10)}:${a}:${b}`); this.mirror(); this.m.sync();
    if (a === 9) { this.say('Крановщик Шуруп (рация)', 'Летит! Мамочки, летит! Двадцать лет я на неё смотрел, а она летит!'); this.say(this.r.klod?.on ? 'Клод' : 'Автопилот «Стрекозы»', 'Слева река. Она бурая. Запомните её такой.'); this.say('Вера (рация)', 'Я слышу винт! …Над долиной двести лет никто не летал. Осталась одна дверь, шесть кассет и Ядро.'); }
  }
  private land() {
    const fl = this.flight; if (!fl) { if (this.w.m12_fly) this.r.legends.set('m12_fly', ''); return; } if (this.r.now() / 1000 < fl.end) return;
    this.flight = null; for (const p of this.r.players.values()) if (heliParse(this.r.chairs.of(p.id)?.park)) this.r.chairs.leave(p.id, true);
    this.r.legends.setMany({ m12_fly: '', m12_at: fl.b }); if (!fl.first || this.f.m12_done) { this.mirror(); this.m.sync(); return; }
    this.r.giveXp(2500, 'Стрекоза'); this.r.reward(this.w.m12_load === 'archive' ? { caps: 900 } : { caps: 600, stim: 3 }, 'Башня «Купол-Строй»'); this.set('m12_done'); this.say('Крановщик Шуруп', 'Площадки я краской отметил: Холмы, Брод, Гора, плотина. Летайте. Только меня один раз покатайте, а?');
  }
  spawn(slot: number, at: { x: number; z: number }): [number, number] | null { if (!in15(at.x) && !in16(at.x)) return null; const d = (slot % 4) * 0.8 - 1.2, k = part12(at.x); return k === 1 ? [4523, d] : k === 2 ? [4554, d] : k === 3 ? [4602, d] : [T12.roof[0], d]; }
  foesLost() { this.up.clear(); }
}
