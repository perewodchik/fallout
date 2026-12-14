// Авторитетная комната мира: движение, бой (хитскан с лаг-компенсацией), гули, нокдаун и ревайв. См. docs/03-networking.md, docs/systems/combat.md
import { Room, type Client } from 'colyseus';
import { MAX_PLAYERS, SERVER_HZ, SNAP_HZ, MAX_INPUTS_PER_TICK, INPUT_DT, TRIM_COLORS, WORLD, step, spawnState, sanitize, animOf, pushOut,
  sanitizeLook, validateProfile, randomProfile, derived, skillValue, WEAPONS, ENEMIES, damage, rayBox, rayBody, bodyPart, levelOf,
  DOWN_TIME, REVIVE_TIME, REVIVE_HP, REVIVE_DIST, RESPAWN_TIME, DOWNED_SPEED, EYE, PS, ES,
  type PState, type Input, type MsgSnap, type MsgHello, type MsgRoster, type Look, type Profile, type Fx, type EnemyDef, type PlayerState, type EnemyState, type SnapEnemy } from '@db/shared';

interface Player {
  id: string; name: string; color: string; slot: number; s: PState; queue: Input[]; ack: number; crouch: boolean; aim: boolean
  look: Look; profile: Profile; level: number; xp: number
  hp: number; maxHp: number; state: PlayerState; timer: number; ammo: number; reloadT: number; nextShot: number; gunSkill: number
  revive: number; revivingId: string; reviveHeld: number; lastHurt: number
}
interface Enemy { id: number; def: EnemyDef; x: number; z: number; yaw: number; hp: number; maxHp: number; state: EnemyState; t: number; target: string; hist: { t: number; x: number; z: number }[] }

const LAG = Number(process.env.LAG_MS || 0);   // искусственный пинг (RTT) для проверки сетевого кода: по LAG/2 в каждую сторону
const later = (fn: () => void) => (LAG ? setTimeout(fn, LAG / 2) : fn());
const GOD = !!process.env.GOD_MODE;            // отладка и скриншоты: игроков не ранят
const TICK_MS = 1000 / SERVER_HZ, DT = 1 / SERVER_HZ;
const REWIND_MAX_MS = 350;
/** Масштаб от числа игроков (04-game-logic): ХП врагов и их число; дуэт — эталон */
const SCALE: Record<number, [number, number]> = { 1: [0.8, 0.75], 2: [1, 1], 3: [1.25, 1.3], 4: [1.5, 1.6] };
const BASE_GHOULS = 3;
const pistol = WEAPONS.pistol10;

export class WorldRoom extends Room {
  maxClients = MAX_PLAYERS;
  players = new Map<string, Player>();
  enemies: Enemy[] = [];
  nextEnemyId = 1;
  spawnCd = 5;                 // первые гули — через 5 с после входа: успеть осмотреться
  tick = 0;
  snapAcc = 0;
  fx: Fx[] = [];
  /** Отключить врагов (тесты движения/сети) */
  static noEnemies = !!process.env.NO_ENEMIES;
  static urls: string[] = [];
  static code = String(1000 + Math.floor(Math.random() * 9000));

  onCreate() {
    this.setPatchRate(null);                       // состояние шлём своими снимками, без схемы Colyseus
    this.onMessage('in', (client: Client, msg: any) => later(() => {
      const p = this.players.get(client.sessionId); if (!p || !Array.isArray(msg?.inputs)) return;
      for (const raw of msg.inputs.slice(0, 30)) { const i = sanitize(raw); if (i && i.seq > p.ack && !p.queue.some(q => q.seq === i.seq)) p.queue.push(i); }
      p.queue.sort((a, b) => a.seq - b.seq); if (p.queue.length > 60) p.queue.splice(0, p.queue.length - 60);
      if (typeof msg.aim === 'boolean') p.aim = msg.aim;
      if (typeof msg.revive === 'boolean') p.reviveHeld = msg.revive ? 1 : 0;
    }));
    this.onMessage('fire', (client: Client, msg: any) => later(() => this.fire(client.sessionId, msg)));
    this.onMessage('reload', (client: Client) => later(() => this.reload(client.sessionId)));
    this.onMessage('ping', (client: Client, msg: any) => later(() => { const st = Date.now(); later(() => client.send('pong', { t: msg?.t, st })); }));   // туда и обратно — по LAG/2
    this.setSimulationInterval(() => this.update(), 1000 / SERVER_HZ);
  }

  onJoin(client: Client, options: any) {
    const used = new Set([...this.players.values()].map(p => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const name = String(options?.name || '').replace(/\s+/g, ' ').trim().slice(0, 20) || `Житель ${slot + 1}`;
    const look = sanitizeLook(options?.look);
    // окантовка = цвет игрока; если такой уже занят — первый свободный (и сообщаем, чтобы не было путаницы на компасе)
    let note = '';
    const taken = new Set([...this.players.values()].map(p => p.color));
    if (taken.has(look.trim)) { const was = look.trim; look.trim = TRIM_COLORS.find(c => !taken.has(c))!; note = `${name}: окантовка ${was} занята — выдана ${look.trim}`; }
    // неверный ПРОФИЛЬ (подделка или старая версия клиента) — не отказываем во входе, выдаём случайный корректный
    const profile = validateProfile(options?.profile) ?? randomProfile();
    const maxHp = derived(profile).hp;
    const p: Player = { id: client.sessionId, name, color: look.trim, slot, s: spawnState(slot), queue: [], ack: -1, crouch: false, aim: false, look, profile, level: 1, xp: 0,
      hp: maxHp, maxHp, state: PS.Ok, timer: 0, ammo: pistol.mag, reloadT: 0, nextShot: 0, gunSkill: skillValue(profile, pistol.skill), revive: 0, revivingId: '', reviveHeld: 0, lastHurt: 0 };
    this.players.set(client.sessionId, p);
    const hello: MsgHello = { id: client.sessionId, urls: WorldRoom.urls, code: WorldRoom.code };
    client.send('hello', hello);
    this.sendRoster(note);
    console.log(`[мир] вошёл ${name} (${client.sessionId}), игроков: ${this.players.size}`);
  }

  onLeave(client: Client) {
    const p = this.players.get(client.sessionId); this.players.delete(client.sessionId); this.sendRoster();
    console.log(`[мир] вышел ${p?.name ?? client.sessionId}, игроков: ${this.players.size}`);
  }

  sendRoster(note = '') {
    const msg: MsgRoster = { players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, look: p.look, level: p.level, xp: p.xp, maxHp: p.maxHp })), ...(note ? { note } : {}) };
    this.broadcast('roster', msg);
  }
  now() { return this.tick * TICK_MS; }

  // ——— стрельба ———
  fire(id: string, msg: any) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok) return;
    const t = this.now();
    if (p.reloadT > 0 || p.ammo <= 0 || t < p.nextShot - 60) return;       // допуск 60 мс на джиттер сети
    const o = vec(msg?.o), d0 = vec(msg?.d); if (!o || !d0) return;
    const dl = Math.hypot(d0.x, d0.y, d0.z); if (dl < 0.5) return;
    const d = { x: d0.x / dl, y: d0.y / dl, z: d0.z / dl };
    const eye = { x: p.s.x, y: p.s.y + EYE * p.look.height, z: p.s.z };
    if (Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z) > 4.5) return;   // луч должен начинаться у стрелка (камера за плечом)
    p.ammo--; p.nextShot = Math.max(t, p.nextShot) + 1000 / pistol.rate;
    // начало — точка луча камеры, ближайшая к глазам: всё, что между камерой и стрелком, не задевается
    const t0 = Math.max(0, (eye.x - o.x) * d.x + (eye.y - o.y) * d.y + (eye.z - o.z) * d.z);
    const s = { x: o.x + d.x * t0, y: o.y + d.y * t0, z: o.z + d.z * t0 };
    let wall = pistol.range;
    for (const b of WORLD.boxes) wall = Math.min(wall, rayBox(s, d, b));
    wall = Math.min(wall, d.y < 0 ? s.y / -d.y : Infinity, d.y > 0 ? (7 - s.y) / d.y : Infinity);   // пол и потолок
    // лаг-компенсация: враги — там, где их видел стрелок (интерполяция на 100 мс назад + пинг), но не дальше 350 мс
    const vt = Math.max(t - REWIND_MAX_MS, Math.min(t, Number(msg?.vt) || t));
    let best: Enemy | null = null, bestT = wall, bestY = 0;
    for (const e of this.enemies) {
      if (e.state === ES.Dead) continue;
      const [x, z] = posAt(e, vt);
      const [ht, hy] = rayBody(s, d, x, 0, z, 1.8);
      if (ht < bestT) { best = e; bestT = ht; bestY = hy; }
    }
    const end: [number, number, number] = [r2(s.x + d.x * bestT), r2(s.y + d.y * bestT), r2(s.z + d.z * bestT)];
    this.fx.push({ k: 'shot', by: id, o: [r2(eye.x), r2(eye.y - 0.2), r2(eye.z)], e: end, hit: best ? 2 : bestT < pistol.range ? 1 : 0 });
    if (!best) return;
    const [part, mul] = bodyPart(bestY);
    const crit = Math.random() * 100 < p.profile.stats['УДЧ'];
    const dmg = damage(pistol, p.gunSkill, mul, crit, best.def.dt);
    best.hp -= dmg;
    if (best.state === ES.Idle) { best.state = ES.Chase; best.target = id; }
    const kill = best.hp <= 0;
    this.fx.push({ k: 'hit', by: id, eid: best.id, dmg: Math.round(dmg), part, crit, kill, name: best.def.name });
    if (kill) { best.hp = 0; best.state = ES.Dead; best.t = 8; this.giveXp(best.def.xp, best.def.name); }
  }
  reload(id: string) { const p = this.players.get(id); if (p && p.state === PS.Ok && p.reloadT <= 0 && p.ammo < pistol.mag) p.reloadT = pistol.reload; }

  /** Опыт за убийство — каждому полностью, кооп не делит (balance.md) */
  giveXp(amount: number, why: string) {
    this.fx.push({ k: 'xp', amount, why });
    for (const p of this.players.values()) {
      p.xp += amount; const lv = levelOf(p.xp);
      if (lv !== p.level) { p.level = lv; this.fx.push({ k: 'level', id: p.id, level: lv }); }
    }
    this.sendRoster();   // опыт меняется редко (убийства) — отряд целиком, полоса опыта обновится у всех
  }

  hurt(p: Player, dmg: number, from: number) {
    if (p.state !== PS.Ok || GOD) return;
    p.hp -= dmg; p.lastHurt = this.now();
    this.fx.push({ k: 'hurt', id: p.id, dmg, from });
    if (p.hp <= 0) { p.hp = 0; p.state = PS.Down; p.timer = DOWN_TIME; p.reloadT = 0; p.revive = 0; this.fx.push({ k: 'down', id: p.id }); }
  }

  // ——— враги ———
  updateEnemies() {
    const n = this.players.size; if (!n) { this.enemies = []; return; }
    const [hpK, countK] = SCALE[Math.min(4, n)];
    const alive = this.enemies.filter(e => e.state !== ES.Dead).length;
    this.spawnCd -= DT;
    if (!WorldRoom.noEnemies && alive < Math.round(BASE_GHOULS * countK) && this.spawnCd <= 0) { this.spawn(ENEMIES.ghoul, hpK); this.spawnCd = 4; }
    const targets = [...this.players.values()].filter(p => p.state === PS.Ok);
    for (const e of this.enemies) {
      e.hist.push({ t: this.now(), x: e.x, z: e.z }); if (e.hist.length > 16) e.hist.shift();
      if (e.state === ES.Dead) { e.t -= DT; continue; }
      // цель — ближайший стоящий на ногах: лежачих гули не добивают (у напарника есть шанс поднять)
      let tgt: Player | null = null, dist = Infinity;
      for (const p of targets) { const dd = Math.hypot(p.s.x - e.x, p.s.z - e.z); if (dd < dist && dd < e.def.aggro) { dist = dd; tgt = p; } }
      if (!tgt) { e.state = ES.Idle; e.target = ''; continue; }
      e.target = tgt.id;
      const dx = tgt.s.x - e.x, dz = tgt.s.z - e.z;
      e.yaw = Math.atan2(dx, dz);
      if (e.state === ES.Attack) {
        e.t -= DT;
        if (e.t <= 0) {
          if (dist < e.def.reach + 0.5) this.hurt(tgt, e.def.dmg * (0.85 + Math.random() * 0.3), e.id);
          e.state = ES.Chase; e.t = e.def.cooldown;
        }
        continue;
      }
      e.state = ES.Chase; e.t -= DT;
      if (dist < e.def.reach) { if (e.t <= 0) { e.state = ES.Attack; e.t = e.def.windup; this.fx.push({ k: 'atk', eid: e.id }); } continue; }
      const sp = e.def.speed * DT;
      e.x += (dx / dist) * sp; e.z += (dz / dist) * sp;
      // расталкиваются между собой, не проходят сквозь стены
      for (const o of this.enemies) if (o !== e && o.state !== ES.Dead) { const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz); if (od < 0.7 && od > 1e-4) { e.x += ox / od * (0.7 - od) * 0.5; e.z += oz / od * (0.7 - od) * 0.5; } }
      pushOut(e, WORLD.boxes, 0.35);
    }
    this.enemies = this.enemies.filter(e => e.state !== ES.Dead || e.t > 0);
  }
  spawn(def: EnemyDef, hpK: number) {
    // самая дальняя от игроков вентиляция
    let best = WORLD.vents[0], bd = -1;
    for (const v of WORLD.vents) { let m = Infinity; for (const p of this.players.values()) m = Math.min(m, Math.hypot(p.s.x - v[0], p.s.z - v[1])); if (m > bd) { bd = m; best = v; } }
    const hp = Math.round(def.hp * hpK);
    this.enemies.push({ id: this.nextEnemyId++, def, x: best[0] * 0.95, z: best[1] * 0.95, yaw: 0, hp, maxHp: hp, state: ES.Idle, t: 0, target: '', hist: [] });
  }

  update() {
    this.tick++;
    // движение: каждый тик (1/30 с) — до MAX_INPUTS_PER_TICK вводов по 1/60 с; нормальный клиент присылает ~2
    for (const p of this.players.values()) {
      const mul = p.state === PS.Ok ? 1 : p.state === PS.Down ? DOWNED_SPEED : 0;
      for (let n = 0; n < MAX_INPUTS_PER_TICK && p.queue.length; n++) { const i = p.queue.shift()!; p.s = step(p.s, i, INPUT_DT, WORLD.boxes, mul); p.ack = i.seq; p.crouch = i.crouch; }
      if (p.reloadT > 0) { p.reloadT -= DT; if (p.reloadT <= 0) { p.reloadT = 0; p.ammo = pistol.mag; } }
      if (p.state === PS.Down) { p.timer -= DT; if (p.timer <= 0) { p.state = PS.Dead; p.timer = RESPAWN_TIME; p.revive = 0; } }
      else if (p.state === PS.Dead) { p.timer -= DT; if (p.timer <= 0) this.respawn(p); }
    }
    this.updateRevives();
    this.updateEnemies();
    if (this.fx.length) { const fx = this.fx; this.fx = []; later(() => this.broadcast('fx', { fx })); }
    this.snapAcc += SNAP_HZ; if (this.snapAcc < SERVER_HZ) return; this.snapAcc -= SERVER_HZ;   // ровно SNAP_HZ снимков в секунду
    const snap: MsgSnap = { t: this.tick, acks: {}, p: [], e: [] };
    for (const p of this.players.values()) {
      snap.acks[p.id] = p.ack;
      snap.p.push([p.id, r3(p.s.x), r3(p.s.y), r3(p.s.z), r3(p.s.yaw), animOf(p.s.vx, p.s.vz, p.s.ground, p.crouch), r3(p.s.vx), r3(p.s.vy), r3(p.s.vz), p.s.ground ? 1 : 0,
        r2(p.hp / p.maxHp), p.state, p.ammo, p.reloadT > 0 ? 1 : 0, r2(p.revive / REVIVE_TIME), Math.ceil(p.timer), p.aim ? 1 : 0]);
    }
    for (const e of this.enemies) snap.e.push([e.id, e.def.id, r3(e.x), r3(e.z), r3(e.yaw), e.state, r2(e.hp / e.maxHp)] as SnapEnemy);
    later(() => this.broadcast('snap', snap));
  }

  /** Ревайв: держать E рядом с лежащим напарником 4 с; отпустил или отошёл — прогресс сбрасывается */
  updateRevives() {
    const downed = [...this.players.values()].filter(p => p.state === PS.Down);
    for (const d of downed) {
      const helper = [...this.players.values()].find(h => h.state === PS.Ok && h.reviveHeld && Math.hypot(h.s.x - d.s.x, h.s.z - d.s.z) < REVIVE_DIST);
      if (!helper) { d.revive = 0; d.revivingId = ''; continue; }
      d.revivingId = helper.id; d.revive += DT;
      if (d.revive >= REVIVE_TIME) { d.state = PS.Ok; d.hp = Math.round(d.maxHp * REVIVE_HP); d.revive = 0; d.revivingId = ''; this.fx.push({ k: 'up', id: d.id, by: helper.id }); }
    }
  }
  respawn(p: Player) {
    const s = spawnState(p.slot); p.s = { ...s, yaw: p.s.yaw }; p.state = PS.Ok; p.hp = p.maxHp; p.ammo = pistol.mag; p.timer = 0;
    this.fx.push({ k: 'respawn', id: p.id });
  }
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const vec = (a: any) => (Array.isArray(a) && a.length === 3 && a.every((v: any) => Number.isFinite(v)) ? { x: +a[0], y: +a[1], z: +a[2] } : null);
function posAt(e: Enemy, t: number): [number, number] {
  const h = e.hist; if (!h.length) return [e.x, e.z];
  if (t >= h[h.length - 1].t) return [e.x, e.z];
  for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t) { const a = h[i - 1], b = h[i], k = (t - a.t) / (b.t - a.t || 1); return [a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k]; }
  return [h[0].x, h[0].z];
}
