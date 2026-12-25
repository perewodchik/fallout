// Эмоции игроков: кто что показывает. Гаснут от шага, прыжка, прицела, выстрела, урона, дела. «Пять» — вдвоём.
import { FIVE, PS, WORLD, emoteById, shove, type MsgEmotes } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';
import type { Klod } from './Klod.ts';

const DT = 1 / 30;
interface Live { e: string; t: number; time: number; yaw: number; x: number; z: number; hp: number }
export class Emotes {
  private live = new Map<string, Live>(); private dirty = false; private next = new Map<string, number>();
  constructor(private room: WorldRoom) {}
  of(id: string) { return this.live.get(id); }
  msg(): MsgEmotes { return { m: Object.fromEntries([...this.live].map(([id, l]) => [id, { e: l.e, t: Math.round(l.t * 100) / 100, yaw: Math.round(l.yaw * 1000) / 1000 }])) }; }
  stop(id: string) { if (this.live.delete(id)) this.dirty = true; }
  open(p: Player, id: string) { const d = emoteById(id); return !!d && (!d.ach || this.room.achievements.hasUnlocked(p, d.ach)); }
  /** Чем занят — тому не до жестов: руки, прицел, машина, стул, раненый на плече */
  private busy(p: Player) {
    const r = this.room; return p.state !== PS.Ok || !!p.frozen || p.aim || p.crouch || !!p.use || !!p.ride || !!p.swing || !!p.pulse || !!p.carrying || !!p.carriedBy || p.reloadT > 0 || !!p.revivingId || !!r.garage.of(p.id) || !!r.chairs.of(p.id);
  }
  on(p: Player, msg: any) {
    const id = String(msg?.e ?? ''); if (!id) { this.stop(p.id); return; }
    const def = emoteById(id), now = this.room.now(); if (!def || now < (this.next.get(p.id) ?? 0)) return;
    if (!this.open(p, id)) { this.room.fx.push({ k: 'deny', id: 'emote', to: p.id, text: 'Эта эмоция — за заслугу' }); return; }
    if (this.busy(p) || Math.hypot(p.s.vx, p.s.vz) > 0.8) return;
    this.next.set(p.id, now + 500);
    if (id === 'five') { const w = this.waiting(p); if (w) { this.clap(w, p); return; } const k = this.room.klod?.body; if (k?.pose === 'five' && this.room.los(p.s.x, p.s.z, k.s.x, k.s.z) && Math.hypot(k.s.x - p.s.x, k.s.z - p.s.z) < FIVE.reach) { this.clapKlod(p, k); return; } }
    this.set(p, id, def.time, p.s.yaw); this.room.legends?.show?.recordEmote(p, id);
  }
  /** Кто рядом держит ладонь */
  waiting(p: Player): Player | null {
    let best: Player | null = null, bd = FIVE.reach;
    for (const o of this.room.players.values()) { const d = Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z); if (o !== p && this.live.get(o.id)?.e === 'five' && Math.abs(o.s.y - p.s.y) < 0.8 && d < bd && this.room.los(p.s.x, p.s.z, o.s.x, o.s.z)) { bd = d; best = o; } }
    return best;
  }
  private clap(a: Player, b: Player) {
    const dx = b.s.x - a.s.x, dz = b.s.z - a.s.z, d = Math.hypot(dx, dz) || 1, ux = d > 0.05 ? dx / d : 0, uz = d > 0.05 ? dz / d : 1;
    const to = { x: b.s.x, z: b.s.z }; shove(to, a.s.x + ux * FIVE.gap - b.s.x, a.s.z + uz * FIVE.gap - b.s.z, WORLD.boxes, 0.35);   // подходит на расстояние ладоней, сквозь стену не шагнёт
    b.s = { ...b.s, x: to.x, z: to.z, vx: 0, vz: 0 };
    // yaw игрока: 0 — смотрит в −z
    this.set(a, 'clap', FIVE.clap, Math.atan2(-ux, -uz)); this.set(b, 'clap', FIVE.clap, Math.atan2(ux, uz));
    for (const p of [a, b]) this.room.legends?.show?.recordEmote(p, 'five');
  }
  /** Хлопок с Клодом: он не игрок, позу ему ставит его же тело (klod.pose) */
  clapKlod(p: Player, k: Klod) {
    const dx = k.s.x - p.s.x, dz = k.s.z - p.s.z, d = Math.hypot(dx, dz) || 1, ux = d > 0.05 ? dx / d : 0, uz = d > 0.05 ? dz / d : 1;
    const to = { x: k.s.x, z: k.s.z }; shove(to, p.s.x + ux * FIVE.gap - k.s.x, p.s.z + uz * FIVE.gap - k.s.z, WORLD.boxes, 0.35); k.s.x = to.x; k.s.z = to.z;
    this.set(p, 'clap', FIVE.clap, Math.atan2(-ux, -uz)); k.clap(p); this.room.legends?.show?.recordEmote(p, 'five');
  }
  private set(p: Player, e: string, time: number, yaw: number) { this.live.set(p.id, { e, t: 0, time, yaw, x: p.s.x, z: p.s.z, hp: p.hp }); this.dirty = true; }
  update() {
    for (const [id, l] of this.live) {
      const p = this.room.players.get(id); l.t += DT;
      if (!p || p.offline || this.busy(p) || l.time && l.t >= l.time || p.hp < l.hp - 0.5 || Math.hypot(p.s.x - l.x, p.s.z - l.z) > 0.3) this.stop(id); else l.hp = Math.max(l.hp, p.hp);
    }
    if (this.dirty) { this.dirty = false; this.room.broadcast('emotes', this.msg()); }
  }
}
