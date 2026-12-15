// Город «Завтра» на Восточном плато (П18а): турникеты Арки, касса, камера хранения оружия (Правило 1), монорельс по флагу
// «Стрела» ходит, Клод — следом при переходе. Сами переходы — обычные сцены Mission.travel (rides.ts).
// Данные сектора — packages/shared/src/legends/plateau.ts; документ — docs/locations/zavtra.md
import { NO_FRISK_PASSES, PLATEAU_CLOSED, TURNSTILE_PASSES, WEAPONS, isBetween, type Interactable } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';

/** Что лежит в ячейке: стволы и патроны в их магазинах */
interface Locker { inv: Record<string, number>; mags: Record<string, number> }
const lockerKey = (p: Player) => `zp_locker_${p.heroId || p.name}`;

export class Plateau {
  constructor(private m: Mission, private room: WorldRoom) {}

  private deny(p: Player, it: Interactable, text: string) { this.room.fx.push({ k: 'deny', id: it.id, text }); }
  private locker(p: Player): Locker | null {
    const raw = this.room.legends.get(lockerKey(p));
    if (typeof raw !== 'string' || !raw) return null;
    try { return JSON.parse(raw) as Locker; } catch { return null; }
  }

  /** Нажали E у точки плато. true — обработано здесь (дальше Mission не смотрит) */
  use(p: Player, it: Interactable): boolean {
    if (!it.id.startsWith('zp_')) return false;
    if (it.id === 'zp_rail_up' || it.id === 'zp_rail_down') {
      if (!this.room.legends.get('strela_running')) { this.deny(p, it, 'Монорельс стоит: «Стрелу» запускают в Медногорске'); return true; }
      return false;   // дальше — обычная сцена перехода
    }
    if (it.id === 'zp_kassa') { this.kassa(p, it); return true; }
    if (it.id === 'zp_turn_in') { this.turnIn(p, it); return true; }
    if (it.id === 'zp_turn_out') { this.turnOut(p, it); return true; }
    return false;
  }

  /** Касса: суточный билет через Z01 (первый вход в город — бонусы Выставки) */
  kassa(p: Player, it: Interactable) {
    if (TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0)) { this.deny(p, it, 'Билет уже есть — турникеты прямо по ходу'); return; }
    this.room.legends.zavtra.on(p, { act: 'z01_enter', route: 'ticket' });
  }

  /** Вход через турникет: часы работы, билет или пропуск, досмотр оружия (рамка) */
  turnIn(p: Player, it: Interactable) {
    if (isBetween(this.room.worldTime, ...PLATEAU_CLOSED)) { this.deny(p, it, 'Выставка закрыта с 23:00 до 09:00. Постовой: «Приходите завтра, товарищи!»'); return; }
    if (!TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0)) { this.deny(p, it, 'Турникет мигает красным: нужен билет — касса слева от Арки'); return; }
    if (!NO_FRISK_PASSES.some(id => (p.inv[id] ?? 0) > 0)) this.frisk(p);
    this.m.travel(p, it);
  }

  /** Рамка Арки: всё длинноствольное — в камеру хранения (пистолет и револьвер в кобуре разрешены), выдаётся номерок */
  frisk(p: Player) {
    const long = Object.keys(WEAPONS).filter(w => WEAPONS[w].hands === 2 && (p.inv[w] ?? 0) > 0);
    if (!long.length) return;
    const box = this.locker(p) ?? { inv: {}, mags: {} };
    for (const w of long) {
      box.inv[w] = (box.inv[w] ?? 0) + p.inv[w];
      const mag = p.weapon === w ? p.ammo : p.mags[w];
      if (mag) box.mags[w] = (box.mags[w] ?? 0) + mag;
      if (p.weapon === w) { p.weapon = ''; p.ammo = 0; p.holstered = false; }
      delete p.mags[w]; delete p.inv[w];
    }
    this.room.legends.set(lockerKey(p), JSON.stringify(box));
    if (!(p.inv.zavtra_locker_tag > 0)) this.room.give(p, { zavtra_locker_tag: 1 }, 'Камера хранения Арки');
    else this.room.sendInv(p);
    const names = long.map(w => WEAPONS[w].name).join(', ');
    this.m.say('Постовой ПС-4', `Правило номер один, товарищ ${p.name}: оружие — в камеру хранения. Принято: ${names}. Номерок не теряйте!`);
  }

  /** Выход: камера хранения отдаёт сданное (номерок забирают) */
  turnOut(p: Player, it: Interactable) {
    this.m.travel(p, it);
    this.giveBack(p);
  }
  giveBack(p: Player) {
    const box = this.locker(p); if (!box) return;
    this.room.legends.set(lockerKey(p), '');
    for (const [w, ammo] of Object.entries(box.mags)) if (ammo > 0) p.mags[w] = (p.mags[w] ?? 0) + ammo;
    if (p.inv.zavtra_locker_tag > 0) delete p.inv.zavtra_locker_tag;
    this.room.give(p, box.inv, 'Камера хранения Арки');
  }

  /** Сцена перехода дошла до середины: напарник-робот, стоявший рядом, переходит вместе с игроком */
  arrive(p: Player, it: Interactable) {
    if (!it.id.startsWith('zp_')) return;
    const k = this.room.klod?.body; if (!k || this.room.garage.of(k.id)) return;
    if (Math.hypot(k.s.x - it.x, k.s.z - it.z) < 30) k.behind(p);
  }
}
