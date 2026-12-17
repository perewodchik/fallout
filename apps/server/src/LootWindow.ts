// Обыск: «Обыскать» открывает окно с содержимым и даёт выбирать, «Взять всё» забирает сразу.
// Один путь для ящиков мира, шкафчиков, сумок с врагов, хозяйских сундуков и тайников — источники ниже.
import { floorAt, CONTAINERS, LOOT_RADIUS, ROOM_KIT, ROOM_LOCKERS, type Inv } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

export interface LootSource {
  name: string; x: number; z: number; r?: number;
  /** Чужое: окно предупреждает, кража на глазах — розыск */ foreign?: boolean;
  note?: string;
  /** Почему нельзя открыть (замок, ключ, чужая комната); '' — можно */ locked(): string;
  /** Живой список: из него и забираем */ items: Inv;
  /** Общая добыча: её видят и опустошают все */ shared?: boolean;
  /** Перед тем как взять вещи: свидетели, тревога */ onTake?(taken: Inv): void;
  onEmpty(): void;
  give(items: Inv): void;
}

export class LootWindow {
  private open = new Map<string, string>();   // игрок → что перед ним открыто
  private r: WorldRoom;
  constructor(r: WorldRoom) { this.r = r; }

  private source(p: Player, what: string): LootSource | null {
    const r = this.r;
    const locker = ROOM_LOCKERS.find(l => l.id === what);
    if (locker) {
      if (p.looted.has(what)) return null;
      return { name: locker.name, x: locker.x, z: locker.z, r: 2, items: p.boxes[what] ??= { ...ROOM_KIT },
        locked: () => locker.slot === p.slot % 4 ? '' : 'Это не ваша комната — ваш шкафчик: ' + ROOM_LOCKERS[p.slot % 4].name.replace('Шкафчик в комнате ', ''),
        give: i => r.give(p, i, locker.name), onTake: () => r.mission?.lockerOpened(), onEmpty: () => { p.looted.add(what); } };
    }
    const c = CONTAINERS.find(c => c.id === what);
    if (c) {
      if (p.looted.has(c.id) || Math.abs(p.s.y - floorAt(p.s.x, p.s.z) - (c.y ?? 0)) > 2) return null;
      return { name: c.name, x: c.x, z: c.z, foreign: !!c.owner, items: p.boxes[c.id] ??= r.scav(p, { ...c.items }), locked: () => r.mission?.towns.lockOf(p, c) ?? '',
        give: i => r.give(p, i, c.name), onTake: () => r.mission?.towns.stealFrom(p, c), onEmpty: () => { p.looted.add(c.id); } };
    }
    const d = r.drops.find(d => `drop:${d.id}` === what);
    if (d) {
      if (!d.scav) { d.scav = true; d.items = r.scav(p, d.items); }
      return { name: 'Сумка', x: d.x, z: d.z, shared: true, items: d.items, locked: () => '', give: i => r.give(p, i, 'сумка'), onEmpty: () => { r.drops = r.drops.filter(x => x !== d); r.sendDrops(); } };
    }
    return /^(home|stash):/.test(what) ? r.legends.homes?.lootSource(p, what) ?? null : null;
  }
  /** Источник рядом и доступен; иначе — подсказка почему нет */
  private reach(p: Player, what: string): LootSource | null {
    if (p.state !== 0) return null;
    const s = this.source(p, what); if (!s || Math.hypot(p.s.x - s.x, p.s.z - s.z) > (s.r ?? LOOT_RADIUS) + 0.4) return null;
    const why = s.locked(); if (why) { this.r.fx.push({ k: 'deny', id: what, text: why }); return null; }
    return s;
  }
  private show(p: Player, what: string, s: LootSource) {
    p.client?.send('lootbox', { id: what, name: s.name, x: s.x, z: s.z, r: s.r ?? LOOT_RADIUS, items: s.items, foreign: !!s.foreign, note: s.note ?? '' });
  }
  look(p: Player, what: string): boolean {
    const s = this.reach(p, what); if (!s) return false;
    this.open.set(p.id, what); this.show(p, what, s); p.client?.send('panel', { kind: 'loot', id: what }); return true;
  }
  /** item — что взять ('' — всё), n — сколько */
  take(p: Player, what: string, item = '', n = Infinity): boolean {
    const s = this.reach(p, what); if (!s) { this.close(p.id); return false; }
    const got: Inv = {};
    for (const k of item ? [item] : Object.keys(s.items)) { const have = Object.hasOwn(s.items, k) ? s.items[k] : 0, q = Math.min(have, Number.isFinite(n) && n >= 1 ? Math.floor(n) : Infinity); if (!(q > 0)) continue; got[k] = q; if ((s.items[k] = have - q) <= 0) delete s.items[k]; }
    if (!Object.keys(got).length) return false;
    s.onTake?.(got); s.give(got);
    const empty = !Object.keys(s.items).length; if (empty) { delete p.boxes[what]; s.onEmpty(); }
    if (!s.shared) { if (this.open.get(p.id) === what) this.show(p, what, s); }
    else for (const [id, w] of this.open) { const q = this.r.players.get(id); if (q && w === what) this.show(q, what, s); }
    this.r.sendInv(p); return true;
  }
  close(id: string) { this.open.delete(id); }
}
