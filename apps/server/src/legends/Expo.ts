// Въезд в «Прогресс» (решение Р1, docs/locations/progress-v2.md): только на машине и по пропуску.
// Машина встала у шлагбаума КПП «Серпантин» → сержант смотрит пропуска у всех в машине → шлагбаум и ворота Арки открываются,
// машина сама едет по эстакаде и всем четырём плечам Серпантина до верхних ворот (сцена, баги #107, #076) → короткое затемнение →
// машина с людьми (и Клод, если шёл рядом) стоит наверху, на улице Сто первого. Вниз — через верхний пост: затемнение, машина
// появляется у верхних ворот Серпантина и спускается до КПП. Сервер ведёт машину по пути (serpDriveAt) — все видят одно;
// клиент по сообщению 'serp' знает путь заранее и не предсказывает руль. Без машины вниз отвозит служебный грузовик.
// Пеших к шлагбауму не пускают: окрик. Данные — packages/shared/src/legends/expo.ts и serpentine.ts
import { EXPO_KPP, EXPO_TOP, EXPO_TRANSIT, EXPO_TRUCK_T, EXPO_DWELLERS, SERP_FADE, hasExpoPass, inExpoZone, groundAt, serpDriveAt, serpDriveTime, PS } from '@db/shared';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';
import type { Car } from '../Garage.ts';

type Dir = 'up' | 'down';
const SGT = 'Сержант Гладких', TOP = 'Ефрейтор Мокеева';
const LABEL: Record<Dir, string> = { up: 'Серпантин · двенадцать километров вверх по скале', down: 'Серпантин · вниз, в долину' };
const at = (id: string) => EXPO_DWELLERS.find(d => d.id === id)!;

export class Expo {
  constructor(private m: Mission, private room: WorldRoom) {}
  /** Машина → когда снова можно ехать через пост (чтобы не крутило туда-сюда) */
  private cool = new Map<number, number>();
  /** Сцены Серпантина: машина едет по пути; t0 — начало пути, fade — затемнение уже дано, there — вниз: машина уже в долине */
  private going: { car: Car; dir: Dir; t0: number; from: [number, number]; fade: boolean; there: boolean; ids: string[] }[] = [];
  private walk: { ids: string[]; at: number }[] = [];
  private shoutAt = -1e9; private denyAt = -1e9;

  private say(who: string, text: string, [x, z]: [number, number], r = 28) { this.room.fx.push({ k: 'say', who, text, near: [x, z, r] }); }
  private riders(c: Car): Player[] { return c.seats.map(id => this.room.players.get(id)).filter((p): p is Player => !!p); }

  update() {
    const t = this.m.t;
    for (const g of this.going) this.step(g, t);
    this.going = this.going.filter(g => g.car.held);
    for (const w of this.walk.filter(w => t >= w.at)) this.walkDown(w.ids);
    this.walk = this.walk.filter(w => t < w.at);
    for (const c of this.room.garage.cars) {
      if (c.gone || c.fuse || (this.cool.get(c.id) ?? -1e9) > t) continue;
      const ps = this.riders(c); if (!ps.length) continue;
      if (inExpoZone(EXPO_KPP.car, c.s.x, c.s.z)) {
        if (ps.some(p => hasExpoPass(p.inv))) this.start(c, 'up', ps);
        else if (t - this.denyAt > 8) {
          this.denyAt = t;
          this.say(SGT, 'Стоп! Пропуск. Нет пропуска — разворачивайтесь. Есть крышки — выходите, поговорим.', [EXPO_KPP.x, 350]);
          this.room.fx.push({ k: 'deny', id: 'expo_kpp', text: 'Шлагбаум закрыт: нужен пропуск. Сержант у будки продаёт суточный' });
        }
      } else if (inExpoZone(EXPO_TOP.car, c.s.x, c.s.z)) this.start(c, 'down', ps);
    }
    // пеший у шлагбаума — окрик (ворота и шлагбаум его всё равно не пустят)
    if (t - this.shoutAt > 14 && [...this.room.players.values()].some(p => p.state === PS.Ok && !this.room.garage.of(p.id) && inExpoZone(EXPO_KPP.foot, p.s.x, p.s.z))) {
      this.shoutAt = t;
      this.say(SGT, 'Пешим наверх нельзя! Двенадцать километров по скале, вас первая же машина снесёт. Приезжайте на колёсах.', [EXPO_KPP.x, 350]);
    }
  }

  private start(c: Car, dir: Dir, ps: Player[]) {
    const t = this.m.t, ids = ps.map(p => p.id), from: [number, number] = [c.s.x, c.s.z];
    this.cool.set(c.id, t + EXPO_TRANSIT + 6);
    // вниз: сначала затемнение на плато, на его середине машина появляется у верхних ворот Серпантина в долине
    const lead = dir === 'down' ? SERP_FADE / 2 : 0;
    this.going.push({ car: c, dir, t0: t + lead, from, fade: false, there: dir === 'up', ids });
    c.held = true; c.s = { ...c.s, vx: 0, vy: 0, vz: 0, steer: 0 };
    this.room.fx.push({ k: 'serp', car: c.id, dir, lead, ...(dir === 'up' ? { from } : {}) });
    if (dir === 'down') this.room.fx.push({ k: 'transit', ids, label: LABEL[dir], t: SERP_FADE });
    if (dir === 'up') this.say(SGT, ps.some(p => p.inv.expo_guest_pass) ? 'Представители конструктора. Поднять шлагбаум! Счастливого пути.' : 'Пропуск в порядке. Поднять шлагбаум! Наверху стволы — в камеру хранения.', [EXPO_KPP.x, 350]);
    else this.say(TOP, 'Ворота! Выпускаю вниз.', [at('expo_top').x, at('expo_top').z]);
  }

  /** Шаг сцены: машина на пути; вверх у верхних ворот — затемнение и улица Сто первого; вниз — до места у КПП */
  private step(g: Expo['going'][number], t: number) {
    const c = g.car; if (c.gone || c.fuse) { c.held = false; return; }
    const tt = t - g.t0, end = serpDriveTime(g.dir), p = serpDriveAt(g.dir, tt, g.dir === 'up' ? g.from : undefined);
    if (!g.there) { if (t < g.t0) return; g.there = true; this.move(c, 'down', p); }
    c.s = { ...c.s, x: p.x, y: p.y + 0.05, z: p.z, yaw: p.yaw, vx: p.vx, vy: p.vy, vz: p.vz, steer: 0, ground: false };
    if (g.dir === 'up' && !g.fade && tt >= end - SERP_FADE / 2) { g.fade = true; this.room.fx.push({ k: 'transit', ids: g.ids, label: LABEL.up, t: SERP_FADE }); }
    if (tt < end) return;
    c.held = false;
    if (g.dir === 'up') { this.move(c, 'up'); this.follow(c, g.from); return; }
    const to = EXPO_KPP.back; c.s = { ...c.s, x: to.x, z: to.z, y: groundAt(to.x, to.z) + 0.1, yaw: to.yaw, vx: 0, vy: 0, vz: 0, ground: true }; c.safe = { ...c.s };
    this.follow(c, g.from); this.m.sync();
  }
  /** Машина и все, кто в ней, — по ту сторону Серпантина (вверх — после сцены, вниз — в начале). Клод, шедший рядом, — следом */
  private move(c: Car, dir: Dir, at?: { x: number; y: number; z: number; yaw: number }) {
    const to = at ?? EXPO_TOP.up;
    c.s = { ...c.s, x: to.x, z: to.z, y: at ? at.y + 0.05 : groundAt(to.x, to.z) + 0.1, yaw: to.yaw, vx: 0, vy: 0, vz: 0, steer: 0, ground: !at };
    c.safe = { ...c.s };
    c.seats.forEach((id, i) => { const p = this.room.players.get(id) ?? this.room.pals.find(l => l.id === id); if (p) this.room.garage.seat(p, c, i); });
    if (dir === 'down') for (const p of this.riders(c)) this.m.plateau.giveBack(p);   // сданное на Арке не остаётся наверху
    this.m.sync();
  }

  /** Клод, шедший рядом с машиной там, откуда она уехала, — следом за отрядом */
  private follow(c: Car, from: [number, number]) {
    const lead = this.riders(c)[0], k = this.room.klod?.body;
    if (lead && k && !this.room.garage.of(k.id) && Math.hypot(k.s.x - from[0], k.s.z - from[1]) < 30) k.behind(lead);
  }

  /** Служебный грузовик: всех, кто стоит у верхнего поста, — вниз к будке КПП */
  private walkDown(ids: string[]) {
    const [x0, z0] = EXPO_TOP.walkDown;
    ids.forEach((id, i) => {
      const p = this.room.players.get(id); if (!p || p.state !== PS.Ok) return;
      this.m.teleport(p, [x0 - (i % 2) * 1.2, z0 - Math.floor(i / 2) * 1.2]); p.s.yaw = -Math.PI / 2;
      this.room.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      this.m.plateau.giveBack(p);
    });
    const lead = this.room.players.get(ids[0]), k = this.room.klod?.body, [tx, tz] = EXPO_TOP.truck;
    if (lead && k && !this.room.garage.of(k.id) && Math.hypot(k.s.x - tx, k.s.z - tz) < 40) k.behind(lead);
    this.m.sync();
  }

  /** Исходы разговоров с сержантом и ефрейтором. true — обработано */
  dialogEnd(end: string, sp: Player | undefined): boolean {
    const near = (id: string, r: number) => { const d = at(id); return [...this.room.players.values()].filter(p => p.state === PS.Ok && Math.hypot(p.s.x - d.x, p.s.z - d.z) < r); };
    if (end === 'expo_list') {
      this.m.flags.expo_listed = true;
      for (const p of this.room.players.values()) if (!p.inv.expo_guest_pass) this.room.give(p, { expo_guest_pass: 1 }, SGT);
      this.room.giveXp(25, 'Гостевой список Дирекции'); this.m.sync(); this.room.saveAll(); return true;
    }
    if (end === 'expo_buy') {
      const ps = near('expo_sgt', 14); if (sp && !ps.includes(sp)) ps.push(sp);
      for (const p of ps) this.room.give(p, { expo_car_pass: 1 }, SGT);   // только въезд: билет на Выставку — в кассе у Арки (#121)
      return true;
    }
    if (end === 'expo_truck') {
      const ps = near('expo_top', 12); if (sp && !ps.includes(sp)) ps.push(sp);
      const ids = ps.map(p => p.id);
      this.room.fx.push({ k: 'transit', ids, label: 'Служебный грузовик · вниз по Серпантину, в кузове', t: EXPO_TRUCK_T });
      this.walk.push({ ids, at: this.m.t + EXPO_TRUCK_T / 2 });
      return true;
    }
    return false;
  }
}
