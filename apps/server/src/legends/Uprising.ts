// Z09 «Сто первый»: мешки, разговор по Уставу и бой у турникетов. Данные и тексты — packages/shared/src/legends/uprising.ts.
// Кто победил и что стало с городом, считает ProgressQuests.z09: сюда — то, что происходит на местах
import { COUNTDOWN, ENEMIES, ES, FLOUR_SACKS, GUN_AT, PLATEAU_X0, POSTS_A, POSTS_B, PS, SLUM_LINE, inPlateau, pw, type Interactable } from '@db/shared';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const ARCH: [number, number, number] = [PLATEAU_X0, 118, 70], STAR = 'Старшина Кнутов', GVOZD = 'Лёха «Гвоздь» Пряхин', ADA = 'Доктор Ада Кесс';
type End = 'fed' | 'leader_gvozd' | 'leader_ada' | 'calmed';

export class Uprising {
  constructor(private m: Mission, private room: WorldRoom, private done: (path: End, sp: Player | undefined) => void) {}
  private get f() { return this.m.flags; }
  private queue: [number, string, string][] = [];
  /** Бой: счёт Старшины, первая линия, вторая */
  private phase: '' | 'count' | 'first' | 'second' = ''; private at = 0; private said = 0; private next = 0; private shutDay = -1;
  private flag(...ids: string[]) { let n = 0; for (const id of ids) if (!this.f[id]) { this.f[id] = true; n++; } if (n) this.m.sync(); return n > 0; }
  private unflag(...ids: string[]) { let n = 0; for (const id of ids) if (this.f[id]) { this.f[id] = false; n++; } if (n) this.m.sync(); }
  private later(dt: number, who: string, text: string) { this.queue.push([this.m.t + dt, who, text]); }
  private mine(tag: string) { return this.room.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }
  private put(tag: string, def: Enemy['def'], [x, z]: [number, number], passive: boolean) { const [a, b] = pw(x, z), e = this.room.spawnAt(def, a, b, { passive }); e.tag = tag; e.yaw = 0; return e; }
  private clear() { this.room.enemies = this.room.enemies.filter(e => !e.tag.startsWith('z09_') || e.state === ES.Dead); }

  update() {
    const t = this.m.t;
    for (let i = this.queue.length - 1; i >= 0; i--) { const [at, who, text] = this.queue[i]; if (t < at) continue; this.queue.splice(i, 1); this.room.fx.push({ k: 'say', who, text, near: ARCH }); }
    if (this.phase) this.fight(t);
    if (t < this.next) return; this.next = t + 0.5;
    if (this.f.z09_fight && !this.phase) this.unflag('z09_fight');   // мир загружен посреди боя: Гвоздь снова ждёт у турникетов
    if (this.f.z09_done) { if (this.f.z09_march || this.f.z09_walk || this.f.z09_angry) this.unflag('z09_march', 'z09_walk', 'z09_angry', 'z09_shut'); return; }
    if (!this.f.z09_heard) return;
    if (this.f.z09_shut && this.shutDay >= 0 && this.room.worldDay !== this.shutDay || this.f.z09_shut && this.shutDay < 0) { if (this.shutDay < 0) this.shutDay = this.room.worldDay; else { this.unflag('z09_shut', 'z09_slipped'); this.shutDay = -1; } }
    if (this.room.legends.zavtra.anger > 60) this.flag('z09_angry');
    if (!this.f.z09_crowd && [...this.room.players.values()].some(p => inPlateau(p.s.x) && Math.hypot(p.s.x - PLATEAU_X0, p.s.z - 120) < 30)) { this.flag('z09_crowd'); this.later(1, 'Голос из толпы', 'Восьмой день! Наверху сыр плесневеет, а у нас крапива кончилась!'); this.later(7, STAR, 'За черту! За черту, граждане! Я сам с утра не ел!'); }
  }
  private fight(t: number) {
    const near = [...this.room.players.values()].some(p => p.state === PS.Ok && Math.hypot(p.s.x - PLATEAU_X0, p.s.z - 118) < 80);
    if (!near && this.phase !== 'count' && t - this.at > 60) { this.foesLost(); this.later(0.5, GVOZD, 'Командиры ушли. Отходим к черте, пока целы!'); return; }   // бросили бой — люди отступают
    if (this.phase === 'count') {
      const left = Math.ceil(COUNTDOWN - (t - this.at)), n = left > 8 ? 0 : left > 4 ? 1 : 2;
      if (n > this.said) { this.said = n; this.later(0, STAR, n === 1 ? 'Четыре! Пять! Дальше шесть, я предупреждаю!' : 'Восемь! Девять… Да уйдите вы, люди!'); }
      if (left > 0) return;
      this.phase = 'first'; this.at = t; for (const e of [...this.mine('z09_post'), ...this.mine('z09_gun')]) { e.passive = false; e.alert = 90; }
      if (this.f.z09_gun_off) for (const e of this.mine('z09_gun')) e.passive = true;
      this.later(0, STAR, 'Десять! Постовые, к бою!'); return;
    }
    if (this.mine('z09_post').length) return;
    if (this.phase === 'first') {
      this.phase = 'second'; this.at = t; const n = Math.min(POSTS_B.length, 2 + this.room.players.size);
      for (const p of POSTS_B.slice(0, n)) { const e = this.put('z09_post', { ...ENEMIES.guard, name: 'Постовой караула' }, p, false); e.alert = 90; }
      this.later(0.5, GVOZD, 'Караул с флангов! С ружьями! Не стойте на месте!'); return;
    }
    this.win(true);
  }
  private win(blood: boolean) {
    this.phase = ''; this.clear(); this.unflag('z09_fight', 'z09_march'); this.flag(blood ? 'z09_blood' : 'z09_quiet');
    this.done('leader_gvozd', undefined);
  }
  private go() {
    if (this.phase || this.f.z09_done || !this.f.z09_march) return;
    this.phase = 'count'; this.at = this.m.t; this.said = 0; this.flag('z09_fight'); this.clear();
    for (const p of POSTS_A.slice(0, 3 + this.room.players.size)) this.put('z09_post', { ...ENEMIES.guardb, name: 'Постовой Арки' }, p, true);
    this.put('z09_gun', { ...ENEMIES.turret, name: 'Пулемёт Арки' }, GUN_AT, true);
    SLUM_LINE.forEach((p, i) => { const e = this.put('z09_slum', { ...ENEMIES.guardb, name: i ? 'Боец Сто первого' : 'Гвоздь' }, p, false); e.ally = true; e.yaw = Math.PI; });
    this.later(0.2, STAR, 'Граждане! Разойтись! Считаю до десяти! Раз! Два!');
  }
  /** Враги исчезли не победой: отряд лёг или вышел. Гвоздь снова ждёт у турникетов */
  foesLost() { if (!this.phase) return; this.phase = ''; this.clear(); this.unflag('z09_fight'); }

  use(p: Player, it: Interactable): boolean {
    if (it.id === 'zs_flour' && (p.inv.union_flour ?? 0) >= 2) { this.room.fx.push({ k: 'deny', id: it.id, text: 'Два мешка — это уже предел. Отнесите их или позовите напарника' }); return true; }
    return false;
  }
  complete(p: Player, id: string) {
    if (id === 'zs_flour') {
      if (this.f.z09_flour_out) return; const n = 1 + [1, 2, 3].filter(i => this.f[`z09_sack${i}`]).length; this.flag(n < FLOUR_SACKS ? `z09_sack${n}` : 'z09_flour_out'); this.room.give(p, { union_flour: 1 }, 'Двор дома № 7');
      if (n === 1) this.room.fx.push({ k: 'say', who: 'Соседка Баргузиных', text: 'Мам, наш хлеб уносят! …Что значит «не наш»?', near: [p.s.x, p.s.z, 30] });
    }
    if (id === 'zs_gun') { this.flag('z09_gun_off'); for (const e of this.mine('z09_gun')) e.passive = true; this.later(0.3, 'Голос из динамика', 'Внимание. Огневая точка номер один ушла на обед.'); }
  }
  dialogEnd(end: string, sp: Player | undefined): boolean {
    const f = this.f; if (f.z09_done && end !== 'z09_eat') return true;
    switch (end) {
      case 'z09_flour': if (this.flag('z09_flour')) this.later(1, 'Клод', 'Мешки у задней стены дома номер семь. Четыре штуки, по двенадцать кило. Спина у меня железная, а рук нет.'); return true;
      case 'z09_ada': if (this.flag('z09_walk')) this.later(1, ADA, 'Встречаемся у Арки, у Старшины. Устав возьму.'); return true;
      case 'z09_slip':
        if (this.flag('z09_slipped')) { this.later(0.5, ADA, 'Простите, товарищ старшина, они волнуются. Начните ещё раз, с шестого.'); this.room.legends.zavtra.crowdAnger(8); }
        else { this.shutDay = this.room.worldDay; this.flag('z09_shut'); this.later(0.5, ADA, 'Всё, сегодня он нас слушать не станет. Завтра. Если доживём до завтра.'); this.room.legends.zavtra.crowdAnger(12); } return true;
      case 'z09_ada_done': this.done('leader_ada', sp); return true;
      case 'z09_storm': if (this.flag('z09_march')) this.later(1, GVOZD, 'Собираемся у Арки. Кто с голыми руками, тот сзади.'); return true;
      case 'z09_back': this.unflag('z09_march'); this.room.legends.zavtra.crowdAnger(10); return true;
      case 'z09_go': this.go(); return true;
      case 'z09_opened': this.win(false); return true;
      case 'z09_fed': {
        const all = [...this.room.players.values()], n = all.reduce((s, q) => s + (q.inv.union_flour ?? 0), 0);
        if (n < FLOUR_SACKS) { this.later(0.5, ADA, `Здесь ${n} из ${FLOUR_SACKS}. На всех не хватит, а кому не хватит, тот и пойдёт на Арку.`); return true; }
        for (const q of all) if (q.inv.union_flour) this.room.take(q, 'union_flour', q.inv.union_flour); this.done('fed', sp); return true;
      }
      case 'z09_eat': if (sp) { sp.hp = Math.min(sp.maxHp, sp.hp + 15); this.room.sendInv(sp); } return true;
    }
    return false;
  }
}
