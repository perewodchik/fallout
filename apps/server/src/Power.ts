// Силовая броня на сервере: где стоят костюмы, кто внутри, заряд и износ. Правила и числа — packages/shared/src/power.ts
import { POWER_CELL, DEAD_SUIT_SPEED, FORT_STANDS, PS, POWER, SUIT_REACH, carryLimit, drain, pushOut, suitDamage, WORLD, type PowerSuit, type SuitKind } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

const DT = 1 / 30;
export const FIX_PRICE = 40;

export class Power {
  suits: PowerSuit[] = FORT_STANDS.map(([x, z, yaw], i) => ({ id: `molot_${i + 1}`, kind: 'molot' as SuitKind, x, z, yaw, cell: 100, hp: 100, by: '', fort: true }));
  private r: WorldRoom; private sendT = 0;
  constructor(r: WorldRoom) { this.r = r; }

  of(id: string) { return this.suits.find(s => s.by === id); }
  send() { this.sendT = 0; this.r.broadcast('suits', { s: this.suits }); }
  private deny(text: string) { this.r.fx.push({ k: 'deny', id: 'power', text }); }

  on(p: Player, msg: any) { if (msg?.do === 'enter') this.enter(p, String(msg.id)); else if (msg?.do === 'exit') this.exit(p); }
  enter(p: Player, id: string) {
    const s = this.suits.find(s => s.id === id), r = this.r;
    if (!s || s.by || this.of(p.id) || p.state !== PS.Ok || p.carrying || p.carriedBy || p.ride || p.use || r.garage.of(p.id) || Math.hypot(p.s.x - s.x, p.s.z - s.z) > SUIT_REACH + 0.4) return;
    if (s.fort && !r.mission?.flags.order_in) return this.deny('Защёлка на замке: броню дают послушникам. Поговорите с Командором Вороном в Цитадели');
    if (r.mission && s.kind === 'molot' && !r.mission.flags.order_suit) { r.mission.flags.order_suit = true; r.mission.sync(); }
    s.by = p.id; s.fort = false; if (s.cell <= 0) this.swap(p, s); r.sendInv(p); this.send();
  }
  /** Костюм остаётся стоять там, где из него вышли */
  exit(p: Player) {
    const s = this.of(p.id); if (!s || p.ride) return;
    s.by = ''; s.x = p.s.x; s.z = p.s.z; s.yaw = p.s.yaw + Math.PI; if (p.state === PS.Ok) this.stepOut(p); this.r.sendInv(p); this.send();
  }
  /** Шаг из костюма: назад, а если там стена — вбок или вперёд. Середину шага проверяем тоже, чтобы не выйти сквозь тонкую стену */
  private stepOut(p: Player) {
    let best: [number, number] = [p.s.x, p.s.z], err = Infinity;
    for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const dx = Math.sin(p.s.yaw + a), dz = Math.cos(p.s.yaw + a), off = (d: number): [number, number, number] => { const x = p.s.x + dx * d, z = p.s.z + dz * d, n = { x, z, y: p.s.y }; pushOut(n, WORLD.boxes, 0.35); return [n.x, n.z, Math.hypot(n.x - x, n.z - z)]; };
      const [x, z, e] = off(1.25), sum = e + off(0.65)[2]; if (sum < err - 0.01) { err = sum; best = [x, z]; }
    }
    if (err < 0.4) p.s = { ...p.s, x: best[0], z: best[1], vx: 0, vz: 0 };
  }
  /** Новая ячейка из рюкзака */
  private swap(p: Player, s: PowerSuit): boolean { if (!(p.inv[POWER_CELL] > 0)) return false; this.r.take(p, POWER_CELL, 1); s.cell = 100; this.r.mission?.say(p.name, 'Ячейка встала на место. Сервоприводы ожили.'); return true; }
  useItem(p: Player, item: string): boolean {
    if (item === POWER_CELL) { const s = this.of(p.id); if (!s) this.deny('Ячейка нужна силовой броне: сначала наденьте её'); else if (s.cell > 85) this.deny('Ячейка ещё почти полная'); else { this.swap(p, s); this.send(); } return true; }
    if (item !== 'vityaz_armor') return false;
    if (this.of(p.id) || this.r.garage.of(p.id)) { this.deny('Сначала выйдите'); return true; }
    const n = this.suits.filter(s => s.kind === 'vityaz').length + 1; this.r.take(p, item, 1);
    this.suits.push({ id: `vityaz_${n}`, kind: 'vityaz', x: p.s.x - Math.sin(p.s.yaw) * 1.3, z: p.s.z - Math.cos(p.s.yaw) * 1.3, yaw: p.s.yaw, cell: 60, hp: 80, by: '' });
    this.send(); return true;
  }
  /** Пульт стенда в ангаре: чинит броню, в которой пришли, или пустую в ангаре */
  service(p: Player) {
    const s = this.of(p.id) ?? this.suits.filter(s => !s.by && Math.hypot(s.x - p.s.x, s.z - p.s.z) < 14).sort((a, b) => a.hp - b.hp)[0];
    if (!s) return this.deny('На стенде пусто: приходите в броне');
    if (s.hp >= 99 && s.cell >= 99) return this.deny('Броня в порядке');
    if ((p.inv.caps ?? 0) < FIX_PRICE) return this.deny(`Нужно ${FIX_PRICE} крышек`);
    this.r.take(p, 'caps', FIX_PRICE); s.hp = 100; s.cell = Math.max(s.cell, 50); this.r.mission?.say('Оружейник Тигель', 'Пластины ровные, заряд подлил до половины. Не благодарите — платите.'); this.send();
  }

  hurt(p: Player, dmg: number): number {
    const s = this.of(p.id); if (!s) return dmg;
    const out = suitDamage(dmg, s.kind, s.hp); s.hp = Math.max(0, s.hp - Math.min(12, dmg * 0.09)); return out;
  }
  carry(p: Player) { const s = this.of(p.id); return carryLimit(p.profile) + (s ? POWER[s.kind].carry : 0); }
  melee(p: Player) { const s = this.of(p.id); return s && s.cell > 0 ? POWER[s.kind].melee : 1; }
  rad(p: Player) { const s = this.of(p.id); return s ? POWER[s.kind].rad : 0; }
  speed(p: Player) { const s = this.of(p.id); return s && s.cell <= 0 ? DEAD_SUIT_SPEED : 1; }

  update() {
    let worn = false;
    for (const s of this.suits) {
      if (!s.by) continue;
      const p = this.r.players.get(s.by);
      if (!p) { s.by = ''; this.send(); continue; }
      if (p.state === PS.Dead) { this.exit(p); continue; }
      worn = true; s.x = p.s.x; s.z = p.s.z;
      if (s.cell > 0 && p.state === PS.Ok) {
        s.cell = Math.max(0, s.cell - drain(s.kind, Math.hypot(p.s.vx, p.s.vz)) * DT);
        if (s.cell <= 0 && !this.swap(p, s)) { this.r.mission?.say(p.name, 'Ячейка села. Броня еле ворочается — нужна новая.'); this.send(); }
      }
    }
    if (worn && (this.sendT += DT) > 1) this.send();
  }
  save(): PowerSuit[] { return this.suits.map(s => ({ ...s, by: '' })); }
  restore(list?: PowerSuit[]) {
    if (!Array.isArray(list)) return; const ok = list.filter(s => s && POWER[s.kind] && Number.isFinite(s.x) && Number.isFinite(s.z))
      .map(s => { const i = s.fort ? this.suits.findIndex(o => o.id === s.id) : -1, at = i < 0 ? null : this.suits[i]; return at ? { ...s, by: '', x: at.x, z: at.z, yaw: at.yaw } : { ...s, by: '' }; });   // на стенде — там, где стенд теперь
    this.suits = [...ok, ...this.suits.filter(s => s.fort && !ok.some(o => o.id === s.id))];
  }
}
