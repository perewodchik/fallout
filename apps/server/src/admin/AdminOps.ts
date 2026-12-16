// Все операции «Админки» над игровым сервером и очередью тиков (docs/admin/README.md §6).
import {
  ADMIN_CLOSE, CARS, CH1_LAST, DAY_MINUTES, emptyProg, EVENTS, floorAt, invWeight, ITEMS, levelAt, levelOf,
  PARKING, PLACES, progView, PS, pushOut, RAD_MAX, sanitizeProg, STAGES, TOWNS, WEAPONS, WORLD, xpTotal,
  type AdminError, type AdminResult, type EventKind, type FlagEntry, type Inv, type MapView, type PlayerDetail,
  type PlayerRow, type RpcResponse, type RuntimeConfigView, type StatusView, type Town,
} from '@db/shared';
import { carState } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import { WorldRoom as WorldRoomCls } from '../WorldRoom.ts';
import { Saves } from '../persistence.ts';
import { bans } from './Bans.ts';
import { eventTap } from './EventTap.ts';
import { logTap } from './LogTap.ts';
import { metrics } from './Metrics.ts';
import {
  clearWorldForNewGame, createSnapshot, deleteSnapshot, diffSnapshot, hasSaveData, heroTag,
  listSnapshots, renameSnapshot, restoreSnapshot,
} from './Snapshots.ts';

export interface OpContext {
  device: string;
  role: 'owner' | 'helper' | 'viewer';
}

interface QueuedOp {
  fn: (room: WorldRoom) => RpcResponse;
  resolve: (res: RpcResponse) => void;
}

const ok = <T = unknown>(summary: string, data?: T, extra?: { undo?: AdminResult['undo']; warnings?: string[] }): RpcResponse<T> => ({
  ok: true,
  result: { summary, ...(data !== undefined ? { data } : {}), ...(extra?.undo ? { undo: extra.undo } : {}), ...(extra?.warnings?.length ? { warnings: extra.warnings } : {}) },
});

const fail = (code: AdminError['code'], message: string): RpcResponse<never> => ({ ok: false, error: { code, message } });

/** Глобальное рантайм-состояние, переживающее перезагрузку комнаты */
export const adminRuntime = {
  godAll: !!process.env.GOD_MODE,
  noEnemies: !!process.env.NO_ENEMIES,
  maintenance: false,
  maintenanceText: 'Хост чинит мир, зайдите через пару минут',
  reloading: false,
  worldBusy: false,
  lastFlagSnapAt: 0,
  lastAutoHourAt: Date.now(),
  /** Запоминаем прежнюю позицию при телепорте (для «Назад»), ключ — pid */
  tpBack: new Map<string, { x: number; z: number; at: number }>(),
  /** Колбэк для уведомления ControlServer о смене состояния игры */
  onGameState: null as ((state: 'up' | 'down' | 'sleep' | 'reloading', reason?: string) => void) | null,
};

const opQueue: QueuedOp[] = [];

/** Вызывается в начале WorldRoom.update() — применяет все отложенные команды атомарно до симуляции тика */
export function drainAdminQueue(room: WorldRoom) {
  if (!opQueue.length) return;
  const batch = opQueue.splice(0, opQueue.length);
  for (const item of batch) {
    try { item.resolve(item.fn(room)); }
    catch (e: any) { item.resolve(fail('INVALID', String(e?.message ?? e))); }
  }
}

function runOnTick(fn: (room: WorldRoom) => RpcResponse): Promise<RpcResponse> {
  const room = WorldRoomCls.live;
  if (!room) return Promise.resolve(fail('BUSY', 'Мир спит (в игре никого нет).'));
  return new Promise(resolve => { opQueue.push({ fn, resolve }); });
}

function pStateStr(s: number): 'ok' | 'down' | 'dead' {
  return s === PS.Down ? 'down' : s === PS.Dead ? 'dead' : 'ok';
}

export function buildPlayerRow(room: WorldRoom, p: Player): PlayerRow {
  const pl = placeAtSafe(p.s.x, p.s.z);
  const phone = [...room.phones.values()].some(f => f.owner === p.id);
  const offlineLeftSec = p.offline && p.offlineAt ? Math.max(0, Math.ceil(45 - (Date.now() - p.offlineAt) / 1000)) : undefined;
  return {
    pid: p.id,
    heroTag: p.heroId ? heroTag(p.heroId) : undefined,
    name: p.name,
    color: p.color,
    slot: p.slot,
    level: p.level,
    xp: p.xp,
    hp: Math.round(p.hp),
    maxHp: p.maxHp,
    baseMaxHp: p.baseMaxHp,
    ap: Math.round(p.ap),
    apMax: p.apMax,
    state: pStateStr(p.state),
    ...(p.state !== PS.Ok ? { downLeftSec: Math.max(0, Math.ceil(p.timer)) } : {}),
    ...(offlineLeftSec !== undefined ? { offlineLeftSec } : {}),
    place: pl,
    levelId: levelAt(p.s.x),
    x: Math.round(p.s.x * 10) / 10,
    z: Math.round(p.s.z * 10) / 10,
    rads: Math.round(p.rads),
    host: !!p.host,
    phone,
    ...(p.pingMs !== undefined ? { pingMs: Math.round(p.pingMs) } : {}),
    inCar: !!room.garage.of(p.id),
    god: !!p.god,
    frozen: !!p.frozen,
    carrying: !!p.carrying,
    carried: !!p.carriedBy,
    weapon: p.weapon || undefined,
    ammo: p.weapon ? p.ammo : undefined,
    caps: p.inv.caps ?? 0,
  };
}

export function buildPlayerDetail(room: WorldRoom, p: Player): PlayerDetail {
  const row = buildPlayerRow(room, p);
  const pv = progView(p.base, p.prog, p.level);
  const st = room.mission?.stat(p.id) ?? { kills: 0, revives: 0, downs: 0 };
  const suit = room.power.of(p.id);
  const back = adminRuntime.tpBack.get(p.id);
  return {
    ...row,
    prevLevelXp: xpTotal(p.level),
    nextLevelXp: p.level < 40 ? xpTotal(p.level + 1) : xpTotal(40),
    weight: Math.round(invWeight(p.inv) * 10) / 10,
    carryLimit: room.power.carry(p),
    inv: { ...p.inv },
    mags: { ...p.mags },
    prog: {
      skills: { ...p.prog.skills },
      perks: [...p.prog.perks],
      freeSkillPoints: pv.points,
      freePerks: pv.perksLeft,
    },
    stats: { kills: st.kills, revives: st.revives, downs: st.downs },
    ...(suit ? { suit: { id: suit.id, kind: suit.kind, hp: Math.round(suit.hp), cell: Math.round(suit.cell) } } : {}),
    canUndoTp: !!back && Date.now() - back.at < 600_000,
  };
}

function placeAtSafe(x: number, z: number): string | undefined {
  const lv = levelAt(x);
  if (lv === 1) return 'Убежище 67 (жилой)';
  if (lv === 2) return 'Убежище 67 (реактор)';
  if (lv === 3) return 'Убежище 67 (вход)';
  if (lv === 6) return 'Убежище 156';
  if (lv === 7) return 'Убежище 189';
  if (lv === 8) return 'Убежище 163';
  if (lv === 9) return 'Сон 163';
  if (lv === 10) return 'Убежище 174';
  for (const pl of PLACES) {
    if (Math.hypot(x - pl.x, z - pl.z) <= pl.r + 25) return pl.name;
  }
  return 'Пустошь';
}

export function buildStatus(): StatusView {
  const room = WorldRoomCls.live;
  const m = metrics.snapshot();
  const saveDir = WorldRoomCls.saveDir;
  const snaps = saveDir ? listSnapshots(saveDir) : { list: [], totalBytes: 0 };
  const savesObj = room?.saves;

  const flags: string[] = [];
  if (process.env.GOD_MODE) flags.push('GOD_MODE');
  if (process.env.NO_SAVE) flags.push('NO_SAVE');
  if (process.env.DEBUG_CMDS) flags.push('DEBUG_CMDS');
  if (process.env.LAG_MS) flags.push(`LAG_MS=${process.env.LAG_MS}`);
  if (process.env.ARENA) flags.push('ARENA');
  if (process.env.NO_KLOD) flags.push('NO_KLOD');
  if (process.env.NO_ENEMIES) flags.push('NO_ENEMIES');

  let stageId = 0;
  let stageDone = false;
  if (room?.mission) {
    stageId = room.mission.stage;
    stageDone = !!room.mission.done;
  } else if (saveDir) {
    const w = new Saves(saveDir).loadWorld();
    if (w) { stageId = w.stage; stageDone = !!w.done; }
  }
  const clampedStage = Math.max(0, Math.min(STAGES.length - 1, stageId | 0));

  const runtime: RuntimeConfigView = {
    godAll: adminRuntime.godAll,
    noEnemies: adminRuntime.noEnemies,
    maintenance: adminRuntime.maintenance,
    maintenanceText: adminRuntime.maintenanceText,
    clockPaused: room ? !!room.clockPaused : false,
    clockRate: room ? room.clockBaseRate : 0,
  };

  const ev = room?.mission?.events.ev;
  const wanted: StatusView['wanted'] = [];
  if (room?.mission) {
    for (const [id, info] of Object.entries(TOWNS) as [Town, (typeof TOWNS)[Town]][]) {
      if (room.mission.towns.wanted(id)) wanted.push({ id, name: info.name, fine: info.fine });
    }
  }

  const cars: StatusView['cars'] = room
    ? room.garage.cars.map(c => {
      const driverId = c.seats[0];
      const driver = driverId ? room.players.get(driverId)?.name ?? (driverId === 'klod' ? 'Клод' : driverId) : undefined;
      return {
        id: c.id,
        type: c.type,
        name: c.def.name,
        hp: Math.round(c.hp),
        maxHp: c.def.hp,
        ...(driver ? { driver } : {}),
        x: Math.round(c.s.x * 10) / 10,
        z: Math.round(c.s.z * 10) / 10,
        fire: c.fuse > 0,
      };
    })
    : [];

  const lisa = room?.mission?.lisa;
  const klodBody = room?.klod?.body;
  const klodMsg = room?.klod?.msg();

  return {
    build: WorldRoomCls.build || 'dev',
    code: WorldRoomCls.code,
    up: m.up,
    tps: m.tps,
    tickMaxMs: m.tickMaxMs,
    memMb: m.memMb,
    players: room ? room.players.size : 0,
    phones: room ? room.phones.size : 0,
    enemies: room ? room.enemies.filter(e => e.state !== 3).length : 0,
    stage: {
      chapter: clampedStage > CH1_LAST ? 2 : 1,
      id: clampedStage,
      title: STAGES[clampedStage]?.title ?? `Стадия ${clampedStage}`,
      done: stageDone,
    },
    clock: {
      day: room?.worldDay ?? 1,
      minutes: Math.round((room?.worldTime ?? 480) * 10) / 10,
      rate: room?.clockBaseRate ?? 0,
      paused: !!room?.clockPaused,
    },
    ...(ev ? { event: { kind: ev.kind, title: ev.name, leftSec: Math.max(0, Math.ceil(ev.t)) } } : {}),
    save: {
      lastAt: savesObj?.lastSavedAt ?? 0,
      ...(savesObj?.lastError ? { lastError: savesObj.lastError } : {}),
      errorCount: savesObj?.errorCount ?? 0,
      snapshots: snaps.list.length,
      bytes: snaps.totalBytes,
      disabled: !saveDir,
    },
    flags,
    runtime,
    ...(room?.klod
      ? {
        klod: {
          on: WorldRoomCls.klodOn,
          present: !!klodBody,
          mind: klodMsg?.mind ?? 'off',
          state: klodBody ? pStateStr(klodBody.state) : undefined,
        },
      }
      : { klod: { on: WorldRoomCls.klodOn, present: false, mind: 'off' } }),
    ...(lisa
      ? {
        lisa: {
          present: true,
          state: pStateStr(lisa.state),
          hp: Math.round(lisa.hp),
          maxHp: lisa.maxHp,
          x: Math.round(lisa.s.x * 10) / 10,
          z: Math.round(lisa.s.z * 10) / 10,
        },
      }
      : undefined),
    wanted,
    cars,
  };
}

export function buildMap(room: WorldRoom, level = 4): MapView {
  const bounds: [number, number, number, number] =
    level === 4 ? [-650, -650, 650, 650]
      : level === 1 || level === 2 || level === 3 ? [-40, -40, 40, 40]
        : [-120, -120, 120, 120];
  const players = [...room.players.values()]
    .filter(p => levelAt(p.s.x) === level)
    .map(p => ({ pid: p.id, name: p.name, x: Math.round(p.s.x * 10) / 10, z: Math.round(p.s.z * 10) / 10, yaw: p.s.yaw, color: p.color, state: pStateStr(p.state), offline: !!p.offline }));
  const enemies = room.enemies
    .filter(e => e.state !== 3 && levelAt(e.x) === level)
    .map(e => ({ id: e.id, x: Math.round(e.x * 10) / 10, z: Math.round(e.z * 10) / 10, kind: e.def.id, ...(e.ally ? { ally: true } : {}) }));
  const cars = level === 4
    ? room.garage.cars.map(c => ({ id: c.id, name: c.def.name, x: Math.round(c.s.x * 10) / 10, z: Math.round(c.s.z * 10) / 10, driver: c.seats[0] ? room.players.get(c.seats[0])?.name : undefined }))
    : [];
  const pals: MapView['pals'] = [];
  const lisa = room.mission?.lisa;
  if (lisa && levelAt(lisa.s.x) === level) pals.push({ id: 'lisa', name: 'Лиза', x: Math.round(lisa.s.x * 10) / 10, z: Math.round(lisa.s.z * 10) / 10, state: pStateStr(lisa.state) });
  const klod = room.klod?.body;
  if (klod && levelAt(klod.s.x) === level) pals.push({ id: 'klod', name: 'Клод', x: Math.round(klod.s.x * 10) / 10, z: Math.round(klod.s.z * 10) / 10, state: pStateStr(klod.state) });
  const ev = room.mission?.events.ev;
  return {
    level,
    bounds,
    players,
    enemies,
    cars,
    pals,
    ...(ev && level === 4 ? { event: { x: ev.x, z: ev.z, kind: ev.kind, title: ev.name } } : {}),
  };
}

/** Снять игрока с «занятых» состояний перед перемещением */
function detachPlayer(room: WorldRoom, p: Player, ctx: OpContext) {
  if (p.carrying) {
    const carried = room.carried(p);
    room.drop(p);
    if (carried) eventTap.push('admin', `${p.name} опустил напарника (перенос админкой)`, { by: ctx.device, pid: p.id });
  }
  if (p.carriedBy) room.drop(p);
  if (room.garage.of(p.id)) room.garage.leave(p.id);
  if (room.camp.seatedFire(p.id)) room.camp.leave(p.id);
  if (room.mission?.hack?.hacker === p.id) room.mission.closeHack();
  p.use = null;
}

/** Поиск безопасной точки рядом с (tx, tz) */
function findSafeSpot(tx: number, tz: number, maxR = 6): { x: number; y: number; z: number } | null {
  const tryPoint = (x: number, z: number) => {
    const y = floorAt(x, z);
    const s = { x, y, z };
    pushOut(s, WORLD.boxes, 0.38);
    if (Math.hypot(s.x - x, s.z - z) <= 1.2) return { x: s.x, y: floorAt(s.x, s.z), z: s.z };
    return null;
  };
  const direct = tryPoint(tx, tz);
  if (direct) return direct;
  for (let r = 1.5; r <= maxR; r += 1.5) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const hit = tryPoint(tx + Math.cos(a) * r, tz + Math.sin(a) * r);
      if (hit) return hit;
    }
  }
  return null;
}

function teleportPlayer(room: WorldRoom, p: Player, tx: number, tz: number, force: boolean, ctx: OpContext): RpcResponse {
  if (p.offline) return fail('OFFLINE', `${p.name} без связи — дождитесь возвращения.`);
  if (p.ride) return fail('BUSY', `${p.name} переходит между уровнями, повторите через 3 с.`);
  if (!force && (room.vaults.isInDream(p.id) || levelAt(tx) === 9)) {
    return fail('STORY_LOCK', 'Игрок во сне Убежища 163 (или цель внутри сна). Подтвердите «Всё равно» (force).');
  }
  if (p.state !== PS.Ok && !force) {
    return fail('INVALID', `${p.name} лежит или погиб — сначала поднимите/вылечите или используйте force.`);
  }
  const prev = { x: p.s.x, z: p.s.z };
  detachPlayer(room, p, ctx);
  const spot = findSafeSpot(tx, tz) ?? { x: tx, y: floorAt(tx, tz), z: tz };
  p.s = { ...p.s, x: spot.x, y: spot.y, z: spot.z, vx: 0, vy: 0, vz: 0, ground: true };
  if (room.power.of(p.id)) {
    const suit = room.power.of(p.id)!;
    suit.x = spot.x;
    suit.z = spot.z;
    room.power.send();
  }
  // проверка правил Убежища 189
  if (levelAt(spot.x) === 7) room.vaults.fireBlocked189(p);
  adminRuntime.tpBack.set(p.id, { x: prev.x, z: prev.z, at: Date.now() });
  room.saveChar(p);
  return ok(`${p.name} перенесён (${Math.round(spot.x)}, ${Math.round(spot.z)})`, undefined, {
    undo: { method: 'player.teleport', params: { pid: p.id, to: { back: true }, force: true } },
  });
}

function maybeSnapshotBeforeFlags(by: string) {
  const saveDir = WorldRoomCls.saveDir;
  if (!saveDir) return;
  if (Date.now() - adminRuntime.lastFlagSnapAt < 5 * 60_000) return;
  adminRuntime.lastFlagSnapAt = Date.now();
  try {
    WorldRoomCls.live?.saveAll();
    createSnapshot(saveDir, { kind: 'before-flags', by });
  } catch (e) {
    console.warn('[админка] не удалось сделать снимок перед правкой флагов', e);
  }
}

/** Главная точка входа для всех RPC-команд админки */
export async function executeAdminOp(method: string, params: Record<string, unknown>, ctx: OpContext): Promise<RpcResponse> {
  // Команды, которые работают даже когда мир спит (WorldRoom.live === null)
  switch (method) {
    case 'status.get':
      return ok('OK', buildStatus());

    case 'players.list': {
      const room = WorldRoomCls.live;
      return ok('OK', room ? [...room.players.values()].map(p => buildPlayerRow(room, p)) : []);
    }

    case 'players.get': {
      const room = WorldRoomCls.live;
      if (!room) return fail('NOT_FOUND', 'Мир спит');
      const p = room.players.get(String(params.pid ?? ''));
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      return ok('OK', buildPlayerDetail(room, p));
    }

    case 'logs.tail': {
      const n = Number(params.n) || 200;
      const lv = params.level === 'warn' || params.level === 'error' || params.level === 'log' ? params.level : undefined;
      return ok('OK', logTap.tail(n, lv));
    }

    case 'events.since': {
      const seq = Number(params.seq) || 0;
      const limit = Number(params.limit) || 200;
      return ok('OK', eventTap.since(seq, limit));
    }

    case 'bans.list':
      return ok('OK', bans.all());

    case 'bans.add': {
      const reason = String(params.reason ?? 'Бан от хоста').trim();
      const minutes = Number(params.minutes) || 0;
      const ip = typeof params.ip === 'string' && params.ip.trim() ? params.ip.trim() : undefined;
      const pid = typeof params.pid === 'string' ? params.pid : undefined;
      if (pid && WorldRoomCls.live) {
        return runOnTick(room => {
          const p = room.players.get(pid);
          if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
          const clientIp = (p.client as any)?.ref?._socket?.remoteAddress;
          const entry = bans.add({ heroId: p.heroId || undefined, ip: params.byIp || !p.heroId ? clientIp : undefined, name: p.name, reason, by: ctx.device, minutes });
          room.saveChar(p);
          for (const [sid, f] of room.phones) if (f.owner === p.id) { room.phones.delete(sid); f.client.leave(ADMIN_CLOSE.BAN, reason); }
          p.client?.leave(ADMIN_CLOSE.BAN, reason);
          eventTap.push('admin', `${ctx.device}: бан ${p.name}${minutes ? ` на ${minutes} мин` : ' навсегда'} (${reason})`, { by: ctx.device, pid: p.id });
          return ok(`${p.name} забанен`, entry);
        });
      }
      if (!ip) return fail('INVALID', 'Укажите игрока (pid) или IP-адрес');
      const entry = bans.add({ ip, name: String(params.name ?? ''), reason, by: ctx.device, minutes });
      eventTap.push('admin', `${ctx.device}: бан IP ${ip} (${reason})`, { by: ctx.device });
      return ok(`IP ${ip} забанен`, entry);
    }

    case 'bans.remove': {
      const id = String(params.id ?? '');
      if (!bans.remove(id)) return fail('NOT_FOUND', 'Бан не найден');
      eventTap.push('admin', `${ctx.device}: снят бан #${id}`, { by: ctx.device });
      return ok('Бан снят');
    }

    case 'snapshot.list': {
      const dir = WorldRoomCls.saveDir;
      if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      return ok('OK', listSnapshots(dir));
    }

    case 'snapshot.diff': {
      const dir = WorldRoomCls.saveDir;
      if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      const d = diffSnapshot(dir, String(params.id ?? ''));
      if (!d) return fail('NOT_FOUND', 'Снимок не найден');
      return ok('OK', d);
    }

    case 'snapshot.rename': {
      const dir = WorldRoomCls.saveDir;
      if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      const m = renameSnapshot(dir, String(params.id ?? ''), String(params.label ?? ''));
      if (!m) return fail('INVALID', 'Не удалось переименовать снимок');
      return ok(`Снимок переименован: «${m.label}»`, m);
    }

    case 'snapshot.delete': {
      const dir = WorldRoomCls.saveDir;
      if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      if (!deleteSnapshot(dir, String(params.id ?? ''))) return fail('NOT_FOUND', 'Снимок не найден');
      eventTap.push('admin', `${ctx.device}: удалил снимок ${params.id}`, { by: ctx.device });
      return ok('Снимок удалён');
    }

    case 'snapshot.create': {
      const dir = WorldRoomCls.saveDir;
      if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      if (adminRuntime.worldBusy) return fail('BUSY', 'Сейчас уже идёт операция с миром');
      const label = typeof params.label === 'string' ? params.label : undefined;
      if (WorldRoomCls.live) {
        return runOnTick(room => {
          room.saveAll();
          const m = createSnapshot(dir, { kind: 'manual', label, by: ctx.device });
          eventTap.push('save', `Снимок создан: «${m.label}»`, { by: ctx.device });
          return ok(`Снимок «${m.label}» создан`, m);
        });
      }
      if (!hasSaveData(dir)) return fail('INVALID', 'Нет файлов сохранения для снимка');
      const m = createSnapshot(dir, { kind: 'manual', label, by: ctx.device });
      eventTap.push('save', `Снимок создан (мир спит): «${m.label}»`, { by: ctx.device });
      return ok(`Снимок «${m.label}» создан`, m);
    }

    case 'world.maintenance': {
      const on = !!params.on;
      adminRuntime.maintenance = on;
      if (typeof params.text === 'string' && params.text.trim()) adminRuntime.maintenanceText = params.text.trim().slice(0, 200);
      eventTap.push('admin', `${ctx.device}: техработы ${on ? 'включены' : 'выключены'}`, { by: ctx.device });
      return ok(on ? 'Режим техработ включён' : 'Режим техработ выключен', { maintenance: on, text: adminRuntime.maintenanceText });
    }

    case 'world.runtime': {
      const changes: string[] = [];
      if (typeof params.godAll === 'boolean') {
        adminRuntime.godAll = params.godAll;
        changes.push(`неуязвимость всех: ${params.godAll ? 'ВКЛ' : 'ВЫКЛ'}`);
      }
      if (typeof params.noEnemies === 'boolean') {
        adminRuntime.noEnemies = params.noEnemies;
        WorldRoomCls.noEnemies = params.noEnemies;
        changes.push(`спавн врагов: ${params.noEnemies ? 'ВЫКЛ' : 'ВКЛ'}`);
      }
      if (typeof params.maintenance === 'boolean') {
        adminRuntime.maintenance = params.maintenance;
        changes.push(`техработы: ${params.maintenance ? 'ВКЛ' : 'ВЫКЛ'}`);
      }
      if (typeof params.maintenanceText === 'string' && params.maintenanceText.trim()) {
        adminRuntime.maintenanceText = params.maintenanceText.trim().slice(0, 200);
      }
      if (!changes.length) return fail('INVALID', 'Нет параметров для изменения');
      const summary = changes.join(', ');
      eventTap.push('admin', `${ctx.device}: ${summary}`, { by: ctx.device });
      return ok(summary, buildStatus().runtime);
    }

    case 'world.reload':
      return performWorldReset('reload', params, ctx);

    case 'world.load':
      return performWorldReset('load', params, ctx);

    case 'world.new':
      return performWorldReset('new', params, ctx);
  }

  // Всё остальное требует живую комнату и выполняется в начале тика
  return runOnTick(room => executeRoomOp(room, method, params, ctx));
}

async function performWorldReset(mode: 'reload' | 'load' | 'new', params: Record<string, unknown>, ctx: OpContext): Promise<RpcResponse> {
  const dir = WorldRoomCls.saveDir;
  if (!dir) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
  if (adminRuntime.worldBusy) return fail('BUSY', 'Сейчас уже идёт перезагрузка/загрузка мира');

  const snapshotId = mode === 'load' ? String(params.snapshotId ?? '') : '';
  if (mode === 'load' && !diffSnapshot(dir, snapshotId)) return fail('NOT_FOUND', 'Снимок не найден');

  adminRuntime.worldBusy = true;
  adminRuntime.reloading = true;
  const prevMaint = adminRuntime.maintenance;
  const prevMaintText = adminRuntime.maintenanceText;
  adminRuntime.maintenance = true;
  adminRuntime.maintenanceText = mode === 'load' ? 'Загружается снимок мира…' : mode === 'new' ? 'Запускается новая игра…' : 'Мир перезагружается…';
  adminRuntime.onGameState?.('reloading', adminRuntime.maintenanceText);

  try {
    const countdown = Math.max(0, Math.min(30, Number(params.countdown) || 0));
    if (countdown > 0 && WorldRoomCls.live) {
      WorldRoomCls.live.fx.push({ k: 'notice', text: `${adminRuntime.maintenanceText} (${countdown} с)`, style: 'warn' });
      await new Promise(r => setTimeout(r, countdown * 1000));
    }

    const room = WorldRoomCls.live;
    if (room) {
      if (mode === 'reload') {
        room.saveAll();
      } else {
        room.saveAll();
        createSnapshot(dir, { kind: mode === 'load' ? 'before-load' : 'before-new', by: ctx.device });
        // запрещаем onDispose затирать только что подставленные файлы
        room.suppressSaveOnDispose = true;
        room.klod?.forget();
      }
      // отключаем всех игроков и телефоны кодом 4012 (клиент сам перезайдёт через 3 с)
      for (const f of room.phones.values()) f.client.leave(ADMIN_CLOSE.RELOAD, adminRuntime.maintenanceText);
      for (const p of room.players.values()) p.client?.leave(ADMIN_CLOSE.RELOAD, adminRuntime.maintenanceText);
      WorldRoomCls.live = null;
      await room.disconnect();
    } else if (mode !== 'reload' && hasSaveData(dir)) {
      createSnapshot(dir, { kind: mode === 'load' ? 'before-load' : 'before-new', by: ctx.device });
    }

    let summary = 'Мир перезагружен';
    if (mode === 'load') {
      const res = restoreSnapshot(dir, snapshotId);
      if (!res.ok) return fail('INVALID', res.reason);
      summary = `Снимок «${res.meta.label}» загружен`;
    } else if (mode === 'new') {
      const keepHeroes = params.keepHeroes !== false;
      clearWorldForNewGame(dir, keepHeroes);
      summary = keepHeroes ? 'Новая игра начата (жители сохранены)' : 'Новая игра начата с нуля';
    }

    eventTap.push('admin', `${ctx.device}: ${summary}`, { by: ctx.device });
    return ok(summary);
  } finally {
    adminRuntime.maintenance = prevMaint;
    adminRuntime.maintenanceText = prevMaintText;
    adminRuntime.reloading = false;
    adminRuntime.worldBusy = false;
    adminRuntime.onGameState?.(WorldRoomCls.live ? 'up' : 'sleep');
  }
}

function executeRoomOp(room: WorldRoom, method: string, params: Record<string, unknown>, ctx: OpContext): RpcResponse {
  const getPlayer = (): Player | null => room.players.get(String(params.pid ?? '')) ?? null;

  switch (method) {
    case 'world.save': {
      if (!room.saves) return fail('NO_SAVE', 'Сохранения выключены флагом NO_SAVE');
      room.saveAll();
      if (room.saves.lastError) return fail('INVALID', `Ошибка записи: ${room.saves.lastError}`);
      eventTap.push('save', `Мир сохранён (${ctx.device})`, { by: ctx.device });
      return ok('Мир и жители сохранены');
    }

    case 'player.heal': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const prevState = p.state;
      if (p.state === PS.Dead) {
        const at = { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw };
        room.respawn(p);
        p.s = { ...p.s, ...at, vx: 0, vy: 0, vz: 0 };
      } else if (p.state === PS.Down) {
        if (p.carriedBy) room.drop(p);
        p.state = PS.Ok;
        p.timer = 0;
        p.revive = 0;
        p.revivingId = '';
        p.noRevive = false;
        room.fx.push({ k: 'up', id: p.id, by: 'admin' });
      }
      if (params.rads !== false) {
        p.radCures = [];
        room.setRads(p, 0);
      }
      if (params.clearEffects) {
        p.heals = [];
        p.radCures = [];
      }
      p.hp = p.maxHp;
      p.ap = p.apMax;
      room.saveChar(p);
      const action = prevState === PS.Down ? 'поднят и вылечен' : prevState === PS.Dead ? 'возрождён на месте' : 'вылечен';
      eventTap.push('admin', `${ctx.device}: ${p.name} ${action} (ХП ${p.hp}/${p.maxHp})`, { by: ctx.device, pid: p.id });
      return ok(`${p.name} ${action}: ХП ${p.hp}/${p.maxHp}`);
    }

    case 'player.respawn': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const here = !!params.here;
      const at = { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw };
      room.respawn(p);
      if (here) p.s = { ...p.s, ...at, vx: 0, vy: 0, vz: 0 };
      room.saveChar(p);
      eventTap.push('admin', `${ctx.device}: возродил ${p.name}${here ? ' на месте' : ' на точке'}`, { by: ctx.device, pid: p.id });
      return ok(`${p.name} возрождён${here ? ' на месте' : ' на точке'}`);
    }

    case 'player.teleport': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const to = params.to as Record<string, any> | undefined;
      if (!to || typeof to !== 'object') return fail('INVALID', 'Не указана цель телепорта');
      const force = !!params.force;

      if (to.back) {
        const prev = adminRuntime.tpBack.get(p.id);
        if (!prev) return fail('NOT_FOUND', 'Нет сохранённой прежней позиции');
        const res = teleportPlayer(room, p, prev.x, prev.z, true, ctx);
        if (res.ok) eventTap.push('admin', `${ctx.device}: вернул ${p.name} назад`, { by: ctx.device, pid: p.id });
        return res;
      }
      if (typeof to.player === 'string') {
        const target = room.players.get(to.player);
        if (!target) return fail('NOT_FOUND', 'Целевой игрок уже вышел');
        const tx = target.s.x - Math.sin(target.s.yaw) * 1.5;
        const tz = target.s.z - Math.cos(target.s.yaw) * 1.5;
        const res = teleportPlayer(room, p, tx, tz, force, ctx);
        if (res.ok) eventTap.push('admin', `${ctx.device}: перенёс ${p.name} к ${target.name}`, { by: ctx.device, pid: p.id });
        return res;
      }
      if (typeof to.place === 'string') {
        const pl = PLACES.find(x => x.id === to.place);
        if (!pl) return fail('NOT_FOUND', `Место «${to.place}» не найдено`);
        const res = teleportPlayer(room, p, pl.x, pl.z, force, ctx);
        if (res.ok) eventTap.push('admin', `${ctx.device}: перенёс ${p.name} в «${pl.name}»`, { by: ctx.device, pid: p.id });
        return res;
      }
      if (to.point && Number.isFinite(Number(to.point.x)) && Number.isFinite(Number(to.point.z))) {
        const res = teleportPlayer(room, p, Number(to.point.x), Number(to.point.z), force, ctx);
        if (res.ok) eventTap.push('admin', `${ctx.device}: перенёс ${p.name} в (${Math.round(to.point.x)}, ${Math.round(to.point.z)})`, { by: ctx.device, pid: p.id });
        return res;
      }
      return fail('INVALID', 'Неверный формат цели телепорта');
    }

    case 'player.gather': {
      const target = room.players.get(String(params.to ?? ''));
      if (!target) return fail('NOT_FOUND', 'Целевой игрок уже вышел');
      const others = [...room.players.values()].filter(o => o.id !== target.id && !o.offline && !o.ride);
      let moved = 0;
      others.forEach((o, i) => {
        const a = (i / Math.max(1, others.length)) * Math.PI * 2;
        const tx = target.s.x + Math.cos(a) * 2;
        const tz = target.s.z + Math.sin(a) * 2;
        const r = teleportPlayer(room, o, tx, tz, !!params.force, ctx);
        if (r.ok) moved++;
      });
      eventTap.push('admin', `${ctx.device}: собрал отряд у ${target.name} (${moved})`, { by: ctx.device });
      return ok(`Собрано у ${target.name}: ${moved} игр.`);
    }

    case 'player.unstick': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      if (p.offline) return fail('OFFLINE', `${p.name} без связи`);
      if (p.ride) return fail('BUSY', `${p.name} переходит между уровнями`);
      detachPlayer(room, p, ctx);
      const s = { x: p.s.x, y: p.s.y, z: p.s.z };
      pushOut(s, WORLD.boxes, 0.4);
      let spot = Math.hypot(s.x - p.s.x, s.z - p.s.z) <= 6 ? { x: s.x, y: floorAt(s.x, s.z), z: s.z } : findSafeSpot(p.s.x, p.s.z, 6);
      let fallback = false;
      if (!spot) {
        const [sx, sz] = room.mission?.spawnPoint(p.slot) ?? [0, 0];
        spot = { x: sx, y: floorAt(sx, sz), z: sz };
        fallback = true;
      }
      p.s = { ...p.s, x: spot.x, y: spot.y, z: spot.z, vx: 0, vy: 0, vz: 0, ground: true };
      room.saveChar(p);
      eventTap.push('admin', `${ctx.device}: вытащил ${p.name}${fallback ? ' (на точку возрождения)' : ''}`, { by: ctx.device, pid: p.id });
      return ok(`${p.name} вытащен${fallback ? ' на точку возрождения' : ''}`);
    }

    case 'player.give': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const raw = params.items as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') return fail('INVALID', 'Не указаны предметы');
      const items: Inv = {};
      const warnings: string[] = [];
      for (const [id, v] of Object.entries(raw)) {
        const def = ITEMS[id];
        if (!def) return fail('INVALID', `Неизвестный предмет: ${id}`);
        const max = id === 'caps' ? 999_999 : 9999;
        const n = Math.floor(Number(v));
        if (!Number.isFinite(n) || n < 1 || n > max) return fail('INVALID', `Некорректное количество для ${def.name}: ${v}`);
        items[id] = n;
        if (def.cat === 'key') warnings.push(`Сюжетный ключ «${def.name}» может нарушить порядок сюжета.`);
      }
      if (!Object.keys(items).length) return fail('INVALID', 'Пустой список предметов');
      room.give(p, items, 'Хост');
      if (invWeight(p.inv) > room.power.carry(p)) warnings.push(`${p.name} теперь перегружен (${Math.round(invWeight(p.inv))}/${room.power.carry(p)}).`);
      room.saveChar(p);
      const desc = Object.entries(items).map(([id, n]) => `${ITEMS[id].name} ×${n}`).join(', ');
      eventTap.push('admin', `${ctx.device}: выдал ${p.name} — ${desc}`, { by: ctx.device, pid: p.id });
      return ok(`Выдано ${p.name}: ${desc}`, undefined, {
        warnings,
        undo: { method: 'player.take', params: { pid: p.id, items } },
      });
    }

    case 'player.take': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const raw = params.items as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') return fail('INVALID', 'Не указаны предметы');
      const taken: Inv = {};
      for (const [id, v] of Object.entries(raw)) {
        const have = p.inv[id] ?? 0;
        const n = Math.min(have, Math.floor(Number(v)));
        if (n > 0) {
          room.take(p, id, n);
          taken[id] = n;
        }
      }
      if (!Object.keys(taken).length) return fail('INVALID', 'У игрока нет этих предметов');
      room.fixWeapon(p);
      room.saveChar(p);
      const desc = Object.entries(taken).map(([id, n]) => `${ITEMS[id]?.name ?? id} ×${n}`).join(', ');
      eventTap.push('admin', `${ctx.device}: забрал у ${p.name} — ${desc}`, { by: ctx.device, pid: p.id });
      return ok(`Забрано у ${p.name}: ${desc}`, undefined, {
        undo: { method: 'player.give', params: { pid: p.id, items: taken } },
      });
    }

    case 'player.xp': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const prevXp = p.xp;
      const prevLv = p.level;
      if (params.setLevel !== undefined) {
        const lv = Math.max(1, Math.min(40, Math.floor(Number(params.setLevel))));
        if (!Number.isFinite(lv)) return fail('INVALID', 'Уровень должен быть от 1 до 40');
        room.setLevelAdmin(p, lv);
        eventTap.push('admin', `${ctx.device}: ${p.name} → уровень ${p.level} (было ${prevLv})`, { by: ctx.device, pid: p.id });
        return ok(`${p.name}: уровень ${p.level} (было ${prevLv})`, undefined, {
          undo: { method: 'player.xp', params: { pid: p.id, setXp: prevXp } },
        });
      }
      if (params.setXp !== undefined) {
        const xp = Math.max(0, Math.floor(Number(params.setXp)));
        room.addXp(p, xp - p.xp, 'Хост');
        return ok(`${p.name}: опыт ${p.xp}, уровень ${p.level}`);
      }
      const add = Math.floor(Number(params.add));
      if (!Number.isFinite(add) || add === 0) return fail('INVALID', 'Укажите add или setLevel');
      room.addXp(p, add, 'Хост');
      eventTap.push('admin', `${ctx.device}: ${p.name} ${add > 0 ? '+' : ''}${add} опыта (ур. ${p.level})`, { by: ctx.device, pid: p.id });
      return ok(`${p.name}: ${add > 0 ? '+' : ''}${add} опыта → ур. ${p.level}`, undefined, {
        undo: { method: 'player.xp', params: { pid: p.id, setXp: prevXp } },
      });
    }

    case 'player.resetProg': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      p.prog = emptyProg();
      room.refreshProfile(p);
      room.saveChar(p);
      eventTap.push('admin', `${ctx.device}: сбросил прокачку ${p.name}`, { by: ctx.device, pid: p.id });
      return ok(`Прокачка ${p.name} сброшена, очки и перки возвращены`);
    }

    case 'player.setRads': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const prev = Math.round(p.rads);
      const val = Math.max(0, Math.min(RAD_MAX, Math.round(Number(params.value) || 0)));
      p.radCures = [];
      room.setRads(p, val);
      room.saveChar(p);
      eventTap.push('admin', `${ctx.device}: радиация ${p.name} → ${val} рад`, { by: ctx.device, pid: p.id });
      return ok(`${p.name}: радиация ${val} рад`, undefined, {
        undo: { method: 'player.setRads', params: { pid: p.id, value: prev } },
      });
    }

    case 'player.god': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const on = !!params.on;
      p.god = on;
      eventTap.push('admin', `${ctx.device}: неуязвимость ${p.name} ${on ? 'ВКЛ' : 'ВЫКЛ'}`, { by: ctx.device, pid: p.id });
      return ok(`${p.name}: неуязвимость ${on ? 'включена' : 'выключена'}`, undefined, {
        undo: { method: 'player.god', params: { pid: p.id, on: !on } },
      });
    }

    case 'player.freeze': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const on = !!params.on;
      p.frozen = on;
      p.frozenAt = on ? Date.now() : 0;
      p.queue.length = 0;
      room.fx.push({ k: 'notice', to: p.id, text: on ? 'Хост поставил вас на паузу' : 'Пауза снята', style: on ? 'warn' : 'info' });
      eventTap.push('admin', `${ctx.device}: ${on ? 'заморозил' : 'разморозил'} ${p.name}`, { by: ctx.device, pid: p.id });
      return ok(`${p.name} ${on ? 'заморожен' : 'разморожен'}`, undefined, {
        undo: { method: 'player.freeze', params: { pid: p.id, on: !on } },
      });
    }

    case 'player.message': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      const text = String(params.text ?? '').trim().slice(0, 200);
      if (!text) return fail('INVALID', 'Пустое сообщение');
      const style = params.style === 'warn' ? 'warn' : 'info';
      room.fx.push({ k: 'notice', to: p.id, text, style });
      eventTap.push('admin', `${ctx.device} → ${p.name}: «${text}»`, { by: ctx.device, pid: p.id });
      return ok(`Отправлено ${p.name}`);
    }

    case 'player.kick': {
      const p = getPlayer();
      if (!p) return fail('NOT_FOUND', 'Игрок уже вышел');
      if (p.offline) return fail('OFFLINE', `${p.name} уже без связи`);
      const reason = String(params.reason ?? 'Отключён хостом').trim().slice(0, 200) || 'Отключён хостом';
      const banMinutes = Math.max(0, Math.floor(Number(params.banMinutes) || 0));
      room.saveChar(p);
      if (banMinutes > 0) {
        const clientIp = (p.client as any)?.ref?._socket?.remoteAddress;
        bans.add({ heroId: p.heroId || undefined, ip: !p.heroId ? clientIp : undefined, name: p.name, reason, by: ctx.device, minutes: banMinutes });
      }
      for (const [sid, f] of room.phones) if (f.owner === p.id) { room.phones.delete(sid); f.client.leave(ADMIN_CLOSE.KICK, reason); }
      p.client?.leave(ADMIN_CLOSE.KICK, reason);
      eventTap.push('admin', `${ctx.device}: кикнул ${p.name}${banMinutes ? ` (+${banMinutes} мин)` : ''} — ${reason}`, { by: ctx.device, pid: p.id });
      return ok(`${p.name} отключён${banMinutes ? ` (блок ${banMinutes} мин)` : ''}`);
    }

    case 'players.bulk': {
      const pids = Array.isArray(params.pids) ? params.pids.map(String) : [];
      const op = String(params.op ?? '');
      const sub = (params.params && typeof params.params === 'object' ? params.params : {}) as Record<string, unknown>;
      if (!pids.length) return fail('INVALID', 'Не выбраны игроки');
      if (!['heal', 'give', 'message'].includes(op)) return fail('INVALID', `Массовая операция «${op}» не поддерживается`);
      let count = 0;
      for (const pid of pids) {
        const r = executeRoomOp(room, `player.${op}`, { ...sub, pid }, ctx);
        if (r.ok) count++;
      }
      return ok(`Выполнено для ${count} из ${pids.length} игроков`);
    }

    case 'world.time': {
      if (typeof params.paused === 'boolean') room.clockPaused = params.paused;
      if (Number.isFinite(Number(params.rate)) && Number(params.rate) > 0) room.clockBaseRate = Number(params.rate);
      if (Number.isFinite(Number(params.minutes)) || Number.isFinite(Number(params.day))) {
        const mins = Number.isFinite(Number(params.minutes)) ? ((Number(params.minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES : room.worldTime;
        const day = Number.isFinite(Number(params.day)) ? Math.max(1, Math.floor(Number(params.day))) : room.worldDay;
        room.setWorldTime(mins, day);
      } else {
        room.sendClock();
      }
      const hh = String(Math.floor(room.worldTime / 60)).padStart(2, '0');
      const mm = String(Math.floor(room.worldTime % 60)).padStart(2, '0');
      eventTap.push('admin', `${ctx.device}: время → день ${room.worldDay}, ${hh}:${mm}${room.clockPaused ? ' (пауза)' : ''}`, { by: ctx.device });
      return ok(`День ${room.worldDay}, ${hh}:${mm}${room.clockPaused ? ' (на паузе)' : ''}`);
    }

    case 'world.event.start': {
      if (!room.mission) return fail('INVALID', 'Миссия не активна');
      const kind = typeof params.kind === 'string' && params.kind in EVENTS ? (params.kind as EventKind) : undefined;
      let at: [number, number] | undefined;
      if (typeof params.near === 'string') {
        const p = room.players.get(params.near);
        if (p) at = [p.s.x + 50, p.s.z + 30];
      }
      room.mission.events.start(kind, at);
      const ev = room.mission.events.ev;
      eventTap.push('event', `Запущено событие: ${ev?.name ?? kind ?? 'случайное'}`, { by: ctx.device });
      return ok(`Событие запущено: ${ev?.name ?? 'случайное'}`);
    }

    case 'world.event.end': {
      if (!room.mission?.events.ev) return fail('NOT_FOUND', 'Сейчас нет активного события');
      const name = room.mission.events.ev.name;
      room.mission.events.end('Событие завершено хостом.');
      eventTap.push('event', `Событие завершено: ${name}`, { by: ctx.device });
      return ok(`Событие «${name}» завершено`);
    }

    case 'world.enemies.clear': {
      const near = typeof params.near === 'string' ? room.players.get(params.near) : undefined;
      const radius = Number(params.radius) || 60;
      const before = room.enemies.length;
      if (near) {
        const lv = levelAt(near.s.x);
        room.enemies = room.enemies.filter(e => e.ally || levelAt(e.x) !== lv || Math.hypot(e.x - near.s.x, e.z - near.s.z) > radius);
      } else {
        room.enemies = room.enemies.filter(e => e.ally);
      }
      const removed = before - room.enemies.length;
      eventTap.push('admin', `${ctx.device}: убрано врагов — ${removed}${near ? ` рядом с ${near.name}` : ''}`, { by: ctx.device });
      return ok(`Убрано врагов: ${removed} (без опыта и лута)`);
    }

    case 'world.cars.reset': {
      const id = Number(params.id);
      if (id) {
        const c = room.garage.cars.find(x => x.id === id);
        if (!c) return fail('NOT_FOUND', 'Машина не найдена');
        for (const sid of [...c.seats]) if (sid) room.garage.leave(sid);
        const pk = PARKING[c.id - 1];
        c.s = carState(pk.x, pk.z, pk.yaw);
        c.hp = c.def.hp;
        c.fuse = 0;
        c.gone = 0;
        eventTap.push('admin', `${ctx.device}: вернул на стоянку «${c.def.name}»`, { by: ctx.device });
        return ok(`«${c.def.name}» возвращена на стоянку`);
      }
      room.garage.reset();
      eventTap.push('admin', `${ctx.device}: все машины возвращены на стоянки`, { by: ctx.device });
      return ok('Все машины возвращены на стоянки');
    }

    case 'world.cars.fix': {
      const id = Number(params.id);
      const targets = id ? room.garage.cars.filter(c => c.id === id) : room.garage.cars;
      if (!targets.length) return fail('NOT_FOUND', 'Машина не найдена');
      for (const c of targets) { c.hp = c.def.hp; c.fuse = 0; c.gone = 0; }
      eventTap.push('admin', `${ctx.device}: починил машины (${targets.length})`, { by: ctx.device });
      return ok(id ? `«${targets[0].def.name}» починена` : 'Все машины починены');
    }

    case 'world.cars.bring': {
      const id = Number(params.id);
      const c = room.garage.cars.find(x => x.id === id);
      const p = room.players.get(String(params.to ?? ''));
      if (!c) return fail('NOT_FOUND', 'Машина не найдена');
      if (!p) return fail('NOT_FOUND', 'Игрок не найден');
      if (levelAt(p.s.x) !== 4) return fail('INVALID', 'Машину можно подогнать только на поверхность (Пустошь)');
      for (const sid of [...c.seats]) if (sid) room.garage.leave(sid);
      const tx = p.s.x - Math.sin(p.s.yaw) * 4.5;
      const tz = p.s.z - Math.cos(p.s.yaw) * 4.5;
      c.s = carState(tx, tz, p.s.yaw);
      c.hp = Math.max(c.hp, Math.round(c.def.hp * 0.5));
      c.fuse = 0;
      c.gone = 0;
      eventTap.push('admin', `${ctx.device}: подогнал «${c.def.name}» к ${p.name}`, { by: ctx.device });
      return ok(`«${c.def.name}» подогнана к ${p.name}`);
    }

    case 'pals.revive': {
      const which = String(params.id ?? '');
      const pal = which === 'lisa' ? room.mission?.lisa : which === 'klod' ? room.klod?.body : null;
      if (!pal) return fail('NOT_FOUND', 'Компаньон сейчас не в мире');
      pal.state = PS.Ok;
      pal.hp = pal.maxHp;
      pal.revive = 0;
      pal.carriedBy = '';
      room.fx.push({ k: 'up', id: pal.id, by: 'admin' });
      const label = which === 'lisa' ? 'Лиза' : 'Клод';
      eventTap.push('admin', `${ctx.device}: поднял ${label}`, { by: ctx.device });
      return ok(`${label}: ХП ${pal.hp}/${pal.maxHp}`);
    }

    case 'pals.bring': {
      const which = String(params.id ?? '');
      const pal = which === 'lisa' ? room.mission?.lisa : which === 'klod' ? room.klod?.body : null;
      const p = room.players.get(String(params.to ?? ''));
      if (!pal) return fail('NOT_FOUND', 'Компаньон сейчас не в мире');
      if (!p) return fail('NOT_FOUND', 'Игрок не найден');
      if (room.garage.of(pal.id)) room.garage.leave(pal.id);
      pal.reset(p.s.x - Math.sin(p.s.yaw) * 1.8, p.s.z - Math.cos(p.s.yaw) * 1.8);
      const label = which === 'lisa' ? 'Лиза' : 'Клод';
      eventTap.push('admin', `${ctx.device}: перенёс ${label} к ${p.name}`, { by: ctx.device });
      return ok(`${label} перенесён к ${p.name}`);
    }

    case 'klod.restart': {
      if (!room.klod) return fail('NOT_FOUND', 'Клод выключен на сервере');
      room.klod.mind.stop();
      eventTap.push('admin', `${ctx.device}: перезапустил разум Клода`, { by: ctx.device });
      return ok('Разум Клода сброшен (перезапустится при следующем обращении)');
    }

    case 'mission.setStage': {
      if (!room.mission) return fail('INVALID', 'Миссия не активна');
      const stage = Math.floor(Number(params.stage));
      if (!Number.isInteger(stage) || stage < 0 || stage >= STAGES.length) return fail('INVALID', `Стадия должна быть от 0 до ${STAGES.length - 1}`);
      maybeSnapshotBeforeFlags(ctx.device);
      const m = room.mission;
      if (stage >= 2) m.flags.code = true;
      if (stage >= 3) { m.flags.unlocked = true; m.door = 1; }
      m.setStage(stage);
      for (const q of room.players.values()) { m.ensureKit(q); room.sendInv(q); }
      room.sendRoster();
      room.saveAll();
      const title = STAGES[stage]?.title ?? String(stage);
      eventTap.push('stage', `${ctx.device}: стадия → ${stage} (${title})`, { by: ctx.device });
      return ok(`Стадия установлена: ${stage} — ${title}`);
    }

    case 'mission.resetStage': {
      if (!room.mission) return fail('INVALID', 'Миссия не активна');
      maybeSnapshotBeforeFlags(ctx.device);
      room.mission.resetStage();
      eventTap.push('stage', `${ctx.device}: этап начат заново`, { by: ctx.device });
      return ok('Текущий этап перезапущен');
    }

    case 'mission.restartChapter': {
      if (!room.mission) return fail('INVALID', 'Миссия не активна');
      maybeSnapshotBeforeFlags(ctx.device);
      room.mission.restart();
      eventTap.push('stage', `${ctx.device}: глава начата заново`, { by: ctx.device });
      return ok('Глава начата заново');
    }

    case 'towns.clearWanted': {
      if (!room.mission) return fail('INVALID', 'Миссия не активна');
      const town = String(params.town ?? '') as Town;
      if (!(town in TOWNS)) return fail('INVALID', 'Неизвестное поселение');
      room.mission.towns.clearWanted(town);
      eventTap.push('admin', `${ctx.device}: снят розыск в «${TOWNS[town].name}»`, { by: ctx.device });
      return ok(`Розыск в «${TOWNS[town].name}» снят`);
    }

    case 'flags.list': {
      const list: FlagEntry[] = [];
      if (room.mission) {
        for (const [key, value] of Object.entries(room.mission.flags)) list.push({ scope: 'mission', key, value });
      }
      const legFlags = (room.legends as any).flags as Record<string, boolean | number | string> | undefined;
      if (legFlags) {
        for (const [key, value] of Object.entries(legFlags)) list.push({ scope: 'legends', key, value });
      }
      if (room.vaults?.flags) {
        for (const [key, value] of Object.entries(room.vaults.flags)) list.push({ scope: 'vaults', key, value });
      }
      list.sort((a, b) => a.scope.localeCompare(b.scope) || a.key.localeCompare(b.key));
      return ok('OK', list);
    }

    case 'flags.set': {
      const scope = String(params.scope ?? '');
      const key = String(params.key ?? '').trim();
      const val = params.value;
      if (!key) return fail('INVALID', 'Укажите ключ флага');
      if (typeof val !== 'boolean' && typeof val !== 'number' && typeof val !== 'string') {
        return fail('INVALID', 'Значение должно быть boolean, number или string');
      }
      maybeSnapshotBeforeFlags(ctx.device);
      if (scope === 'mission') {
        if (!room.mission) return fail('INVALID', 'Миссия не активна');
        room.mission.flags[key] = Boolean(val);
        room.mission.sync();
      } else if (scope === 'legends') {
        room.legends.set(key, val as any);
      } else if (scope === 'vaults') {
        (room.vaults.flags as Record<string, unknown>)[key] = val;
        for (const p of room.players.values()) room.vaults.sync(p.id);
      } else {
        return fail('INVALID', 'Неизвестный набор флагов');
      }
      room.saveAll();
      eventTap.push('admin', `${ctx.device}: флаг ${scope}.${key} = ${String(val)}`, { by: ctx.device });
      return ok(`${scope}.${key} = ${String(val)}`);
    }

    case 'broadcast': {
      const text = String(params.text ?? '').trim().slice(0, 200);
      if (!text) return fail('INVALID', 'Пустое сообщение');
      if (params.radio && room.mission) {
        room.mission.say('Хост', text);
      } else {
        room.fx.push({ k: 'notice', text, style: params.style === 'warn' ? 'warn' : 'info' });
      }
      eventTap.push('admin', `${ctx.device} → всем: «${text}»`, { by: ctx.device });
      return ok('Сообщение отправлено всем');
    }

    case 'map.get': {
      const level = Number.isFinite(Number(params.level)) ? Number(params.level) : 4;
      return ok('OK', buildMap(room, level));
    }

    default:
      return fail('INVALID', `Неизвестная команда: ${method}`);
  }
}
