// Город «Прогресс» на Восточном плато (П18а): турникеты Арки, касса, камера хранения оружия (Правило 1), монорельс по флагу
// «Стрела» ходит, Клод — следом при переходе. Сами переходы — обычные сцены Mission.travel (rides.ts).
// Данные сектора — packages/shared/src/legends/plateau.ts; документ — docs/locations/zavtra.md
import { NO_FRISK_PASSES, PLATEAU_CLOSED, TURNSTILE_PASSES, WEAPONS, PLATEAU_X0, PETRUSHKAS, RECRUITER, DIRECTOR_HOURLY, DIRECTOR_OPEN, DIRECTOR_CLOSE, PETRUSHKA_LINES, RECRUITER_LINES, OPENING_HOURLY, KVASS_CUP, CAFE_MENU, BARKER_LINES, BARKER_AT, inPlateau, isBetween, type Interactable } from '@db/shared';
import type { WorldRoom, Player } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { Halls } from './Halls.ts';
import { Expo } from './legends/Expo.ts';
import { Progress } from './legends/Progress.ts';
import { ProgressQuests } from './legends/ProgressQuests.ts';
import { Opening } from './legends/Opening.ts';
import { Entry } from './legends/Entry.ts';
import { ParkRides } from './ParkRides.ts';

/** Что лежит в ячейке: стволы и патроны в их магазинах */
interface Locker { inv: Record<string, number>; mags: Record<string, number> }
const lockerKey = (p: Player) => `zp_locker_${p.heroId || p.name}`;

/** Где слышно репродукторы: всё плато (центр и радиус в метрах) */
const ALL_PLATEAU: [number, number, number] = [PLATEAU_X0, 100, 520];

export class Plateau {
  readonly halls: Halls; readonly expo: Expo; readonly city: Progress; readonly quests: ProgressQuests; readonly park: ParkRides; readonly opening: Opening; readonly entry: Entry;
  constructor(private m: Mission, private room: WorldRoom) { this.park = new ParkRides(room); this.halls = new Halls(room); this.expo = new Expo(m, room); this.city = new Progress(m, room); this.quests = new ProgressQuests(m, room); this.opening = new Opening(m, room); this.entry = new Entry(m, room); }
  private hour = -1; private said = 0;
  private quiet = new Map<string, number>();   // кто и когда говорил в последний раз (Петрушки, вербовщик)

  private near(who: string, text: string, near: [number, number, number]) { this.room.fx.push({ k: 'say', who, text, near }); }

  /** Каждый тик: Директор по репродукторам в начале часа, «Петрушки» ночью, вербовщик днём — только если на плато кто-то есть */
  update() {
    this.halls.update(this.m.t); this.expo.update(); this.quests.update(); this.opening.update(); this.entry.update();
    const ps = [...this.room.players.values()].filter(p => inPlateau(p.s.x));
    const hour = Math.floor(this.room.worldTime / 60) % 24;
    if (hour !== this.hour) {
      const first = this.hour < 0; this.hour = hour;
      const out = String(this.room.legends.get('opening_outcome') ?? '') as keyof typeof OPENING_HOURLY | 'blackout';
      if (!first && ps.length && out !== 'blackout' && this.room.legends.get('m11_sun') !== 'dark') {   // в темноте про праздничную подсветку не объявляют
        if (this.room.legends.get('m11_sun') === 'rest' && this.room.legends.get('m11_rest_day') === this.room.worldDay && (hour >= 22 || hour < 9)) {
          this.near('Директор', 'Внимание! Санитарный день продолжается: ворота Арки открыты для жителей Сто первого километра без билета. Добро пожаловать на Выставку.', ALL_PLATEAU);
        } else if (OPENING_HOURLY[out as 'free'] && hour >= 9 && hour < 23) { const [who, lines] = OPENING_HOURLY[out as 'free']; this.near(who, lines[this.said++ % lines.length], ALL_PLATEAU);
        } else if (hour === 9) this.near('Директор', DIRECTOR_OPEN, ALL_PLATEAU);
        else if (hour === 23) this.near('Директор', DIRECTOR_CLOSE, ALL_PLATEAU);
        else if (hour > 9 && hour < 23) this.near('Директор', DIRECTOR_HOURLY[this.said++ % DIRECTOR_HOURLY.length], ALL_PLATEAU);
      }
    }
    if (!ps.length) return;
    const t = this.m.t, night = isBetween(this.room.worldTime, '22:00', '06:00');
    const call = (id: string, x: number, z: number, r: number, lines: string[], who: string, gap: number) => {
      if (!ps.some(p => Math.hypot(p.s.x - x, p.s.z - z) < r) || t - (this.quiet.get(id) ?? -1e9) < gap) return;
      this.quiet.set(id, t); this.near(who, lines[Math.floor(Math.random() * lines.length)], [x, z, r + 10]);
    };
    if (night) PETRUSHKAS.forEach(([x, z], i) => call(`petr${i}`, PLATEAU_X0 + x, z, 7, PETRUSHKA_LINES, 'Робот «Петрушка»', 40));
    else call('recruiter', PLATEAU_X0 + RECRUITER.x, RECRUITER.z, RECRUITER.r, RECRUITER_LINES, 'Вербовщик Союза', 60);
    if (!night) call('barker', PLATEAU_X0 + BARKER_AT[0], BARKER_AT[1], BARKER_AT[2], BARKER_LINES, Math.floor(t / 37) % 2 ? 'Зазывала Люся' : 'Зазывала Фима', 30);   // зазывалы у зала автоматов (#140)
  }

  private deny(p: Player, it: Interactable, text: string) { this.room.fx.push({ k: 'deny', id: it.id, text }); }
  private locker(p: Player): Locker | null {
    const raw = this.room.legends.get(lockerKey(p));
    if (typeof raw !== 'string' || !raw) return null;
    try { return JSON.parse(raw) as Locker; } catch { return null; }
  }

  /** Нажали E у точки плато. true — обработано здесь (дальше Mission не смотрит) */
  use(p: Player, it: Interactable): boolean {
    if (it.id.startsWith('zh_')) return this.halls.use(p, it);
    if (it.id.startsWith('zo_')) return this.opening.start(p, it);
    if (it.id.startsWith('zr_')) { if (it.to) { this.m.travel(p, it); return true; } return false; }
    if (it.id.startsWith('zs_')) return this.quests.uprising.use(p, it);
    if (it.id.startsWith('zq_')) return this.quests.use(p, it);
    if (it.id.startsWith('zn_')) return this.entry.use(p, it);
    if (it.to && /^zavtra_p_(casino|spire)/.test(it.id) && this.entry.ticketless(p) && !this.m.towns.m11.on && !this.free()) { this.deny(p, it, 'Швейцар: «Билетик?» Билета нет. Счётчица Эмма Карловна у Арки продаёт задним числом'); return true; }
    if (it.to && it.id.startsWith('zavtra_p_')) { this.m.travel(p, it); return true; }   // двери залов; остальные zavtra_* открывают окно в Towns
    if (!it.id.startsWith('zp_')) return false;
    if (this.park.use(p, it)) return true;   // колесо, карусель, качели (ParkRides.ts)
    if (it.id === 'zp_kassa') { this.kassa(p, it); return true; }
    if (it.id === 'zp_kvass') { this.kvass(p, it); return true; }
    if (CAFE_MENU[it.id]) { this.cafe(p, it); return true; }
    if (it.id === 'zp_turn_in') { this.turnIn(p, it); return true; }
    if (it.id === 'zp_turn_out') { this.turnOut(p, it); return true; }
    return false;
  }

  /** Касса: суточный билет. Бонусы Выставки — за сам вход (Entry.through) */
  kassa(p: Player, it: Interactable) {
    if (this.free()) { this.deny(p, it, 'Касса закрыта: вход свободный. На окошке записка «Проходите»'); return; }
    if (this.m.towns.m11.on && !TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0)) { this.room.give(p, { zavtra_ticket: 1 }, 'Директор, по приглашению'); return; }   // представителям конструктора билет бесплатно
    if (TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0)) { this.deny(p, it, 'Билет уже есть — турникеты прямо по ходу'); return; }
    const why = this.room.legends.zavtra.buyTicket(p); if (why) this.deny(p, it, why);
  }

  /** Бочка кваса перед Аркой: кружка за крышки лечит немного; квасница отвечает по кругу */
  private kvassN = 0;
  kvass(p: Player, it: Interactable) {
    const c = KVASS_CUP;
    if ((p.inv.caps ?? 0) < c.cost) { this.deny(p, it, `Нужно ${c.cost} крышки. Квасница: «В долг не наливаю»`); return; }
    p.inv.caps -= c.cost; if (p.inv.caps <= 0) delete p.inv.caps;
    p.hp = Math.min(p.maxHp, p.hp + c.hp); this.room.sendInv(p);
    this.room.fx.push({ k: 'say', who: c.who, text: c.lines[this.kvassN++ % c.lines.length], near: [it.x, it.z, 30] });
  }

  /** Кафе Проспекта: «Луна» — за крышки, «Родник» — газировка без сиропа даром (prospekt.ts CAFE_MENU) */
  private cafeN = 0;
  cafe(p: Player, it: Interactable) {
    const c = CAFE_MENU[it.id];
    if ((p.inv.caps ?? 0) < c.cost) { this.deny(p, it, `Нужно ${c.cost} крышек. ${c.who}: «В долг не наливаю, у меня ревизия»`); return; }
    if (c.cost) { p.inv.caps -= c.cost; if (p.inv.caps <= 0) delete p.inv.caps; }
    p.hp = Math.min(p.maxHp, p.hp + c.hp); this.room.sendInv(p);
    this.room.fx.push({ k: 'say', who: c.who, text: c.lines[this.cafeN++ % c.lines.length], near: [it.x, it.z, 20] });
  }

  /** После Открытия турникеты подняты: воля Лучинского, Сто первый или темнота (Z14) */
  free() { return ['free', 'revolution', 'blackout'].includes(String(this.room.legends.get('opening_outcome') ?? '')); }
  /** Вход через турникет: часы работы, билет или пропуск, досмотр оружия (рамка) */
  turnIn(p: Player, it: Interactable) {
    const restDay = this.room.legends.get('m11_sun') === 'rest' && this.room.legends.get('m11_rest_day') === this.room.worldDay;
    const open = this.free(), guest = this.m.towns.m11.on || restDay || open, free = !!this.m.flags.m11_regulator || restDay || open;   // по делу и в санитарный день пускают и ночью, и без билета
    if (!guest && isBetween(this.room.worldTime, ...PLATEAU_CLOSED)) { this.deny(p, it, 'Выставка закрыта с 23:00 до 09:00. Постовой: «Приходите завтра, товарищи!»'); return; }
    if (!free && !TURNSTILE_PASSES.some(id => (p.inv[id] ?? 0) > 0)) { this.deny(p, it, (p.inv.expo_car_pass ?? 0) > 0 ? 'Турникет мигает красным: пропуск на машину — не билет. Билет — в кассе слева от Арки' : 'Турникет мигает красным: нужен билет — касса слева от Арки'); return; }
    if (!NO_FRISK_PASSES.some(id => (p.inv[id] ?? 0) > 0)) this.frisk(p);
    this.m.travel(p, it); this.entry.through(p); this.opening.passed();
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
    if (!this.free()) this.quests.armory.frame(p);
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

  /** Сцена перехода дошла до середины: напарник-робот, стоявший рядом, переходит вместе с игроком; при спуске в долину возвращаем оружие */
  arrive(p: Player, it: Interactable) {
    this.entry.arrive(p, it);
    if (!it.to || !/^(zp|zn|zr|zh_out|zh_up|zavtra_p|expo_rail)_/.test(it.id)) return;
    if (it.id.startsWith('expo_rail_down')) this.giveBack(p);
    const k = this.room.klod?.body; if (!k || this.room.garage.of(k.id)) return;
    if (Math.hypot(k.s.x - it.x, k.s.z - it.z) < 35) k.behind(p);
  }
}
