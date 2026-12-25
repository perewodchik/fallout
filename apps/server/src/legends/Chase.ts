// Погоня за грузом ограбления: багги Синдиката едут по следу груза («крошки» каждые 4 м), держат дистанцию и стреляют. Общее для H1.ts и H2.ts
import { CHASE_V, ENEMIES, ES, levelAt } from '@db/shared';
import type { Enemy, Target, WorldRoom } from '../WorldRoom.ts';
import { carPath } from '../CarPath.ts';

type P2 = [number, number];
export class Chase {
  crumbs: P2[] = []; private leg = new Map<number, number>();
  constructor(private r: WorldRoom, private tag: string, private at: () => P2 | null, private kind = 'synd_buggy') {}
  clear(crumbs: P2[] = []) { this.crumbs = crumbs; this.leg.clear(); }
  forget(id: number) { this.leg.delete(id); }
  /** Груз сдвинулся. from — откуда он начал путь: след восстанавливается по дорогам, если игру загрузили на полпути */
  trail(at: P2, from: P2[]) {
    if (!this.crumbs.length) { const last = from[from.length - 1]; this.crumbs = [...from, ...(Math.hypot(at[0] - last[0], at[1] - last[1]) > 25 ? carPath(...last, at[0], at[1]) ?? [] : [])]; }
    const last = this.crumbs[this.crumbs.length - 1]; if (Math.hypot(at[0] - last[0], at[1] - last[1]) > 4) this.crumbs.push([at[0], at[1]]);
  }
  /** Место на следе примерно в стольких метрах позади груза */
  private behind(m = 100) { let d = 0, i = this.crumbs.length - 1; for (; i > 0 && d < m; i--) d += Math.hypot(this.crumbs[i][0] - this.crumbs[i - 1][0], this.crumbs[i][1] - this.crumbs[i - 1][1]); return Math.max(0, i); }
  /** Новые багги позади; own — уже стоящие машины, которые срываются с места */
  send(n: number, own: Enemy[] = []) {
    for (const e of own) { e.tag = this.tag; e.passive = false; e.alert = 90; let k = 1; this.crumbs.forEach((c, i) => { const b = this.crumbs[k] ?? c; if (Math.hypot(c[0] - e.x, c[1] - e.z) < Math.hypot(b[0] - e.x, b[1] - e.z)) k = Math.max(1, i); }); this.leg.set(e.id, k); }
    const from = this.behind(); for (let i = own.length; i < n; i++) { const k = Math.max(0, from - i * 3), c = this.crumbs[k], e = this.r.spawnAt(ENEMIES[this.kind], c[0], c[1]); e.tag = this.tag; e.alert = 90; this.leg.set(e.id, k + 1); }
  }
  /** Ближе 15 м держит дистанцию; безнадёжно отстал и никто не видит — догоняет сразу */
  follow(e: Enemy) {
    const at = this.at() ?? this.crumbs[this.crumbs.length - 1]; if (!at || !this.crumbs.length) return; const gap = Math.hypot(at[0] - e.x, at[1] - e.z); if (gap < 15) return;
    let i = Math.min(this.leg.get(e.id) ?? 1, this.crumbs.length - 1);
    if (gap > 170 && ![...this.r.players.values()].some(p => Math.hypot(p.s.x - e.x, p.s.z - e.z) < 90)) { i = Math.max(1, this.behind()); [e.x, e.z] = this.crumbs[i - 1]; }
    const [x, z] = this.crumbs[i], dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), v = Math.min(CHASE_V, 4 + gap * 0.5) / 30; if (d < Math.max(1.5, v)) { this.leg.set(e.id, i + 1); if (d < 0.01) return; }
    e.x += dx / d * Math.min(d, v); e.z += dz / d * Math.min(d, v); let a = Math.atan2(dx, dz) - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += a * Math.min(1, 4 / 30);
  }
  /** Шаг багги: ехать (если гонится) и стрелять в ближайшего */
  step(e: Enemy, targets: Target[]) {
    if (e.tag === this.tag) this.follow(e);
    let t: Target | null = null, d = e.def.gun!.far; for (const q of targets) { const k = Math.hypot(q.s.x - e.x, q.s.z - e.z); if (levelAt(q.s.x) === 4 && k < d) { d = k; t = q; } }
    e.state = ES.Chase; e.target = t?.id ?? ''; if (t) this.r.gunTick(e, t, d, this.r.los(e.x, e.z, t.s.x, t.s.z)); return true;
  }
}
