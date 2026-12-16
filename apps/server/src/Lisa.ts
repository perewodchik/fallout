// Лиза Глухова — компаньон отряда (M01, флаг lisa): ходит за игроками и держится за спинами, лечит упавшего стимулятором
// раз в 60 с, её можно ранить — тогда лежит, пока не поднимут (E 4 с) или не унесут на плече (E дважды).
// Данные и числа — LISA в packages/shared/src/mission.ts; документ — docs/missions/m01-escape-vault-67.md
import { LISA, PS, ES, REVIVE_HP, levelAt, floorAt, pathStep, pushOut, animOf, WORLD, type PState, type PlayerState } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';
import { offCars, walkPath } from './WalkPath.ts';
import { adminRuntime } from './admin/AdminOps.ts';

const GOD = !!process.env.GOD_MODE;   // отладка и скриншоты: игроков (и Лизу) не ранят

export class Lisa {
  id: string = 'lisa';
  name: string = 'Лиза';
  s: PState;
  crouch = false;
  carriedBy = '';
  state: PlayerState = PS.Ok;
  hp: number = LISA.hp;
  maxHp: number = LISA.hp;
  /** Прогресс подъёма игроком (E 4 с), с */
  revive = 0;
  healCd = 0;
  healT = 0;
  awayT = 0;
  /** Кого лечит сейчас (id игрока) */
  healing = '';

  constructor(private room: WorldRoom, x: number, z: number) { this.s = { x, y: floorAt(x, z), z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true }; }

  say(text: string) { this.room.fx.push({ k: 'say', who: 'Лиза', text }); }
  ok() { return this.state === PS.Ok && !this.carriedBy; }

  hurt(dmg: number, from: number) {
    if (this.state !== PS.Ok || this.carriedBy || GOD || adminRuntime.godAll) return;
    this.hp -= dmg;
    this.room.fx.push({ k: 'hurt', id: this.id, dmg, from });
    if (this.hp <= 0) { this.hp = 0; this.state = PS.Down; this.healing = ''; this.healT = 0; this.revive = 0; this.say(this.downLine()); }
  }
  protected downLine() { return 'Ай!.. Я ранена — не бросайте меня! Поднимите (E) или несите (E дважды)'; }
  protected upLine() { return 'Спасибо… Я в порядке. Почти.'; }
  /** Подняли (игрок удержанием E) */
  getUp(by: string) { this.state = PS.Ok; this.hp = Math.round(this.maxHp * REVIVE_HP); this.revive = 0; this.room.fx.push({ k: 'up', id: this.id, by }); this.say(this.upLine()); }
  /** Полностью на ногах (чекпоинт, загрузка) */
  reset(x: number, z: number) { this.teleport(x, z); this.state = PS.Ok; this.hp = this.maxHp; this.carriedBy = ''; this.revive = 0; this.healing = ''; this.healT = 0; this.awayT = 0; }
  teleport(x: number, z: number) { this.s = { ...this.s, x, z, y: floorAt(x, z), vx: 0, vy: 0, vz: 0, ground: true }; }

  update(dt: number) {
    const r = this.room, s = this.s;
    this.clock += dt; if (this.carriedBy) return;       // на плече — позицию ставит несущий (WorldRoom.update)
    s.vx = s.vz = 0;
    if (this.state !== PS.Ok) return;
    this.healCd = Math.max(0, this.healCd - dt);
    const players = [...r.players.values()], lvl = levelAt(s.x);
    const here = players.filter(p => p.state === PS.Ok && levelAt(p.s.x) === lvl);
    // все ушли на другой уровень (лифт, вентиляция, лестница) — догоняет
    if (!here.length) {
      const lead = players.find(p => p.state === PS.Ok);
      if (lead && (this.awayT += dt) >= LISA.catchUp) { this.awayT = 0; this.behind(lead); this.say(levelAt(lead.s.x) === 1 ? 'Я здесь! По служебной лестнице — отец про неё забыл.' : 'Догнала! Не убегайте так.'); }
      return;
    }
    this.awayT = 0;
    // упавший рядом — стимулятор (раз в 60 с)
    const down = this.healCd <= 0 ? players.filter(p => p.state === PS.Down && !p.carriedBy && levelAt(p.s.x) === lvl && dist(p.s, s) < LISA.healRange).sort((a, b) => dist(a.s, s) - dist(b.s, s))[0] : undefined;
    if (down) {
      if (this.healing !== down.id) { this.healing = down.id; this.healT = 0; this.say(`${down.name}, держись — иду!`); }
      if (dist(down.s, s) > 1.2) { this.healT = 0; this.moveTo(down.s.x, down.s.z, LISA.run, dt); return; }
      this.face(down.s.x, down.s.z);
      if ((this.healT += dt) >= LISA.healTime) this.heal(down);
      return;
    }
    this.healing = ''; this.healT = 0;
    // едут — садится к ним на свободное место; вышли все — выходит сама
    const g = r.garage, seat = g.of(this.id), ride = here.map(p => g.of(p.id)).find(Boolean);
    if (seat) { if (!seat[0].seats.some(id => r.players.has(id))) g.leave(this.id); return; }   // считаем только живых игроков: Клод в салоне — не повод сидеть
    if (ride && ride[0].seats.includes('') && g.gap(ride[0], s.x, s.z) < 7 && Math.hypot(ride[0].s.vx, ride[0].s.vz) < 6) { ride[0].seats[ride[0].seats.lastIndexOf('')] = this.id; return; }
    // за спинами: ближайший игрок — между ней и врагом; врагов нет — просто рядом за ним
    const lead = here.sort((a, b) => dist(a.s, s) - dist(b.s, s))[0];
    const foe = this.room.enemies.filter(e => e.state !== ES.Dead && !e.passive && !e.leaving && !e.ally && !e.def.civil && levelAt(e.x) === lvl && Math.hypot(e.x - s.x, e.z - s.z) < LISA.retreat)
      .sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    const [fx, fz] = foe ? [foe.x, foe.z] : [s.x, s.z];
    let dx = foe ? lead.s.x - fx : s.x - lead.s.x, dz = foe ? lead.s.z - fz : s.z - lead.s.z;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const tx = lead.s.x + dx * LISA.keep, tz = lead.s.z + dz * LISA.keep, far = Math.hypot(tx - s.x, tz - s.z);
    if (far > (foe ? 0.6 : 0.9)) this.moveTo(tx, tz, far > 6 || foe ? LISA.run : LISA.walk, dt);
    else this.face(lead.s.x, lead.s.z);
  }

  heal(p: Player) {
    this.healCd = LISA.healCd; this.healT = 0; this.healing = '';
    p.state = PS.Ok; p.hp = Math.round(p.maxHp * LISA.healHp); p.revive = 0; p.timer = 0;
    this.room.fx.push({ k: 'up', id: p.id, by: this.id });
    this.say(`Стимулятор! Вставай, ${p.name}. Следующий — не раньше чем через минуту.`);
    if (this.room.mission) this.room.mission.stat('lisa').revives++;
  }

  /** Встать за спину игрока (после перехода между уровнями) */
  behind(p: Player) {
    const x = p.s.x + Math.sin(p.s.yaw) * 1.6, z = p.s.z + Math.cos(p.s.yaw) * 1.6;
    this.teleport(x, z); pushOut(this.s, WORLD.boxes, 0.35); this.face(p.s.x, p.s.z);
  }
  protected clock = 0;
  private way: { x: number; z: number; path: [number, number][]; i: number; near: number; whole: boolean } | null = null;
  private probe = { t: -9, x: 0, z: 0, n: 0 }; private planAt = -9;
  /** Идти к точке. Упёрся — строит обход по сетке (WalkPath.ts). Возвращает true, если ближе уже не подойти */
  moveTo(tx: number, tz: number, speed: number, dt: number): boolean {
    const s = this.s, out = levelAt(s.x) === 4, b = this.probe; let [wx, wz] = pathStep(s.x, s.z, tx, tz);
    if (this.way && (!out || Math.hypot(this.way.x - tx, this.way.z - tz) > 3)) this.way = null;
    if (this.way) {
      const w = this.way; while (w.i < w.path.length && Math.hypot(w.path[w.i][0] - s.x, w.path[w.i][1] - s.z) < 0.45) w.i++;
      if (w.i < w.path.length) [wx, wz] = w.path[w.i]; else if (w.whole && w.near > 1.2) { this.face(tx, tz); return true; } else this.way = null;
    }
    const dx = wx - s.x, dz = wz - s.z, d = Math.hypot(dx, dz); if (d < 1e-3) return false;
    const step = Math.min(d, speed * dt), x0 = s.x, z0 = s.z;
    s.x += dx / d * step; s.z += dz / d * step;
    if (out) offCars(s); pushOut(s, WORLD.boxes, 0.35); s.y = floorAt(s.x, s.z);
    s.vx = (s.x - x0) / dt; s.vz = (s.z - z0) / dt;
    this.face(s.x + dx, s.z + dz);
    // топчется на месте полсекунды — ищем обход
    if (this.clock - b.t > 0.2 + dt) Object.assign(b, { x: x0, z: z0, n: 0 }); b.t = this.clock; b.n += dt;
    if (b.n > 0.5) { const gone = Math.hypot(s.x - b.x, s.z - b.z), slow = gone < speed * b.n * 0.35 && d > 0.3; Object.assign(b, { x: s.x, z: s.z, n: 0 });
      if (slow && out && this.clock - this.planAt > 1) { this.planAt = this.clock; const w = walkPath(s.x, s.z, tx, tz); this.way = { x: tx, z: tz, i: 0, ...w }; } }
    return false;
  }
  /** Взгляд к точке: yaw игрока смотрит вдоль (−sin, −cos) */
  face(x: number, z: number) { const dx = x - this.s.x, dz = z - this.s.z; if (Math.hypot(dx, dz) > 1e-3) this.s.yaw = Math.atan2(-dx, -dz); }
  anim() { return animOf(this.s.vx, this.s.vz, true, false); }
}
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
