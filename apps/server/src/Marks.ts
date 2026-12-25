// Метки для напарника: где стоит, на кого указывает, когда гаснет. Правила и числа — packages/shared/src/marks.ts.
// Клиент присылает только «куда смотрю и что там»: имя цели, место и право поставить решает сервер.
import { CARS, CONTAINERS, ES, INTERACT, MARK, MARK_KLOD, NPCS, PS, dwellerFoot, dwellerPosAt, floorAt, levelAt, placeAt, type TeamMark, type MarkKind } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

interface Live extends TeamMark { /** секунд прожила */ t: number; /** с какого расстояния ставили: рядом с собой — не гаснет сразу */ far: boolean; /** столько секунд не видно */ lost: number; npc?: string }
const DT = 1 / 30, KINDS: MarkKind[] = ['foe', 'item', 'man', 'car', 'spot'];

export class Marks {
  list: Live[] = [];
  private next = 1; private look = 0; private dirty = false; private talkAt = -1e9;
  private fuel = new Map<string, { n: number; at: number }>();
  constructor(private room: WorldRoom) {}

  msg() { return { m: this.list.map(({ t: _t, far: _f, lost: _l, npc: _n, ...m }) => ({ ...m, x: r1(m.x), y: r1(m.y), z: r1(m.z) })) }; }
  /** Нажатия копятся по одному раз в refill секунд, не больше burst: пачкой экран не засыпать */
  private spend(id: string) {
    const now = this.room.now() / 1000, f = this.fuel.get(id) ?? { n: MARK.burst, at: now }; f.n = Math.min(MARK.burst, f.n + (now - f.at) / MARK.refill); f.at = now; this.fuel.set(id, f);
    if (f.n < 1) return false; f.n--; return true;
  }
  on(p: Player, msg: any) {
    if (p.state === PS.Dead || p.frozen || !KINDS.includes(msg?.k)) return;
    const [x, y, z] = [msg.x, msg.y, msg.z].map(Number); if (![x, y, z].every(Number.isFinite)) return;
    // второе нажатие подряд — та же метка, но «опасно»: места и запаса не тратит
    const last = this.list.filter(m => m.by === p.id).pop();
    if (msg.danger) { if (last && !last.danger && last.t < 1.2) { last.danger = true; last.t = 0; this.dirty = true; this.reply(p, 'danger', last); } return; }
    if (levelAt(x) !== levelAt(p.s.x) || Math.hypot(x - p.s.x, z - p.s.z) > MARK.range || Math.abs(y - p.s.y) > 250) return;
    const at = this.target(msg.k, msg.id, p) ?? { kind: 'spot' as MarkKind, name: placeName(x, z), x, y, z };
    if (!this.spend(p.id)) return;
    const mine = this.list.filter(m => m.by === p.id && !(at.eid && m.eid === at.eid && m.kind === at.kind));
    while (mine.length >= MARK.max) mine.shift();
    const m: Live = { id: this.next++, by: p.id, danger: false, t: 0, lost: 0, far: Math.hypot(at.x - p.s.x, at.z - p.s.z) > MARK.reach + 3, ...at };
    this.list = [...this.list.filter(o => o.by !== p.id), ...mine, m]; this.dirty = true;
    this.reply(p, m.kind, m);
  }
  /** Цель по номеру: живая, на своём месте, не дальше разрешённого. Не сошлось — метка встанет на место */
  private target(k: MarkKind, id: unknown, p: Player): (Pick<Live, 'kind' | 'name' | 'x' | 'y' | 'z'> & Partial<Live>) | null {
    const near = (x: number, z: number) => levelAt(x) === levelAt(p.s.x) && Math.hypot(x - p.s.x, z - p.s.z) < MARK.range;
    if (k === 'foe') { const e = this.room.enemies.find(e => e.id === id && e.state !== ES.Dead); return e && near(e.x, e.z) ? { kind: e.ally || e.def.civil ? 'man' : 'foe', name: e.def.name, x: e.x, y: floorAt(e.x, e.z), z: e.z, eid: e.id, seen: true } : null; }
    if (k === 'car') { const c = this.room.garage.cars.find(c => c.id === id && !c.gone); return c && near(c.s.x, c.s.z) ? { kind: 'car', name: CARS[c.type].name, x: c.s.x, y: c.s.y, z: c.s.z, eid: c.id } : null; }
    if (typeof id !== 'string') return null;
    if (k === 'man') { const n = NPCS.find(n => n.id === id); if (!n) return null; const w = dwellerPosAt(n, this.room.worldTime); return near(w.x, w.z) ? { kind: 'man', name: n.name, x: w.x, y: dwellerFoot(n, w.x, w.z), z: w.z, npc: id } : null; }
    if (k !== 'item') return null;
    if (id.startsWith('drop:')) { const d = this.room.drops.find(d => d.id === Number(id.slice(5))); return d && near(d.x, d.z) ? { kind: 'item', name: 'Сумка', x: d.x, y: floorAt(d.x, d.z), z: d.z } : null; }
    const c = CONTAINERS.find(c => c.id === id) ?? INTERACT.find(i => i.id === id); return c && near(c.x, c.z) ? { kind: 'item', name: c.name, x: c.x, y: floorAt(c.x, c.z) + (c.y ?? 0), z: c.z } : null;
  }
  /** Клод рядом отзывается, но не на каждую: раз в 25 с. Без него — Лиза */
  private reply(p: Player, what: MarkKind | 'danger', m: Live) {
    const now = this.room.now(), k = this.room.klod, l = this.room.mission?.lisa; if (now - this.talkAt < 25_000 || this.room.garage.of(p.id) && what !== 'danger') return;
    const say = MARK_KLOD[what], text = say[m.id % say.length];
    if (k?.on && k.body?.ok() && Math.hypot(k.body.s.x - p.s.x, k.body.s.z - p.s.z) < 40) { this.talkAt = now; k.say(text); }
    else if (l?.ok() && Math.hypot(l.s.x - p.s.x, l.s.z - p.s.z) < 30) { this.talkAt = now; l.say(what === 'danger' ? 'Вижу. Осторожнее там.' : what === 'foe' ? 'Вижу его. Держусь за вами.' : 'Поняла, туда.'); }
  }
  /** Кто-то из отряда видит врага: прямая видимость от глаз */
  private visible(e: { x: number; z: number }) {
    for (const p of this.room.players.values()) if (!p.offline && p.state !== PS.Dead && levelAt(p.s.x) === levelAt(e.x) && Math.hypot(p.s.x - e.x, p.s.z - e.z) < 160 && this.room.los(p.s.x, p.s.z, e.x, e.z)) return true;
    return false;
  }
  update() {
    if (this.list.length) {
      const check = (this.look -= DT) <= 0; if (check) this.look = 0.25;
      const keep = this.list.filter(m => {
        m.t += DT; if (m.t > MARK.life || !this.room.players.has(m.by)) return false;
        if (m.kind === 'foe' || m.eid && m.kind === 'man') {
          const e = this.room.enemies.find(e => e.id === m.eid); if (!e || e.state === ES.Dead) return false;
          if (check) { const seen = this.visible(e); if (seen !== !!m.seen) { m.seen = seen; this.dirty = true; } if (seen) m.lost = 0; }
          if (m.seen) { m.x = e.x; m.z = e.z; m.y = floorAt(e.x, e.z); } else if ((m.lost += DT) > MARK.lost) return false;
          return true;
        }
        if (m.kind === 'car') { const c = this.room.garage.cars.find(c => c.id === m.eid); if (!c || c.gone) return false; if (Math.hypot(c.s.x - m.x, c.s.z - m.z) > 0.5) this.dirty ||= check; m.x = c.s.x; m.y = c.s.y; m.z = c.s.z; }
        if (m.npc && check) { const n = NPCS.find(n => n.id === m.npc)!, w = dwellerPosAt(n, this.room.worldTime); if (Math.hypot(w.x - m.x, w.z - m.z) > 0.3) { m.x = w.x; m.z = w.z; m.y = dwellerFoot(n, w.x, w.z); this.dirty = true; } }
        // дошли: напарник — в любой миг, поставивший — если метка была не у его ног
        const by = m.kind === 'car' ? MARK.reach + 1.6 : MARK.reach;
        if (m.t > 1) for (const p of this.room.players.values()) if ((p.id !== m.by || m.far) && p.state === PS.Ok && Math.hypot(p.s.x - m.x, p.s.z - m.z) < by && Math.abs(p.s.y - m.y) < 3) return false;
        return true;
      });
      if (keep.length !== this.list.length) { this.list = keep; this.dirty = true; }
    }
    if (this.dirty) { this.dirty = false; this.room.broadcast('marks', this.msg()); }
  }
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const placeName = (x: number, z: number) => (levelAt(x) === 4 ? placeAt(x, z)?.name : '') ?? '';
