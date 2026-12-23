// Z08 «Оружейная палата» в мире: ящики надо вынести через рамку Арки и донести мимо засады. Данные — packages/shared/src/legends/capers.ts;
// покупатели и развязки — ProgressQuests.ts (deliver, z08)
import { AMBUSH, AMBUSH_AT, AMBUSH_MEN, ENEMIES, ES, NO_FRISK_PASSES, PS, inPlateau, pw, type Interactable } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const AT = pw(...AMBUSH_AT), ROAD: [number, number, number] = [...AT, 50], ARCH: [number, number, number] = [...pw(0, 108), 40], SER = 'Серый с Серпантина', MEN = 'z08_man';
export class Armory {
  constructor(private m: Mission, private room: WorldRoom) {}
  private get f() { return this.m.flags; }
  private queue: [number, string, string, [number, number, number]][] = []; private next = 0; private until = 0; private warned = false;
  private flag(...ids: string[]) { let n = 0; for (const id of ids) if (!this.f[id]) { this.f[id] = true; n++; } if (n) this.m.sync(); return n > 0; }
  private unflag(...ids: string[]) { let n = 0; for (const id of ids) if (this.f[id]) { this.f[id] = false; n++; } if (n) this.m.sync(); }
  private later(dt: number, who: string, text: string, near: [number, number, number]) { this.queue.push([this.m.t + dt, who, text, near]); }
  private men() { return this.room.enemies.filter(e => e.tag === MEN && e.state !== ES.Dead); }
  private clear() { this.room.enemies = this.room.enemies.filter(e => e.tag !== MEN || e.state === ES.Dead); }

  update() {
    const t = this.m.t, f = this.f;
    for (let i = this.queue.length - 1; i >= 0; i--) { const [at, who, text, near] = this.queue[i]; if (t < at) continue; this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who, text, near }); }
    if (t < this.next) return; this.next = t + 0.25;
    if (f.z08_done || !f.z08_job) { if (f.z08_ambush) { this.unflag('z08_ambush', 'z08_amb_fight'); this.clear(); } return; }
    const ps = [...this.room.players.values()].filter(p => p.state === PS.Ok && inPlateau(p.s.x)), near = (r: number) => ps.some(p => Math.hypot(p.s.x - AT[0], p.s.z - AT[1]) < r);
    if (f.z08_amb_over) return;
    if (!f.z08_ambush) {
      if (!ps.some(p => (p.inv.arms_crate ?? 0) > 0 && Math.hypot(p.s.x - AT[0], p.s.z - AT[1]) < AMBUSH.near + 8)) return;
      this.flag('z08_ambush'); this.until = t + AMBUSH.wait; this.warned = false; this.clear();
      for (const at of AMBUSH_MEN.slice(0, 3 + Math.min(2, this.room.players.size))) { const e = this.room.spawnAt({ ...ENEMIES.raider, name: 'Налётчик с Серпантина' }, ...pw(...at), { passive: true }); e.tag = MEN; }
      this.later(0.2, SER, 'Эй, с ящиками! Не торопимся. Поговорим, пока есть о чём.', ROAD); return;
    }
    if (f.z08_amb_fight) {
      if (!this.men().length) { this.flag('z08_amb_over'); this.unflag('z08_ambush', 'z08_amb_fight'); this.room.giveXp(120, 'Засада на Серпантине'); this.later(1, 'Клод', 'Четверо против шести ящиков. Ящики победили. Двор прямо, покупатели всё слышали.', ROAD); this.room.saveAll(); } return;
    }
    if (!this.men().length || this.until === 0) { this.unflag('z08_ambush'); return; }   // мир загружен посреди окрика: засада встретит снова
    if ([...this.m.talks.values()].some(d => d.npc === 'zr_seryi')) { this.until = Math.max(this.until, t + 6); return; }
    if (this.men().some(e => e.hp < e.maxHp || !e.passive)) { this.fight(); return; }
    if (!near(AMBUSH.far)) { this.unflag('z08_ambush'); this.clear(); return; }
    if (!this.warned && t > this.until - 8) { this.warned = true; this.later(0, SER, 'Молчите? Это тоже ответ. Плохой. Досчитаю и начнём.', ROAD); }
    if (t > this.until) this.fight();
  }
  private fight() {
    this.flag('z08_amb_fight'); const e = this.room.spawnAt({ ...ENEMIES.raider, name: SER, hp: Math.round(ENEMIES.raider.hp * 1.8) }, ...AT); e.tag = MEN;
    for (const q of this.men()) { q.passive = false; q.alert = 60; }
  }
  /** Враги исчезли не победой: засада встретит у дороги ещё раз */
  foesLost() { if (!this.f.z08_ambush && !this.f.z08_amb_fight) return; this.unflag('z08_ambush', 'z08_amb_fight'); this.clear(); this.until = 0; }

  /** Рамка на выходе. Без двойного дна ящики остаются у постового; пресса и Почётные идут без досмотра */
  frame(p: Player) {
    if (!(p.inv.arms_crate ?? 0) || this.f.z08_done || NO_FRISK_PASSES.some(id => (p.inv[id] ?? 0) > 0)) return;
    if (this.f.z08_bottom) { this.room.fx.push({ k: 'say', who: 'Постовой ПС-4', text: 'Вскрываю верхний. Шестерня. Шестерня. Шестерня. Скучный ящик, товарищ. Проходите.', near: ARCH }); return; }
    this.room.legends.set('z08_held', Number(this.room.legends.get('z08_held') ?? 0) + p.inv.arms_crate); this.room.take(p, 'arms_crate', p.inv.arms_crate); this.flag('z08_taken');
    this.room.fx.push({ k: 'say', who: 'Постовой ПС-4', text: 'Вскрываю верхний. Приклад. Приклад. Правило один! Ящики изъяты, товарищ. Старшина выпишет бумагу.', near: ARCH }); this.room.saveAll();
  }
  complete(_p: Player, it: Interactable) {
    if (it.id !== 'zr_bottom' || !this.flag('z08_bottom')) return;
    this.room.giveXp(40, 'Двойное дно'); this.room.fx.push({ k: 'say', who: 'Мастер Самсон Ладыга', text: 'Ровно сели. Если железный постучит, звук будет глухой. Он не стучит. Он читает правила.', near: [it.x, it.z, 25] });
  }
  dialogEnd(end: string, sp: Player | undefined): boolean {
    const over = () => { this.flag('z08_amb_over'); this.unflag('z08_ambush'); this.clear(); this.room.saveAll(); };
    switch (end) {
      case 'z08_amb_pay': {
        let n = 2; for (const q of this.room.players.values()) { const k = Math.min(n, q.inv.arms_crate ?? 0); if (k) { this.room.take(q, 'arms_crate', k); n -= k; } }
        this.flag('z08_short'); over(); this.later(3, 'Клод', 'Минус два ящика. Одному покупателю не хватит, а Ладыга новые даёт за крышки.', ROAD); return true;
      }
      case 'z08_amb_go': over(); this.room.giveXp(60, 'Разошлись миром'); return true;
      case 'z08_amb_fight': this.fight(); return true;
      case 'z08_back': { const n = Number(this.room.legends.get('z08_held') ?? 0); this.room.legends.set('z08_held', 0); this.unflag('z08_taken'); if (sp && n) this.room.give(sp, { arms_crate: n }, 'Старшина Кнутов'); return true; }
      case 'z08_pair': this.unflag('z08_short'); if (sp) this.room.give(sp, { arms_crate: 2 }, 'Мастер Ладыга'); return true;
    }
    return false;
  }
}
