// Машины на сервере: посадка и места, езда (физика — shared/vehicles.ts), удары, наезды, прочность, пожар и взрыв, ремонт.
// Водитель предсказывает свою машину сам; остальные видят её по снимкам. См. docs/systems/vehicles.md
import { skillValue, carNpcs, garageShut, fireCarDead, FIRE_CAR, FIRE_CAR_DEAD, HAUL, CARS, CAR_BACK, CAR_ENTER, CAR_FIX, CAR_FUSE, CH1_LAST, ES, IDLE_CAR, INPUT_DT, NPCS, PARKING, PS, SERVER_HZ, WORLD, blastDamage, carBlobs, carLocal, carObstacles, carSpeed, carState, carStep, crashDamage,
  floorAt, levelAt, terrainAt, pushFromCar, pushOut, ramDamage, seatPos, type Blob, type CarDef, type CarInput, type CarState, type CarType, type SnapCar } from '@db/shared';
import type { Player, WorldRoom } from './WorldRoom.ts';

const DT = 1 / SERVER_HZ, r3 = (v: number) => Math.round(v * 1000) / 1000;
export interface Car {
  id: number; type: CarType; def: CarDef; s: CarState; hp: number; seats: string[]   // '' — свободно
  /** горит, секунд до взрыва; взорвана, секунд до новой */ fuse: number; gone: number
  input: CarInput; bump: Map<number, number>; safe: CarState; safeT: number; crashT: number; hornT: number; driver: string; /** ввод Клода за рулём на этот тик */ pilot: CarInput | null
  /** машину ведёт сцена (Серпантин, legends/Expo.ts): руль и педали не слушаются, выйти и сесть нельзя */ held?: boolean
}

export class Garage {
  cars: Car[] = PARKING.map((p, i) => ({ id: i + 1, type: p.type, def: CARS[p.type], s: carState(p.x, p.z, p.yaw), hp: CARS[p.type].hp, seats: CARS[p.type].seats.map(() => ''), fuse: 0, gone: 0,
    input: IDLE_CAR, bump: new Map(), safe: carState(p.x, p.z, p.yaw), safeT: 0, crashT: 0, hornT: 0, driver: '', pilot: null }));
  private npcs: Blob[] = [];
  constructor(private room: WorldRoom) {}
  get on() { return (this.room.mission?.stage ?? 0) > CH1_LAST; }
  of(id: string): [Car, number] | null { for (const c of this.cars) { const i = c.seats.indexOf(id); if (i >= 0) return [c, i]; } return null; }
  /** Помехи для машины: остальные машины и жители Пустоши (их не сбить) */
  blobs(c: Car): Blob[] { return [...this.cars.filter(o => o !== c && !o.gone).flatMap(o => carBlobs(o.s, o.def)), ...this.jam.flatMap(j => carBlobs(j, j.def)), ...this.npcs]; }
  /** Машины сцен: фургон-глушилка у «Волны» (Efir.ts), караван Синдиката (H1.ts). В них упираются, как в машину */
  private get jam() { const v = this.room.legends?.mednogorsk?.efir.body(); return [...(v ? [v] : []), ...(this.room.mission?.towns?.h1.bodies() ?? []), ...(this.room.mission?.towns?.h2.bodies() ?? []), ...(this.room.mission?.towns?.h3?.bodies() ?? []), ...(this.room.mission?.towns?.derby?.bodies() ?? [])]; }

  /** E: сесть в ближайшую (первый — за руль), в машине — выйти */
  toggle(p: Player) {
    const mine = this.of(p.id); if (mine) { if (mine[0].held) { this.room.fx.push({ k: 'deny', id: p.id, text: 'На ходу не выйти — машина едет по Серпантину' }); return; } this.leave(p.id); return; }
    if (p.carrying === HAUL) { this.room.mission?.towns.haulOf(p.id)?.load(p); return; }   // груз ограбления — в кузов
    if (!this.on || p.state !== PS.Ok || p.carrying || p.carriedBy || p.use || p.ride) return;
    const near = this.cars.filter(c => !c.gone && !c.fuse && !c.held && this.gap(c, p.s.x, p.s.z) < CAR_ENTER && c.seats.includes('') && !garageShut(c.s, p.s)).sort((a, b) => +this.dead(a) - +this.dead(b) || this.gap(a, p.s.x, p.s.z) - this.gap(b, p.s.x, p.s.z))[0];
    if (!near) return;
    if (this.dead(near)) { this.room.fx.push({ k: 'deny', id: p.id, text: FIRE_CAR_DEAD }); return; }
    if (this.room.power.of(p.id)) { this.room.fx.push({ k: 'deny', id: p.id, text: 'В силовой броне в машину не влезть. J — выйти из брони' }); return; }
    if (Math.abs(carSpeed(near.s)) > 4) { this.room.fx.push({ k: 'deny', id: p.id, text: 'Сначала пусть остановится' }); return; }
    const i = near.seats.indexOf(''); near.seats[i] = p.id; p.pulse = null; p.swing = null; this.seat(p, near, i);
    this.room.fx.push({ k: 'car', id: near.id, by: p.id, what: 'in' });
  }
  /** Машина не на ходу (пожарный пикап до ремонта) */
  dead(c: Car) { return fireCarDead(c.id, f => !!this.room.mission?.knows(f)); }
  gap(c: Car, x: number, z: number) { const [a, b] = carLocal(c.s, x, z); return Math.hypot(Math.max(0, Math.abs(a) - c.def.hw), Math.max(0, Math.abs(b) - c.def.hl)); }
  /** Выйти: к свободному борту, на ходу — по инерции кубарем */
  leave(id: string, thrown = false) {
    const at = this.of(id); if (!at) return; const [c, i] = at; c.seats[i] = ''; if (i === 0) c.input = IDLE_CAR;
    const who = this.room.players.get(id) ?? this.room.pals.find(l => l.id === id); if (!who) return;
    const side = c.def.seats[i].x > 0 ? 1 : -1, cs = Math.cos(c.s.yaw), sn = Math.sin(c.s.yaw); let best: [number, number] = [c.s.x, c.s.z], err = Infinity;
    for (const [a, b] of [[side * (c.def.hw + 0.55), c.def.seats[i].z], [-side * (c.def.hw + 0.55), c.def.seats[i].z], [0, -c.def.hl - 0.6], [0, c.def.hl + 0.6]]) {
      const n = { x: c.s.x + cs * a - sn * b, z: c.s.z - sn * a - cs * b, y: c.s.y }, x = n.x, z = n.z; pushOut(n, WORLD.boxes, 0.35); const e = Math.hypot(n.x - x, n.z - z); if (e < err - 0.01) { err = e; best = [n.x, n.z]; }
    }
    who.s = { ...who.s, x: best[0], z: best[1], y: c.s.y + (thrown ? 0.6 : 0), vx: c.s.vx * 0.6, vz: c.s.vz * 0.6, vy: thrown ? 4 : 0, ground: false };
    const v = Math.hypot(c.s.vx, c.s.vz); if (!thrown && v > 9 && 'heroId' in who) this.room.hurt(who, (v - 8) * 2.5, -1);
    this.room.fx.push({ k: 'car', id: c.id, by: id, what: 'out' });
  }
  /** F: следующее свободное место */
  swap(p: Player) { const at = this.of(p.id); if (!at) return; const [c, i] = at; for (let k = 1; k < c.seats.length; k++) { const j = (i + k) % c.seats.length; if (!c.seats[j]) { c.seats[i] = ''; c.seats[j] = p.id; if (i === 0) c.input = IDLE_CAR; this.seat(p, c, j); return; } } }
  seat(p: { s: Player['s'] }, c: Car, i: number) { const [x, y, z] = seatPos(c.s, c.def.seats[i]); p.s = { ...p.s, x, y, z, vx: c.s.vx, vy: 0, vz: c.s.vz, ground: true }; }
  horn(p: Player) {
    const at = this.of(p.id); if (!at || at[1] !== 0 || at[0].hornT > 0) return; const c = at[0]; c.hornT = c.id === FIRE_CAR ? 3 : 0.8; this.room.fx.push({ k: 'car', id: c.id, by: p.id, what: 'horn' });
    for (const e of this.room.enemies) if (!e.passive && !e.ally && Math.hypot(e.x - c.s.x, e.z - c.s.z) < 45) if (this.room.senses.has(e)) this.room.senses.hear(e, c.s.x, c.s.z, 45); else e.alert = Math.max(e.alert, 6);   // сигналят — значит, ужин приехал
  }
  /** Удержание R: застряла — вернуть туда, где ехала нормально. При любом корпусе и без стали */
  unstick(p: Player) {
    const at = this.of(p.id); if (!at || at[1] !== 0 || at[0].held || Math.abs(carSpeed(at[0].s)) > 1) return; const c = at[0];
    c.s = { ...c.safe, vx: 0, vy: 0, vz: 0, steer: 0 };
  }
  /** R: починить сталью из сумки */
  fix(p: Player) {
    const at = this.of(p.id); if (!at || Math.abs(carSpeed(at[0].s)) > 1) return; const c = at[0];
    if (c.hp < c.def.hp - 1) {
      if ((p.inv[CAR_FIX.item] ?? 0) < CAR_FIX.n) { this.room.fx.push({ k: 'deny', id: p.id, text: `Ремонт: нужна сталь ×${CAR_FIX.n}` }); return; }
      this.room.take(p, CAR_FIX.item, CAR_FIX.n); c.hp = Math.min(c.def.hp, c.hp + c.def.hp * CAR_FIX.hp); c.fuse = 0; this.room.fx.push({ k: 'car', id: c.id, by: p.id, what: 'fix' });
    }
  }
  /** Круги кузова: по ним машина стукается о другие */
  shape(c: { s: CarState; def: CarDef }): Blob[] { return carBlobs(c.s, c.def); }
  hurt(c: Car, dmg: number) { dmg *= this.room.mission?.towns?.derby?.soft(c) ?? 1; if (c.gone || c.fuse || dmg <= 0) return; c.hp = Math.max(0, c.hp - dmg); if (c.hp <= 0) { c.fuse = CAR_FUSE; this.room.fx.push({ k: 'car', id: c.id, by: '', what: 'fire' }); } }
  boom(c: Car) {
    const { x, z, y } = c.s, ids = c.seats.filter(Boolean), by = c.driver; this.room.fx.push({ k: 'boom', x, y: y + 0.6, z, by, hits: 0 }); this.room.barrels.near(x, z, by);
    for (const id of ids) { this.leave(id, true); const p = this.room.players.get(id); if (p) this.room.hurt(p, 90, -1); }
    c.gone = CAR_BACK; c.fuse = 0; c.input = IDLE_CAR; const killer = this.room.players.get(by);
    for (const e of this.room.enemies) { const d = blastDamage(Math.hypot(e.x - x, e.z - z) * 0.7, 60) * 1.6; if (d > 0 && e.state !== ES.Dead && !e.ally && killer) this.room.damageEnemy(killer, e, d, 'торс', false); }
    for (const p of this.room.players.values()) if (!ids.includes(p.id)) { const d = blastDamage(Math.hypot(p.s.x - x, p.s.z - z), 40) * 0.5; if (d > 0) this.room.hurt(p, d, -1); }
    for (const o of this.cars) if (o !== c && !o.gone) this.hurt(o, blastDamage(Math.hypot(o.s.x - x, o.s.z - z) * 0.6, 60));
  }
  /** Умелый водитель бережёт кузов: навык «Вождение» снимает до 30% урона от ударов, перк за М03 — ещё четверть. Физику не трогает */
  care(c: Car) {
    const p = this.room.players.get(c.seats[0] || c.driver);
    return (1 - 0.3 * Math.min(100, p ? skillValue(p.profile, 'Вождение') : 0) / 100) * (this.room.legends?.flags.perk_driving ? 0.75 : 1);
  }
  /** Шаг машины от ввода водителя (1/60 с) — вызывает комната, когда разбирает его очередь */
  drive(c: Car, inp: CarInput) {
    if (c.held) { c.input = IDLE_CAR; return; }
    const hit = { hit: 0, land: 0, blob: 0 }; c.input = inp; c.s = carStep(c.s, c.fuse ? { ...inp, mz: 0, sprint: false } : inp, INPUT_DT, c.def, this.blobs(c), hit);
    const v = Math.max(hit.hit, hit.blob, hit.land * 0.8); if (v < 3 || c.crashT > 0) return; c.crashT = 0.35; const d = crashDamage(v);
    this.hurt(c, d.car * this.care(c)); if (v > 5) this.room.fx.push({ k: 'car', id: c.id, by: c.seats[0], what: hit.land * 0.8 >= v ? 'land' : 'crash', v: r3(v) });
    if (d.men) for (const id of c.seats) { const p = this.room.players.get(id); if (p) this.room.hurt(p, d.men, -1); }
  }

  update() {
    if (!this.on) { carObstacles.length = 0; return; }
    this.npcs = carNpcs(this.room.mission!.stage);
    for (const c of this.cars) {
      if (c.gone > 0) { if ((c.gone -= DT) <= 0) { const p = PARKING[c.id - 1]; c.gone = 0; c.s = carState(p.x, p.z, p.yaw); c.safe = c.s; c.hp = c.def.hp; } continue; }
      if (c.fuse > 0 && (c.fuse -= DT) <= 0) { this.boom(c); continue; }
      c.crashT -= DT; c.hornT -= DT;
      const d = this.room.players.get(c.seats[0]); if (d) c.driver = d.id;
      else if (c.pilot) c.driver = c.seats.find(id => this.room.players.has(id)) ?? '';   // ведёт Клод — сбитые на счету пассажира
      if (!d || d.offline) { const inp = c.pilot ?? { ...IDLE_CAR, jump: true }; this.drive(c, inp); this.drive(c, inp); }   // без водителя — на ручнике
      c.pilot = null;
      const v = Math.hypot(c.s.vx, c.s.vz);
      if (v > 4 && c.s.ground && c.crashT < -1 && (c.safeT += DT) > 1.5) { c.safeT = 0; c.safe = { ...c.s }; }
      // наезд: отбрасываем и раним; свои и мирные просто отходят в сторону
      const killer = this.room.players.get(c.driver);
      for (const e of this.room.enemies) {
        if (e.state === ES.Dead || e.def.fly || Math.abs(e.x - c.s.x) > 4 || Math.abs(e.z - c.s.z) > 4) continue;
        const was = { x: e.x, z: e.z, y: terrainAt(e.x, e.z) }; if (!pushFromCar(was, c.s, c.def, e.def.r ?? 0.32, v)) continue;
        const dmg = e.ally ? 0 : ramDamage(v), now = this.room.now();
        if (dmg && killer && now > (c.bump.get(e.id) ?? 0)) {
          c.bump.set(e.id, now + 600); this.room.push(e, c.s.vx / v * Math.min(5, v * 0.3), c.s.vz / v * Math.min(5, v * 0.3)); e.stun = Math.max(e.stun, 1); this.room.fx.push({ k: 'car', id: c.id, by: c.driver, what: 'ram', v: r3(v) });
          const heavy = Math.min(1, e.maxHp / 400); c.s.vx *= 1 - 0.25 * heavy - 0.05; c.s.vz *= 1 - 0.25 * heavy - 0.05; this.hurt(c, 4 + heavy * v * 2); this.room.damageEnemy(killer, e, dmg, 'торс', false, 'car');
        }
        if (!e.def.static && e.hp > 0) { e.x = was.x; e.z = was.z; pushOut(e, WORLD.boxes, 0.35); }
      }
      if (c.bump.size > 40) c.bump.clear();
      for (const p of [...this.room.players.values(), ...this.room.pals]) if (!c.seats.includes(p.id) && !p.carriedBy && pushFromCar(p.s, c.s, c.def, 0.35, v)) {
        pushOut(p.s, WORLD.boxes, 0.35);
        const now = this.room.now(), mateKey = -1000 - (p.id.charCodeAt(0) || 1);
        if (v > 4 && killer && 'heroId' in p && p.id !== killer.id && now > (c.bump.get(mateKey) ?? 0)) {
          c.bump.set(mateKey, now + 1500);
          this.room.achievements.onCarHitMate(killer);
        }
      }
    }
    // сидящие едут вместе с машиной
    for (const c of this.cars) c.seats.forEach((id, i) => { if (!id) return; const p = this.room.players.get(id); if (p) { if (p.state !== PS.Ok) this.leave(id); else this.seat(p, c, i); } else if (this.room.pals.some(l => l.id === id)) { const l = this.room.pals.find(l => l.id === id)!; this.seat(l, c, i); l.s.yaw = c.s.yaw; } else c.seats[i] = ''; });
    carObstacles.length = 0; for (const c of this.cars) if (!c.gone) carObstacles.push({ id: c.id, x: c.s.x, y: c.s.y, z: c.s.z, yaw: c.s.yaw, def: c.def, v: Math.hypot(c.s.vx, c.s.vz) });
    carObstacles.push(...this.jam);
  }
  /** Высадить всех и вернуть машины на места (чекпоинт, новая игра) */
  reset() { for (const c of this.cars) this.resetOne(c.id); }
  /** Высадить всех из одной машины и вернуть её на родную стоянку */
  resetOne(carId: number): Car | null {
    const c = this.cars.find(x => x.id === carId); if (!c) return null;
    for (const id of [...c.seats]) if (id) this.leave(id);
    const p = PARKING[c.id - 1];
    c.s = carState(p.x, p.z, p.yaw); c.safe = c.s; c.hp = c.def.hp; c.fuse = c.gone = 0; c.input = IDLE_CAR; c.held = false;
    return c;
  }
  /** Починить машину и потушить (если горела/взорвана — вернуть в строй на месте) */
  repair(carId: number): Car | null {
    const c = this.cars.find(x => x.id === carId); if (!c) return null;
    c.hp = c.def.hp; c.fuse = 0; c.gone = 0;
    return c;
  }
  /** Телепорт существующей машины к точке (игроку), не спавня новую */
  bringTo(carId: number, x: number, z: number, yaw: number): { ok: boolean; error?: string; car?: Car } {
    if (!this.on) return { ok: false, error: 'Машины появляются после выхода в долину (глава 2)' };
    if (levelAt(x) !== 4) return { ok: false, error: 'Машины ездят только по поверхности долины' };
    const c = carId > 0
      ? this.cars.find(v => v.id === carId)
      : [...this.cars].sort((a, b) => Math.hypot(a.s.x - x, a.s.z - z) - Math.hypot(b.s.x - x, b.s.z - z))[0];
    if (!c) return { ok: false, error: 'Машина не найдена' };
    for (const id of [...c.seats]) if (id) this.leave(id);
    const others = this.cars.filter(o => o !== c && !o.gone);
    const fits = (cx: number, cz: number, cyaw: number): boolean => {
      if (levelAt(cx) !== 4) return false;
      const y = Math.max(terrainAt(cx, cz), floorAt(cx, cz));
      const blobs = carBlobs({ x: cx, z: cz, yaw: cyaw }, c.def);
      for (const b of blobs) {
        const probe = { x: b.x, z: b.z, y };
        pushOut(probe, WORLD.boxes, b.r + 0.15);
        if (Math.hypot(probe.x - b.x, probe.z - b.z) > 0.08) return false;
        for (const o of others) {
          for (const ob of carBlobs(o.s, o.def)) {
            if (Math.hypot(b.x - ob.x, b.z - ob.z) < b.r + ob.r + 0.3) return false;
          }
        }
      }
      return true;
    };
    // Ставим машину сбоку/впереди от игрока, чтобы он сразу её видел и не застрял внутри
    const cyaw = yaw + Math.PI / 2;
    let placed: [number, number] | null = null;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const pref: [number, number][] = [
      [x + fx * 5.2, z + fz * 5.2],
      [x + Math.cos(yaw) * 4.8, z - Math.sin(yaw) * 4.8],
      [x - Math.cos(yaw) * 4.8, z + Math.sin(yaw) * 4.8],
    ];
    for (const [cx, cz] of pref) { if (fits(cx, cz, cyaw)) { placed = [cx, cz]; break; } }
    if (!placed) {
      outer: for (let r = 4.5; r <= 16; r += 2) {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r;
          if (fits(cx, cz, cyaw)) { placed = [cx, cz]; break outer; }
        }
      }
    }
    if (!placed) return { ok: false, error: 'Рядом с игроком нет свободного места для машины' };
    const [cx, cz] = placed, cy = Math.max(terrainAt(cx, cz), floorAt(cx, cz));
    c.gone = 0; c.fuse = 0; if (c.hp <= 0) c.hp = c.def.hp;
    c.s = { ...carState(cx, cz, cyaw), y: cy };
    c.safe = { ...c.s };
    c.input = IDLE_CAR;
    return { ok: true, car: c };
  }
  snap(): SnapCar[] {
    return this.on ? this.cars.filter(c => !c.gone).map((c): SnapCar => { const s = c.s, i = c.input; return [c.id, c.type, r3(s.x), r3(s.y), r3(s.z), r3(s.yaw), r3(s.vx), r3(s.vy), r3(s.vz), r3(s.steer), r3(s.nitro), r3(c.hp / c.def.hp),
      (s.ground ? 1 : 0) | (i.jump ? 2 : 0) | (i.sprint && i.mz < 0 && s.nitro > 0.01 ? 4 : 0) | (c.fuse ? 8 : 0) | (i.mz < 0 ? 16 : 0) | (i.mz > 0 ? 32 : 0), c.seats.map(x => x || 0)]; }) : [];
  }
}
