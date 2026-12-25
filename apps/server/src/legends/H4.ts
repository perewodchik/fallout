// Ограбление H4 «Хранилище Смотрителей» на сервере: спуск из лаборатории Убежища 12, четыре комнаты недели, Казначей с обмоткой, сейф, таблица времени.
// Раскладка, правила недели и тексты — packages/shared/src/legends/h4.ts. Зовёт Towns.ts. Прогон не сохраняется: перезапуск — снова от рубильника.
import { DUTY4, ENEMIES, ES, FILES4, FOES4, INTERACT, KEEP, LAB4, PS, STRIP4, STRIPS4, WAVES4, addBest, at4, clock4, in18, layout4, part4, pay4, place4, roomX, setH4, stripOn, weekOf, type Interactable, type Kind4, type Mod4 } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

type P2 = [number, number];
const DT = 1 / 30, KEEPER = 'Казначей', MA = 'Марта Копейка', MEN = 'h4_men', BOSS = 'h4_boss', DOOR = 'Дверь хранилища';
/** Живёт только один прогон */
const RUN = ['h4_go', 'h4_won', ...[0, 1, 2, 3, 4, 5].map(i => `h4_d${i}`), 'h4_keys', 'h4_keysok', 'h4_steam', 'h4_v0', 'h4_v1', 'h4_v2', 'h4_files', 'h4_fileok', 'h4_floor', 'h4_floorok', 'h4_lock', 'h4_lockon', 'h4_shield', 's0', 's1'].map(k => k.length === 2 ? `h4_${k}` : k);
const ON: Record<Kind4, string | null> = { guard: null, keys: 'h4_keys', floor: 'h4_floor', steam: 'h4_steam', lock: 'h4_lock', files: 'h4_files' };
export class H4Quest {
  private t = 0; private fell = false; private room = -1; private seq = 0; private left = 0; private waves = 0; private phase = 0; private hold = 0; private outT = 0; private goneT = 0; private slow = 0;
  private burn = new Map<string, number>(); private queue: [string, string, number][] = []; private wait = 0;
  constructor(private m: Mission, private r: WorldRoom) { this.reset(); }
  private get f() { return this.m.flags as Record<string, boolean>; }
  private get w() { return this.r.legends.flags as Record<string, unknown>; }
  private get week() { return Number(this.w.h4_week ?? 0); }
  get lay() { return layout4(this.week); }
  mod(k: Mod4) { return this.lay.mods.includes(k); }
  private set(...ks: string[]) { for (const k of ks) this.f[k] = true; this.mirror(); this.m.sync(); }
  private say(who: string, text: string) { this.queue.push([who, text, Math.min(8, 1.4 + text.length / 15)]); }
  private note(text: string) { this.r.fx.push({ k: 'deny', id: 'h4', text }); }
  private get below() { return [...this.r.players.values()].filter(p => in18(p.s.x)); }
  private get men() { return this.r.enemies.filter(e => e.tag === MEN && e.state !== ES.Dead); }
  private get boss() { return this.r.enemies.find(e => e.tag === BOSS && e.state !== ES.Dead); }
  private drop() { if (this.r.enemies) this.r.enemies = this.r.enemies.filter(e => e.tag !== MEN && e.tag !== BOSS); }
  private put(id: string, [x, z]: P2, tag = MEN) { const e = this.r.spawnAt(ENEMIES[id], x, z); e.tag = tag; e.yaw = Math.PI / 2; e.alert = 90; return e; }
  /** Сторожа комнаты: на отряд и по правилам недели. Без стволов — значит без стволов у всех */
  private foes(list: [string, number, number][], i: number) {
    const k = this.r.scale()[1] * (this.mod('double') ? 2 : 1), n = Math.round(list.length * k), melee = this.mod('melee');
    for (let j = 0; j < n; j++) { const [id, x, z] = list[j % list.length], lap = Math.floor(j / list.length), at: P2 = [x - lap * 1.6, z + lap * 1.2]; this.put(melee ? 'vacuum' : id, i > 3 ? [roomX(4) + at[0], at[1]] : at4(this.lay, i, at)); }
  }
  /** Рукопашная неделя: внизу стволы не достать */
  gunsHeld(p: Player) { return in18(p.s.x) && !!this.f.h4_go && this.mod('melee'); }
  private mirror() {
    const f = this.f, w = this.w, want: Record<string, boolean> = { h4_unlocked: !!f.h3_done && !!f.m14_done, h4_supplied: Number(w.h4_sup ?? -1) === this.week, h4_gold: !!w.h4_gold };
    let moved = false; for (const [k, x] of Object.entries(want)) if (!!f[k] !== x) { moved = true; if (x) f[k] = true; else delete f[k]; } setH4(this.week, f); return moved;
  }
  private reset() {
    const f = this.f; for (const k of RUN) delete f[k]; this.t = this.seq = this.left = this.waves = this.phase = this.hold = this.outT = this.goneT = 0; this.fell = false; this.room = -1; this.burn.clear(); this.drop();
    const now = weekOf(Date.now()); if (this.week !== now) this.r.legends.set('h4_week', now); place4(this.week, INTERACT); this.r.legends.setMany({ h4_seq: 0, h4_left: 0, h4_t0: 0 }); this.mirror();
  }
  private out() { for (const p of this.below) this.m.teleport(p, LAB4.back); }

  update() {
    const f = this.f; this.wait -= DT; if (this.wait <= 0 && this.queue.length) { const [who, text, t] = this.queue.shift()!; this.m.say(who, text); this.wait = t; }
    if ((this.slow += DT) >= 0.5) { this.slow = 0; if (this.mirror()) this.m.sync(); if (!f.h4_go) for (const p of this.below) if (part4(p.s.x) >= 0 && !p.ride) this.m.teleport(p, KEEP.down); if (!f.h4_go && !this.below.length && this.week !== weekOf(Date.now())) { this.reset(); this.m.sync(); } }
    if (!f.h4_go) return; const here = this.below;
    if (!here.length) { if ((this.goneT += DT) > 20) { this.reset(); this.m.sync(); if (!this.outT) this.say(KEEPER, 'Посетители вышли. Остаток прежний. Мебель на место.'); } return; } this.goneT = 0;
    for (const p of here) { if (p.state !== PS.Ok) this.fell = true; if (this.gunsHeld(p) && p.weapon && !p.holstered) this.r.putAway(p.id); }
    if (f.h4_won) { if (this.outT > 0 && (this.outT -= DT) <= 0) { this.out(); this.reset(); this.m.sync(); } return; }
    this.t += DT; if (this.mod('storm')) for (const p of here) this.r.addRads(p, 1.1 * DT);
    const far = Math.max(...here.filter(p => p.state === PS.Ok).map(p => part4(p.s.x)), -1); if (far > this.room) this.enter(far);
    if (this.room >= 0) this.live(here);
  }

  // ——— комнаты ———
  private enter(i: number) {
    this.room = i; this.seq = 0; this.r.legends.set('h4_seq', 0); if (i > 3) { this.put(this.mod('melee') ? 'keeper_bare' : 'keeper', KEEP.boss, BOSS); this.say(KEEPER, 'Взнос за место: четыре тысячи двести. С пеней за двести лет… подождите. Я досчитаю.'); return; }
    const k = this.lay.rooms[i]; if (FOES4[k].length) this.foes(FOES4[k], i); if (k === 'steam') this.left = this.r.players.size > 1 ? DUTY4.steamT : DUTY4.steamT * 1.5; if (ON[k]) this.set(ON[k]!);
    this.say(KEEPER, { guard: 'Пост охраны. Предъявите. Нечего предъявить? Записываю.', keys: 'Релейная. Порядок указан. Порядок — это всё, что у меня есть.', floor: 'Не ступайте на мокрое. Там не мокрое. Там триста восемьдесят.', steam: 'Котёл не обслуживали с моего назначения. Претензии принимаю письменно.', lock: 'Шлюз учёта. Всех впускаю, никого не выпускаю, пока не сойдётся.', files: 'Личные дела. Руками не трогать. Кроме нужного.' }[k]);
  }
  private open() { const i = this.room, on = ON[this.lay.rooms[i]]; if (on) delete this.f[on]; this.left = 0; this.r.legends.set('h4_left', 0); this.r.giveXp(200, 'Комната пройдена'); this.set(`h4_d${i + 1}`); this.m.say(DOOR, i === 3 ? 'Проход к Казначею открыт' : 'Проход открыт'); }
  private count() { const l = Math.max(0, Math.ceil(this.left)); if (l !== Number(this.w.h4_left ?? 0)) this.r.legends.set('h4_left', l); }
  private live(here: Player[]) {
    const f = this.f, i = this.room; if (i > 3) { this.duel(); return; } if (f[`h4_d${i + 1}`]) return; const inside = here.filter(p => part4(p.s.x) === i);
    switch (this.lay.rooms[i]) {
      case 'guard': if (!this.men.length) this.open(); return;
      case 'floor': {
        const t = this.r.now() / 1000; for (const p of inside) {
          const c = (this.burn.get(p.id) ?? 0) - DT; this.burn.set(p.id, c); if (c > 0 || p.state !== PS.Ok) continue; const x = p.s.x - roomX(i);
          if (STRIPS4.some((s, j) => Math.abs(x - s) < STRIP4.w / 2 && stripOn(j, t))) { this.burn.set(p.id, 0.8); this.r.hurt(p, STRIP4.hurt, -1); this.note('Пол под током! Дождитесь, пока полоса погаснет'); }
        } return;
      }
      case 'steam': this.left -= DT; this.count(); if (this.left > 0) return;
        for (const p of inside) if (p.state === PS.Ok) this.r.hurt(p, 35, -1); for (const j of [0, 1, 2]) delete f[`h4_v${j}`]; this.left = this.r.players.size > 1 ? DUTY4.steamT : DUTY4.steamT * 1.5; this.m.sync(); this.say(KEEPER, 'Пар стравлен. В вас. Начнём сначала.'); return;
      case 'lock': {
        if (!f.h4_lockon) return; this.left -= DT; this.count(); const due = Math.min(WAVES4.length, 1 + Math.floor((DUTY4.lockT - this.left) / (DUTY4.lockT / WAVES4.length)));
        if (this.waves < due && this.left > 2) { const [text, ids] = WAVES4[this.waves++]; this.m.say(KEEPER, text); this.foes(ids.map((id, j) => [id, 2.4 + j * 0.6, j % 2 ? 8 : -8] as [string, number, number]), i); }
        if (this.left <= 0) { this.open(); this.say(KEEPER, 'Сошлось. Один лишний, но это я.'); } return;
      }
    }
  }

  // ——— Казначей: на двух третях и на трети здоровья включает обмотку, пока не выбьют два предохранителя ———
  private duel() {
    const f = this.f, b = this.boss; if (f.h4_d5) return;
    if (!b) { this.drop(); delete f.h4_shield; this.r.giveXp(1200, KEEPER); this.set('h4_d5'); this.say(KEEPER, 'Недостача… одна единица. Казначей.'); this.say(MA, 'Затих? Решётка должна была открыться. Гребите, пока он не передумал.'); return; }
    if (f.h4_shield) { b.hp = Math.max(b.hp, this.hold); if (f.h4_s0 && f.h4_s1) { delete f.h4_shield; this.m.sync(); this.m.say(KEEPER, 'Предохранитель стоил одиннадцать рублей. Вычту.'); } return; }
    const edge = b.maxHp * (1 - DUTY4.core * (this.phase + 1)); if (this.phase < 2 && b.hp <= edge) {
      this.phase++; this.hold = b.hp = edge; delete f.h4_s0; delete f.h4_s1; this.set('h4_shield'); this.m.say(KEEPER, this.phase === 1 ? 'Технический перерыв. Обмотка включена.' : 'Второй перерыв. По уставу положен.'); this.foes([['drone', 13, -8], ['drone', 13, 8]], 4);
    }
  }
  private loot(p: Player) {
    const sec = Math.floor(this.t), again = Number(this.w.h4_paid ?? -1) === this.week, caps = pay4(sec, this.fell, again), who = [...this.r.players.values()].map(q => q.name).join(' и '), first = !this.w.h4_gold;
    this.r.reward({ caps, ...(again ? {} : { stim: 3, ammo_arc: 24 }) }, 'Касса Смотрителей', p); this.r.giveXp(again ? 400 : 3000, 'Хранилище Смотрителей'); this.r.legends.setMany({ h4_paid: this.week, h4_gold: true, h4_best: addBest(this.w.h4_best, { sec, who, week: this.week }) });
    this.outT = 14; this.f.h4_done = true; this.set('h4_won'); this.r.saveAll(); this.note(`Обход за ${clock4(sec)}: ${caps} крышек каждому${this.fell || again ? '' : ', никто не упал'}`);
    this.say(MA, again ? 'Мелочь, как и обещали. В понедельник он насчитает новую.' : 'Держите бумажку. Нет, не мне: себе. Подъёмник сейчас сам вас заберёт.'); if (first) this.say(MA, 'И комбинезон из шкафа берите. Золотой Купол, таких три на долину. Наденете у любого зеркала.');
  }

  // ——— точки ———
  use(p: Player, it: Interactable): string | null {
    const id = it.id; if (id === 'h4_supply' && this.mod('noammo')) return 'Пусто. На этой неделе патроны не выдают';
    if (/^h4_valve|^h4_key|^h4_file|^h4_panel|^h4_count/.test(id) && part4(p.s.x) !== this.room) return 'Рано';
    return null;
  }
  complete(p: Player, id: string) {
    const f = this.f, k = this.lay.rooms[this.room], j = +id.slice(-1);
    if (id === 'h4_down') { if (f.h4_met) this.m.teleport(p, KEEP.down); return; }
    if (id === 'h4_up') { this.m.teleport(p, LAB4.back); return; }
    if (id === 'h4_supply') { if (f.h4_supplied) return; this.r.legends.set('h4_sup', this.week); this.r.reward({ ammo10: 48, ammo556: 30, stim: 2 }, 'Шкаф обходчика', p); this.set(); return; }
    if (id === 'h4_start') { if (f.h4_go) return; this.reset(); this.r.legends.set('h4_t0', Math.round(this.r.now() / 1000)); this.set('h4_go', 'h4_d0'); this.m.say(KEEPER, 'Обход начат. Время пошло. Оно всегда идёт, я проверял.'); return; }
    if (id.startsWith('h4_sw')) { if (f.h4_shield) this.set(`h4_s${j}`); return; }
    if (id === 'h4_loot') { if (f.h4_d5 && !f.h4_won) this.loot(p); return; }
    if (!f.h4_go || part4(p.s.x) !== this.room) return;
    if (id.startsWith('h4_key') && k === 'keys' && f.h4_keys) {
      if (this.lay.order[this.seq] === j) { this.seq++; this.r.legends.set('h4_seq', this.seq); if (this.seq === 4) { f.h4_keysok = true; this.open(); } else this.note(`Реле ${this.seq} из 4`); return; }
      this.seq = 0; this.r.legends.set('h4_seq', 0); this.r.hurt(p, 15, -1); this.foes([['drone', 12, 0]], this.room); this.note('Не то реле. Порядок сброшен'); return;
    }
    if (id.startsWith('h4_valve') && k === 'steam') { this.set(`h4_v${j}`); if (f.h4_v0 && f.h4_v1 && f.h4_v2) this.open(); return; }
    if (id.startsWith('h4_file') && k === 'files' && f.h4_files) { if (j === this.lay.file) { f.h4_fileok = true; this.open(); this.note(`${FILES4[j].name}: дело принято`); } else { this.foes([['drone', 12, -4], ['sentry', 14, 4]], this.room); this.m.say(KEEPER, 'Не то дело. Ошибка учтена. Вот она, идёт к вам.'); } return; }
    if (id === 'h4_panel' && k === 'floor') { f.h4_floorok = true; this.open(); return; }
    if (id === 'h4_count' && k === 'lock' && !f.h4_lockon) { this.left = DUTY4.lockT; this.waves = 0; this.set('h4_lockon'); }
  }
  dialogEnd(end: string) { const f = this.f; if (end === 'h4_met' && f.h4_unlocked && !f.h4_met) { this.set('h4_met'); this.r.saveAll(); } }
  foesLost() { if (this.f.h4_go) { this.out(); this.reset(); this.m.sync(); } }
}

