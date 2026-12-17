// Красные бочки: пуля, граната, машина или соседний взрыв — и бочка рвётся. Список и числа — packages/shared/src/redbarrels.ts
import { BARREL, RED_BARRELS, levelAt, setBarrelsDown, terrainAt } from '@db/shared';
import type { WorldRoom } from './WorldRoom.ts';

export class RedBarrels {
  private down = new Map<number, number>();   // бочка → сколько секунд до новой
  private lit = new Map<number, { t: number; by: string }>();
  constructor(private r: WorldRoom) { setBarrelsDown([]); }
  msg() { return { d: [...this.down.keys()] }; }
  private sync() { setBarrelsDown(this.down.keys()); this.r.broadcast('barrels', this.msg()); }
  /** Попали в бочку: взорвётся через t секунд */
  light(i: number, by: string, t = 0.05) { if (RED_BARRELS[i] && !this.down.has(i) && !this.lit.has(i)) this.lit.set(i, { t, by }); }
  /** Рядом рвануло (граната, машина, другая бочка) — занимаются и бочки; чем дальше, тем позже */
  near(x: number, z: number, by: string, r = BARREL.chain) { for (const b of RED_BARRELS) { const d = Math.hypot(b.x - x, b.z - z); if (d < r) this.light(b.id, by, BARREL.fuse + d * 0.05); } }
  update(dt: number) {
    for (const [i, l] of this.lit) if ((l.t -= dt) <= 0) {
      this.lit.delete(i); const b = RED_BARRELS[i]; this.down.set(i, BARREL.back); this.sync(); this.r.explode(b.x, terrainAt(b.x, b.z) + 0.6, b.z, l.by, BARREL.power);
    }
    let back = false;
    for (const [i, t] of this.down) {
      if (t > dt) { this.down.set(i, t - dt); continue; }
      const b = RED_BARRELS[i]; if ([...this.r.players.values()].some(p => levelAt(p.s.x) === levelAt(b.x) && Math.hypot(p.s.x - b.x, p.s.z - b.z) < BARREL.far)) continue;   // не на глазах
      this.down.delete(i); back = true;
    }
    if (back) this.sync();
  }
}
