// Тяжёлая добыча на сервере: взять (вторым — помочь), поставить (E дважды), погрузить в машину, выгрузить. Правила — shared/legends/haul.ts
import { CAR_ENTER, HAUL, HAUL_APART, PS, WORLD, haulCode, haulParse, haulRear, levelAt, pushOut, type HaulAt } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';

export class Haul {
  constructor(private r: WorldRoom, private key: string, private name: string, private ok: (x: number) => boolean = x => levelAt(x) === 4) {}
  get at(): HaulAt | null { return haulParse(this.r.legends.flags[this.key]); }
  private write(h: HaulAt | null) { this.r.legends.set(this.key, h ? haulCode(h) : ''); }
  place(x: number, z: number) { this.write({ x, z, by: [], car: 0 }); }
  clear() { const h = this.at; if (h) this.free(h); this.write(null); }
  private free(h: HaulAt) { for (const id of h.by) { const p = this.r.players.get(id); if (p?.carrying === HAUL) p.carrying = ''; } }
  /** Где груз сейчас: в кузове, в руках или на земле */
  pos(): [number, number] | null {
    const h = this.at; if (!h) return null; const c = h.car ? this.r.garage.cars.find(c => c.id === h.car) : undefined, p = h.by[0] ? this.r.players.get(h.by[0]) : undefined;
    return c ? [c.s.x, c.s.z] : p ? [p.s.x, p.s.z] : [h.x, h.z];
  }
  /** Точка, за которую берутся */
  grip(): [number, number] | null { const h = this.at, c = h?.car ? this.r.garage.cars.find(c => c.id === h.car) : undefined; return c ? haulRear(c.s, c.def.hl) : this.pos(); }
  take(p: Player) {
    const h = this.at; if (!h || p.carrying || h.by.includes(p.id) || h.by.length > 1) return; const at = this.pos()!;
    p.carrying = HAUL; p.pulse = null; this.write({ x: at[0], z: at[1], by: [...h.by, p.id], car: 0 });
    this.r.fx.push({ k: 'deny', id: this.key, text: h.by.length ? 'Несёте вдвоём. Держитесь рядом' : `${this.name}: тяжёлый. Напарник может взяться с другой стороны` });
  }
  /** E у машины с грузом в руках */
  load(p: Player): boolean {
    const h = this.at; if (!h || !h.by.includes(p.id)) return false; const g = this.r.garage;
    const c = g.cars.filter(c => !c.gone && !c.fuse && !c.held && !g.dead(c) && Math.hypot(c.s.vx, c.s.vz) < 1.5 && g.gap(c, p.s.x, p.s.z) < CAR_ENTER + 0.6).sort((a, b) => g.gap(a, p.s.x, p.s.z) - g.gap(b, p.s.x, p.s.z))[0]; if (!c) return false;
    this.free(h); this.write({ x: c.s.x, z: c.s.z, by: [], car: c.id }); this.r.fx.push({ k: 'deny', id: this.key, text: `${this.name} в машине: ${c.def.name}` }); return true;
  }
  update() {
    const h = this.at; if (!h) return;
    if (h.car) { const c = this.r.garage.cars.find(c => c.id === h.car); if (c && !c.gone && !c.fuse) return; this.put(c ? c.s.x : h.x, c ? c.s.z : h.z, 2.6); return; }   // горит или взорвалась: груз рядом
    if (!h.by.length) return;
    const ps = h.by.map(id => this.r.players.get(id)), lead = ps.find(p => p && p.state === PS.Ok && p.carrying === HAUL && this.ok(p.s.x));
    if (!lead) { const p = ps.find(Boolean); this.free(h); this.put(p && this.ok(p.s.x) ? p.s.x : h.x, p && this.ok(p.s.x) ? p.s.z : h.z); return; }
    h.x = lead.s.x; h.z = lead.s.z;
    const keep = ps.filter(p => p && p.state === PS.Ok && p.carrying === HAUL && Math.hypot(p.s.x - lead.s.x, p.s.z - lead.s.z) < HAUL_APART).map(p => p!.id);
    if (keep.length !== h.by.length) { for (const p of ps) if (p && !keep.includes(p.id) && p.carrying === HAUL) p.carrying = ''; this.write({ ...h, by: keep }); return; }
    if (Math.hypot(h.x - this.lx, h.z - this.lz) > 8) { this.lx = h.x; this.lz = h.z; this.write(h); }   // вышел из игры с грузом в руках — груз останется примерно здесь
  }
  private lx = 0; private lz = 0;
  private put(x: number, z: number, off = 0) { const n = { x: x + off, z, y: 0 }; pushOut(n, WORLD.boxes, 0.6); this.write({ x: n.x, z: n.z, by: [], car: 0 }); }
}
