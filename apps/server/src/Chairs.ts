// Кто на каком стуле сидит и кто играет на пианино. Список мест — packages/shared/src/chairs.ts; лишние стулья присылает клиент.
import { CHAIRS, PS, TUNES, WORLD, floorAt, levelAt, parkSeat, parkExit, canLeave, parkDark, parkClock, heliExit, heliParse, heliSeat, type Chair, type Sit } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

export class Chairs {
  private on_ = new Map<string, Chair>(); private seen = new Set<string>(); private tune: { who: string; t: number; i: number; id: string } | null = null; private nagAt = new Map<string, number>();
  constructor(private r: WorldRoom) {}
  of(id: string) { return this.on_.get(id); }
  /** Все занятые места (аттракционы Парка проверяют, свободна ли кабина или лошадка) */
  seated() { return [...this.on_.values()]; }
  free(c: Chair) { return !c.park && ![...this.on_.values()].some(o => !o.park && Math.hypot(o.x - c.x, o.z - c.z) < 0.4 && Math.abs((o.y ?? 0) - (c.y ?? 0)) < 1) && !(Math.hypot(c.x - 499.3, c.z + 141.9) < 0.3); }   // на третьем табурете — Тихон
  /** Ближайшее свободное место; piano — только за пианино */
  near(x: number, z: number, range: number, piano = false) { return CHAIRS.filter(c => !c.y && !!c.piano === piano && Math.hypot(c.x - x, c.z - z) < range && this.free(c)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; }
  msg() { const o: Record<string, Sit> = {}; for (const [id, c] of this.on_) o[id] = c.park ? [c.x, c.y ?? 0, c.z, c.h, c.yaw, 0, c.park] : [c.x, floorAt(c.x, c.z) + (c.y ?? 0), c.z, c.h, c.yaw, c.piano ? 1 : 0]; return o; }
  private sync() { this.r.broadcast('sits', this.msg()); }
  put(id: string, c: Chair) { this.on_.set(id, c); this.sync(); }
  /** Встаёт: шаг вперёд, чтобы не застрять в мебели */
  leave(id: string, force = false) {
    const c = this.on_.get(id); if (!c) return;
    if (heliParse(c.park)) {   // «Стрекоза»: на ходу не выходят (M12.ts сам высаживает)
      if (!force) { if (this.r.now() - (this.nagAt.get(id) ?? -1e9) > 2500) { this.nagAt.set(id, this.r.now()); this.r.fx.push({ k: 'deny', id: 'sit', to: id, text: 'Выйдете, когда сядем' }); } return; }
      this.on_.delete(id); const s = this.r.players.get(id)?.s; if (s) { const [x, y, z] = heliExit(c.park!); Object.assign(s, { x, y, z, vx: 0, vy: 0, vz: 0, ground: true }); } this.sync(); return;
    }
    if (c.park) {   // аттракцион: с колеса сходят только у площадки; встают рядом с местом, а не в нём
      const dark = parkDark(k => this.r.legends.get(k)), t = parkClock(this.r.now() / 1000, dark), s = this.r.players.get(id)?.s, p = this.r.players.get(id);
      if (!force && !dark && !canLeave(c.park, t) && p && p.state === PS.Ok) { if (this.r.now() - (this.nagAt.get(id) ?? -1e9) > 2500) { this.nagAt.set(id, this.r.now()); this.r.fx.push({ k: 'deny', id: 'sit', text: 'Дверь кабины откроют внизу, у площадки' }); } return; }
      this.on_.delete(id); if (s) { const [x, y, z] = parkExit(c.park, t); Object.assign(s, { x, y, z, vx: 0, vy: 0, vz: 0, ground: true }); } this.sync(); return;
    }
    this.on_.delete(id); if (this.tune?.who === id) this.tune = null;
    const s = this.r.players.get(id)?.s; if (s) {
      if (Math.hypot(c.x - 738.0, c.z - 332.2) < 0.25) { s.x = 738.0; s.z = 333.35; s.y = floorAt(738.0, 333.35); s.vx = s.vy = s.vz = 0; }
      else {
        // встаёт вперёд (диван у стены) или назад (высокий табурет у стойки); если там мебель — например, ящик у стола в баре, — в другую сторону или вбок
        const k = c.piano ? 1 : c.h > 0.6 ? -0.55 : 0.5, side = c.piano ? 0.75 : 0, at = (f: number, sd: number): [number, number] => [c.x + Math.sin(c.yaw) * (c.piano ? -0.15 : f) + Math.cos(c.yaw) * sd, c.z + Math.cos(c.yaw) * (c.piano ? -0.15 : f) - Math.sin(c.yaw) * sd];
        const free = ([x, z]: [number, number]) => !WORLD.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + 0.25 && Math.abs(z - b.z) < b.d / 2 + 0.25 && (b.y ?? 0) < (c.y ?? 0) + 1.5 && b.h > (c.y ?? 0) + 0.05);   // над головой и пол под ногами (эстрада) не мешают
        const [x, z] = [at(k, side), at(-Math.sign(k) * 0.6, side), at(0, 0.65), at(0, -0.65)].find(free) ?? at(k, side); s.x = x; s.z = z; s.y = floorAt(c.x, c.z) + (c.y ?? 0); s.vx = s.vy = s.vz = 0;
      }
    }
    this.sync();
  }
  on(p: Player, m: any) {
    if (m?.off) { this.leave(p.id); return; }
    if (Number.isInteger(m?.note)) { if (this.on_.get(p.id)?.piano && m.note >= 36 && m.note <= 96) this.play(p.id, m.note); return; }
    if (typeof m?.tune === 'string') { if (this.on_.get(p.id)?.piano) this.start(p.id, m.tune); return; }
    const n = (v: unknown, a: number, b: number) => { const q = Number(v); return Number.isFinite(q) ? Math.max(a, Math.min(b, q)) : NaN; }, at = { x: n(m?.x, -1e5, 1e5), z: n(m?.z, -1e5, 1e5), y: n(m?.y ?? 0, -10, 40), h: n(m?.h, 0.2, 1), yaw: n(m?.yaw, -20, 20) };
    if (p.state !== PS.Ok || p.carrying || p.ride || p.carriedBy || this.r.garage.of(p.id) || Object.values(at).some(Number.isNaN) || levelAt(at.x) !== levelAt(p.s.x) || Math.hypot(at.x - p.s.x, at.z - p.s.z) > 2.2 || Math.abs(p.s.y - floorAt(at.x, at.z) - at.y) > 1.2) return;
    const c: Chair = { ...at, piano: CHAIRS.some(q => q.piano && Math.hypot(q.x - at.x, q.z - at.z) < 0.2) }; if (!this.free(c)) { this.r.fx.push({ k: 'deny', id: 'sit', text: 'Занято' }); return; }
    p.use = null; p.s = { ...p.s, x: c.x, z: c.z, y: floorAt(c.x, c.z) + (c.y ?? 0), vx: 0, vy: 0, vz: 0, ground: true }; this.put(p.id, c);
  }
  private play(by: string, n: number) { this.r.fx.push({ k: 'note', by, n }); }
  start(who: string, id: string) { const t = TUNES.find(t => t.id === id); this.tune = t ? { who, t: 0.4, i: 0, id } : null; }
  get playing() { return this.tune?.who ?? ''; }
  update(dt: number) {
    // едущие места: седок движется с кабиной или лошадкой (клиент рисует то же по времени сервера)
    const now = parkClock(this.r.now() / 1000, parkDark(k => this.r.legends.get(k)));   // без тока кабины стоят; сойти можно сразу (служитель спустит)
    for (const [id, c] of this.on_) { if (!c.park) continue; const q = heliSeat(c.park, this.r.now() / 1000) ?? parkSeat(c.park, now), p = this.r.players.get(id); if (!q) continue; c.x = q.x; c.z = q.z; c.y = q.y; c.h = q.h; c.yaw = q.yaw; if (p) Object.assign(p.s, { x: q.x, y: q.y, z: q.z, vx: 0, vy: 0, vz: 0, ground: true }); }
    for (const [id] of this.on_) { const p = this.r.players.get(id); if (id !== 'klod' && (!p || p.state !== PS.Ok || p.carriedBy || p.ride)) { this.on_.delete(id); this.sync(); } }
    const t = this.tune; if (!t) return; const d = TUNES.find(q => q.id === t.id)!; if ((t.t -= dt) > 0) return; const q = d.notes[t.i++]; if (!q) { this.tune = null; return; } if (q[0]) this.play(t.who, q[0]); t.t += q[1] * 60 / d.bpm;
  }
}
