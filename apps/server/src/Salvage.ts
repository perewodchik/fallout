// Добыча по дороге (packages/shared/src/salvage.ts): сколько дали, когда снова будет что взять, кто пришёл на шум.
import { ALL_DIGS, DIGS, ENEMIES, ES, digFlag, rollDig, WORLD, pushOut, levelAt, type Dig } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';

const DT = 1 / 30;
const GUEST: Record<string, string> = { ghoul: 'Куча зашевелилась…', raider: 'На стук кто-то идёт. Не с добром.' };
export class Salvage {
  /** Обобранное место → сколько секунд ждать */
  private wait = new Map<string, number>(); private t = 0;
  constructor(private m: Mission, private r: WorldRoom) {}
  private guards(d: Dig) { const ids = [d.id, d.id + '_b', d.id + '_c'].map(i => 'wild:' + i); return this.r.enemies.filter(e => ids.includes(e.tag) && e.state !== ES.Dead && !e.ally); }
  /** Почему нельзя; '' — можно */
  why(id: string): string {
    const d = ALL_DIGS.find(d => `dig_${d.id}` === id); if (!d || d.kind !== 'camp' && d.kind !== 'nest') return '';
    const n = this.guards(d).length; return n ? d.kind === 'nest' ? `Сначала гули: ещё ${n}` : `Сначала хозяева лагеря: ещё ${n}` : '';
  }
  complete(p: Player, id: string) {
    const d = ALL_DIGS.find(d => `dig_${d.id}` === id); if (!d || this.m.flags[digFlag(d.id)]) return; const k = DIGS[d.kind];
    this.m.flags[digFlag(d.id)] = true; this.wait.set(d.id, k.back); this.m.sync();
    // лагерь брали вместе — доля каждому, кто рядом; кучу рыл один
    const big = d.kind === 'camp' || d.kind === 'nest', who = big ? [...this.r.players.values()].filter(q => q.state === 0 && Math.hypot(q.s.x - d.x, q.s.z - d.z) < 35) : [p];
    for (const q of who) { const got = rollDig(d.kind); if (!Object.keys(got).length) got.screw = 2; this.r.give(q, this.r.scav(q, got), k.name.split(':')[0]); }
    this.r.giveXp(k.xp, k.name.split(':')[0]);
    if (k.guests && Math.random() < k.guests[0]) this.visit(p, d, k.guests[1]);
  }
  private visit(p: Player, d: Dig, types: string[]) {
    this.m.say(p.name, GUEST[types[0]]); const a0 = Math.random() * 6.28, far = types[0] === 'ghoul' ? 2.4 : 24;
    types.forEach((t, i) => { const a = a0 + i * 0.25, n = { x: d.x + Math.sin(a) * far, z: d.z + Math.cos(a) * far, y: 0 }; pushOut(n, WORLD.boxes, 0.4); const e = this.r.spawnAt(ENEMIES[t], n.x, n.z); e.tag = 'guest'; e.state = ES.Chase; e.target = p.id; e.alert = 20; });
  }
  update() {
    if ((this.t += DT) < 1) return; this.t = 0;
    for (const d of ALL_DIGS) {
      if (!this.m.flags[digFlag(d.id)]) continue;
      const left = (this.wait.get(d.id) ?? DIGS[d.kind].back) - 1; this.wait.set(d.id, left); if (left > 0) continue;
      if ([...this.r.players.values()].some(p => levelAt(p.s.x) === 4 && Math.hypot(p.s.x - d.x, p.s.z - d.z) < 60)) continue;   // не на глазах
      this.wait.delete(d.id); delete this.m.flags[digFlag(d.id)]; this.m.sync();
    }
  }
}
