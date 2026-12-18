// Операции локальной админки: игроки, машины (телепорт существующей без спавна), мир, сюжет, флаги, сохранения, карта.
import {
  CH1_LAST, DEFAULT_DAY_MIN, ES, EVENTS, FORT_STANDS, ITEMS, JOBS, PIECES, PLACES, POWER, PS, RAD_MAX, STAGES, STAGES2, TOWNS, WORLD,
  clockRateFor, emptyProg, floorAt, inDream, invWeight, levelAt, pieceHp, placeAt, progView, pushOut, radEffects, wantedFlag,
  type EventKind, type Inv, type Town,
} from '@db/shared';
import { WorldRoom, type Player } from '../WorldRoom.ts';
import { freeNear } from './places.ts';
import { clearForNewGame, createSnapshot, deleteSnapshot, listSnapshots, renameSnapshot, restoreSnapshot } from './Snapshots.ts';
import { pushEvent, recordAudit } from './EventTap.ts';
import { readMetrics } from './Metrics.ts';

export interface OpResult {
  ok: boolean;
  summary?: string;
  error?: string;
  warnings?: string[];
  undo?: { action: string; params: Record<string, unknown> };
  data?: unknown;
}

const ALL_STAGES = [...STAGES, ...STAGES2];
const r1 = (v: number) => Math.round(v * 10) / 10;

function detachPlayer(r: WorldRoom, p: Player) {
  r.garage.leave(p.id);
  r.chairs.leave(p.id);
  r.camp.leave(p.id);
  r.drop(p);
  if (p.carriedBy) {
    const h = r.players.get(p.carriedBy);
    if (h) r.drop(h);
  }
}

function getPlayers(r: WorldRoom, pid: string): Player[] {
  if (pid === 'all') return [...r.players.values()].filter(p => !p.offline);
  const p = r.players.get(pid);
  return p && !p.offline ? [p] : [];
}

export function runAdminOp(r: WorldRoom | null, action: string, params: Record<string, unknown> = {}): OpResult {
  const t0 = performance.now();
  const res = execOp(r, action, params);
  const ms = Math.round((performance.now() - t0) * 10) / 10;
  if (res.ok && res.summary) pushEvent('admin', `Админка: ${res.summary}`);
  recordAudit(WorldRoom.saveDir, { at: Date.now(), action, params, ok: res.ok, summary: res.summary ?? res.error ?? '', ms });
  return res;
}

function execOp(r: WorldRoom | null, action: string, params: Record<string, unknown>): OpResult {
  // Операции со снимками работают даже если комната спит (r === null)
  const saveDir = WorldRoom.saveDir;
  if (action === 'snapshot.create') {
    if (!saveDir) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
    if (r) r.saveAll();
    const m = r?.mission;
    const snap = createSnapshot(saveDir, {
      label: String(params.label ?? 'Ручной снимок'),
      kind: 'manual',
      stage: m?.stage ?? 0,
      chapter: (m?.stage ?? 0) > CH1_LAST ? 2 : 1,
      worldDay: r?.worldDay ?? 1,
      worldTime: r?.worldTime ?? 480,
    });
    return { ok: true, summary: `Создан снимок «${snap.label}»`, data: snap };
  }
  if (action === 'snapshot.rename') {
    if (!saveDir) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
    const m = renameSnapshot(saveDir, String(params.id ?? ''), String(params.label ?? ''));
    return m ? { ok: true, summary: `Снимок переименован в «${m.label}»`, data: m } : { ok: false, error: 'Снимок не найден или пустое название' };
  }
  if (action === 'snapshot.delete') {
    if (!saveDir) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
    return deleteSnapshot(saveDir, String(params.id ?? ''))
      ? { ok: true, summary: 'Снимок удалён' }
      : { ok: false, error: 'Снимок не найден' };
  }
  if (action === 'snapshot.load') {
    if (!saveDir) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
    const id = String(params.id ?? '');
    if (r) r.saveAll();
    createSnapshot(saveDir, { label: 'Перед загрузкой снимка', kind: 'before-load', stage: r?.mission?.stage ?? 0, worldDay: r?.worldDay, worldTime: r?.worldTime });
    const restored = restoreSnapshot(saveDir, id);
    if (!restored.ok) return { ok: false, error: restored.error };
    if (r) {
      r.suppressSaveOnDispose = true;
      r.disconnect().catch(() => {});
    }
    return { ok: true, summary: `Снимок «${restored.meta?.label}» загружен. Перезайдите в игру.` };
  }
  if (action === 'world.new') {
    if (!saveDir) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
    const keepHeroes = params.keepHeroes !== false;
    if (r) r.saveAll();
    createSnapshot(saveDir, { label: 'Перед новой игрой', kind: 'before-new', stage: r?.mission?.stage ?? 0, worldDay: r?.worldDay, worldTime: r?.worldTime });
    clearForNewGame(saveDir, keepHeroes);
    if (r) {
      r.suppressSaveOnDispose = true;
      r.disconnect().catch(() => {});
    }
    return { ok: true, summary: keepHeroes ? 'Начата новая игра (жители сохранены). Перезайдите в игру.' : 'Начата новая игра с нуля. Перезайдите в игру.' };
  }

  if (!r) return { ok: false, error: 'Мир сейчас не запущен. Зайдите в игру и повторите.' };

  switch (action) {
    // ——— ИГРОКИ ———
    case 'player.heal': {
      const ps = getPlayers(r, String(params.pid ?? 'all'));
      if (!ps.length) return { ok: false, error: 'Игрок не найден' };
      const clearRads = params.rads !== false;
      const clearDots = params.clearDots !== false;
      for (const p of ps) {
        if (clearRads) { p.rads = 0; r.syncRadHp(p); }
        if (clearDots) { p.heals = []; p.radCures = []; }
        if (p.state === PS.Down) {
          p.state = PS.Ok; p.timer = 0; p.revive = 0; p.noRevive = false;
          r.fx.push({ k: 'up', id: p.id, by: 'Админка' });
        } else if (p.state === PS.Dead) {
          const at = { ...p.s };
          r.respawn(p);
          p.s = { ...p.s, x: at.x, y: Math.max(at.y, floorAt(at.x, at.z)), z: at.z };
        }
        p.hp = p.maxHp; p.ap = p.apMax;
        r.saveChar(p);
      }
      const who = ps.length === 1 ? ps[0].name : `все (${ps.length})`;
      return { ok: true, summary: `Вылечен: ${who}` };
    }

    case 'player.respawn': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const here = params.here === true;
      const at = { ...p.s };
      r.respawn(p);
      if (here) p.s = { ...p.s, x: at.x, y: Math.max(at.y, floorAt(at.x, at.z)), z: at.z };
      r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      r.saveChar(p);
      return { ok: true, summary: here ? `${p.name} возрождён на месте` : `${p.name} возрождён на точке` };
    }

    case 'player.setRads': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const val = Math.max(0, Math.min(RAD_MAX, Math.round(Number(params.value) || 0)));
      const prev = Math.round(p.rads);
      r.setRads(p, val);
      r.saveChar(p);
      return {
        ok: true,
        summary: `${p.name}: радиация ${val}/${RAD_MAX}`,
        undo: { action: 'player.setRads', params: { pid: p.id, value: prev } },
      };
    }

    case 'player.teleportToPlayer': {
      const p = r.players.get(String(params.pid ?? ''));
      const t = r.players.get(String(params.targetPid ?? ''));
      if (!p || p.offline || !t || t.offline) return { ok: false, error: 'Игрок не найден' };
      if (p === t) return { ok: false, error: 'Нельзя перенести игрока к самому себе' };
      if (p.ride) return { ok: false, error: 'Игрок на лестнице или в лифте, подождите пару секунд' };
      if (inDream(t.s.x) && !params.force) return { ok: false, error: 'Цель во сне Убежища 163 (перенос может нарушить сюжет)' };
      const prev = [p.s.x, p.s.z];
      detachPlayer(r, p);
      const q = freeNear([t.s.x + Math.sin(t.s.yaw) * 1.5, t.s.z + Math.cos(t.s.yaw) * 1.5]);
      r.mission?.teleport(p, q);
      r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      return {
        ok: true,
        summary: `${p.name} перенесён к ${t.name}`,
        undo: { action: 'player.teleportPoint', params: { pid: p.id, x: prev[0], z: prev[1] } },
      };
    }

    case 'player.teleportPoint': {
      const ps = getPlayers(r, String(params.pid ?? ''));
      const x = Number(params.x), z = Number(params.z);
      if (!ps.length) return { ok: false, error: 'Игрок не найден' };
      if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, error: 'Неверные координаты' };
      const taken: [number, number][] = [];
      const firstPrev = [ps[0].s.x, ps[0].s.z];
      for (const p of ps) {
        if (p.ride) continue;
        detachPlayer(r, p);
        const q = freeNear([x, z], taken);
        taken.push(q);
        r.mission?.teleport(p, q);
        r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      }
      return {
        ok: true,
        summary: `Перенесён в (${r1(x)}, ${r1(z)})`,
        undo: ps.length === 1 ? { action: 'player.teleportPoint', params: { pid: ps[0].id, x: firstPrev[0], z: firstPrev[1] } } : undefined,
      };
    }

    case 'player.gather': {
      const t = r.players.get(String(params.targetPid ?? ''));
      if (!t || t.offline) return { ok: false, error: 'Целевой игрок не найден' };
      const others = [...r.players.values()].filter(p => !p.offline && p !== t && !p.ride);
      if (!others.length) return { ok: false, error: 'Нет других игроков в игре' };
      const taken: [number, number][] = [[t.s.x, t.s.z]];
      others.forEach((p, idx) => {
        detachPlayer(r, p);
        const a = (idx / others.length) * Math.PI * 2;
        const q = freeNear([t.s.x + Math.sin(a) * 2, t.s.z + Math.cos(a) * 2], taken);
        taken.push(q);
        r.mission?.teleport(p, q);
        r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      });
      return { ok: true, summary: `Отряд собран у ${t.name} (${others.length})` };
    }

    case 'player.unstick': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      detachPlayer(r, p);
      const probe = { x: p.s.x, z: p.s.z, y: floorAt(p.s.x, p.s.z) };
      pushOut(probe, WORLD.boxes, 0.35);
      if (Math.hypot(probe.x - p.s.x, probe.z - p.s.z) <= 6) {
        const q = freeNear([probe.x, probe.z]);
        r.mission?.teleport(p, q);
      } else if (r.mission) {
        r.mission.teleport(p, r.mission.spawnPoint(p.slot));
      }
      r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
      return { ok: true, summary: `${p.name} вытащен на свободную точку` };
    }

    case 'player.give': {
      const ps = getPlayers(r, String(params.pid ?? ''));
      if (!ps.length) return { ok: false, error: 'Игрок не найден' };
      const raw = params.items as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') return { ok: false, error: 'Не указаны предметы' };
      const items: Inv = {};
      const warnings: string[] = [];
      for (const [id, v] of Object.entries(raw)) {
        const def = ITEMS[id];
        const max = id === 'caps' ? 999_999 : 9999;
        const n = Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
        if (!def || n <= 0) continue;
        items[id] = n;
        if (def.cat === 'key') warnings.push(`Сюжетный предмет «${def.name}» может нарушить порядок прохождения`);
      }
      if (!Object.keys(items).length) return { ok: false, error: 'Нет корректных предметов для выдачи' };
      for (const p of ps) {
        r.give(p, items, 'Хост');
        r.saveChar(p);
        if (invWeight(p.inv) > r.power.carry(p)) warnings.push(`${p.name}: перегруз (${r1(invWeight(p.inv))} / ${r1(r.power.carry(p))} кг)`);
      }
      const names = Object.entries(items).map(([k, n]) => `${ITEMS[k].name} ×${n}`).join(', ');
      return {
        ok: true,
        summary: `Выдано (${ps.length === 1 ? ps[0].name : 'всем'}): ${names}`,
        warnings: warnings.length ? warnings : undefined,
        undo: ps.length === 1 ? { action: 'player.take', params: { pid: ps[0].id, items } } : undefined,
      };
    }

    case 'player.take': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const raw = params.items as Record<string, unknown> | undefined;
      if (!raw || typeof raw !== 'object') return { ok: false, error: 'Не указаны предметы' };
      const taken: Inv = {};
      for (const [id, v] of Object.entries(raw)) {
        const have = p.inv[id] ?? 0;
        const n = Math.min(have, Math.max(0, Math.floor(Number(v) || 0)));
        if (n <= 0) continue;
        if (p.weapon === id && have - n <= 0) { p.weapon = ''; p.ammo = 0; }
        r.take(p, id, n);
        taken[id] = n;
      }
      if (!Object.keys(taken).length) return { ok: false, error: 'У игрока нет этих предметов' };
      r.saveChar(p);
      const names = Object.entries(taken).map(([k, n]) => `${ITEMS[k]?.name ?? k} ×${n}`).join(', ');
      return {
        ok: true,
        summary: `Забрано у ${p.name}: ${names}`,
        undo: { action: 'player.give', params: { pid: p.id, items: taken } },
      };
    }

    case 'player.caps': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const mode = params.mode === 'set' ? 'set' : 'add';
      const amount = Math.floor(Number(params.amount) || 0);
      const prev = p.inv.caps ?? 0;
      const next = Math.max(0, Math.min(999_999, mode === 'set' ? amount : prev + amount));
      if (next > prev) r.give(p, { caps: next - prev }, 'Хост');
      else if (next < prev) r.take(p, 'caps', prev - next);
      r.saveChar(p);
      return {
        ok: true,
        summary: `${p.name}: крышек ${next}`,
        undo: { action: 'player.caps', params: { pid: p.id, mode: 'set', amount: prev } },
      };
    }

    case 'player.xp': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const prevXp = p.xp;
      if (params.setLevel !== undefined && params.setLevel !== null && params.setLevel !== '') {
        r.addXp(p, 0, Number(params.setLevel));
      } else {
        r.addXp(p, Number(params.add) || 0);
      }
      return {
        ok: true,
        summary: `${p.name}: уровень ${p.level} (${p.xp} ОП)`,
        undo: { action: 'player.xp', params: { pid: p.id, add: prevXp - p.xp } },
      };
    }

    case 'player.resetProg': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      p.prog = emptyProg();
      r.refreshProfile(p);
      r.saveChar(p);
      return { ok: true, summary: `${p.name}: прокачка сброшена (очки и перки возвращены)` };
    }

    case 'player.god': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      p.god = !!params.on;
      return {
        ok: true,
        summary: `${p.name}: неуязвимость ${p.god ? 'включена' : 'выключена'}`,
        undo: { action: 'player.god', params: { pid: p.id, on: !p.god } },
      };
    }

    case 'player.freeze': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      p.frozen = !!params.on;
      p.frozenUntil = p.frozen ? Date.now() + 10 * 60_000 : 0;
      return {
        ok: true,
        summary: `${p.name}: ${p.frozen ? 'заморожен (пауза)' : 'разморожен'}`,
        undo: { action: 'player.freeze', params: { pid: p.id, on: !p.frozen } },
      };
    }

    // ——— МАШИНЫ (ТОЛЬКО СУЩЕСТВУЮЩИЕ, БЕЗ СПАВНА) ———
    case 'car.bring': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const carId = Math.max(0, Math.floor(Number(params.carId) || 0));
      const res = r.garage.bringTo(carId, p.s.x, p.s.z, p.s.yaw);
      if (!res.ok || !res.car) return { ok: false, error: res.error ?? 'Не удалось подогнать машину' };
      return { ok: true, summary: `${res.car.def.name} (#${res.car.id}) перенесена к ${p.name}` };
    }

    case 'car.repair': {
      const carId = Math.floor(Number(params.carId) || 0);
      if (carId <= 0) {
        for (const c of r.garage.cars) r.garage.repair(c.id);
        return { ok: true, summary: 'Все машины починены' };
      }
      const c = r.garage.repair(carId);
      return c ? { ok: true, summary: `${c.def.name} (#${c.id}) починена` } : { ok: false, error: 'Машина не найдена' };
    }

    case 'car.reset': {
      const carId = Math.floor(Number(params.carId) || 0);
      if (carId <= 0) {
        r.garage.reset();
        return { ok: true, summary: 'Все машины возвращены на стоянки' };
      }
      const c = r.garage.resetOne(carId);
      return c ? { ok: true, summary: `${c.def.name} (#${c.id}) возвращена на стоянку` } : { ok: false, error: 'Машина не найдена' };
    }

    // ——— МИР, ВРЕМЯ, СОБЫТИЯ, ВРАГИ, КОМПАНЬОНЫ ———
    case 'world.save': {
      if (!r.saves) return { ok: false, error: 'Сохранения отключены (NO_SAVE)' };
      r.saveAll();
      return r.saves.lastError ? { ok: false, error: r.saves.lastError } : { ok: true, summary: 'Мир и жители сохранены' };
    }

    case 'world.time': {
      if (typeof params.paused === 'boolean') {
        r.clockPaused = params.paused;
        r.sendClock();
      }
      if (params.dayMin !== undefined && Number(params.dayMin) > 0) {
        r.clockBaseRate = clockRateFor(Math.max(1, Math.min(240, Number(params.dayMin))));
        r.sendClock();
      }
      if (params.minutes !== undefined || params.day !== undefined) {
        const mins = params.minutes !== undefined ? Number(params.minutes) : r.worldTime;
        const day = params.day !== undefined ? Number(params.day) : r.worldDay;
        r.setWorldTime(mins, day);
      }
      const hh = String(Math.floor(r.worldTime / 60)).padStart(2, '0');
      const mm = String(Math.floor(r.worldTime % 60)).padStart(2, '0');
      return { ok: true, summary: `Время: день ${r.worldDay}, ${hh}:${mm}${r.clockPaused ? ' (пауза)' : ''}` };
    }

    case 'world.event.start': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      const kind = String(params.kind ?? '') as EventKind;
      if (kind && !Object.hasOwn(EVENTS, kind)) return { ok: false, error: 'Неизвестное событие' };
      const p = r.players.get(String(params.nearPid ?? ''));
      const at: [number, number] | undefined = p && levelAt(p.s.x) === 4 ? [p.s.x + 55, p.s.z] : undefined;
      r.mission.events.start(kind || undefined, at);
      const cur = r.mission.events.ev;
      return { ok: true, summary: cur ? `Запущено событие «${EVENTS[cur.kind].title}»` : 'Событие запущено' };
    }

    case 'world.event.end': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      r.mission.events.end();
      return { ok: true, summary: 'Текущее событие пустоши завершено' };
    }

    case 'world.siren': {
      const sec = Math.max(0, Math.min(600, Number(params.seconds) || 0));
      if (sec === 0) {
        r.routine.sirenT = 0;
        return { ok: true, summary: 'Сирена «Изделия» остановлена' };
      }
      r.routine.startSiren(sec);
      return { ok: true, summary: `Сирена «Изделия» включена на ${sec} с` };
    }

    case 'world.enemies.clear': {
      const near = r.players.get(String(params.nearPid ?? ''));
      const rad = Math.max(5, Math.min(300, Number(params.radius) || 45));
      const before = r.enemies.length;
      if (near) {
        r.enemies = r.enemies.filter(e => e.ally || Math.hypot(e.x - near.s.x, e.z - near.s.z) > rad);
      } else {
        r.enemies = r.enemies.filter(e => e.ally);
      }
      const removed = before - r.enemies.length;
      return { ok: true, summary: near ? `Убрано врагов рядом с ${near.name}: ${removed}` : `Убрано врагов: ${removed}` };
    }

    case 'pals.revive': {
      const which = String(params.pal ?? 'all');
      const list = r.pals.filter(l => which === 'all' || (which === 'lisa' && l.id === 'lisa') || (which === 'klod' && l.id === 'klod'));
      if (!list.length) return { ok: false, error: 'Компаньон не активен в этой сцене' };
      for (const l of list) { l.state = PS.Ok; l.hp = l.maxHp; l.revive = 0; l.carriedBy = ''; r.fx.push({ k: 'up', id: l.id, by: 'Админка' }); }
      return { ok: true, summary: `Компаньоны подняты (${list.map(l => l.name).join(', ')})` };
    }

    case 'pals.bring': {
      const p = r.players.get(String(params.pid ?? ''));
      if (!p || p.offline) return { ok: false, error: 'Игрок не найден' };
      const which = String(params.pal ?? 'all');
      const list = r.pals.filter(l => which === 'all' || (which === 'lisa' && l.id === 'lisa') || (which === 'klod' && l.id === 'klod'));
      if (!list.length) return { ok: false, error: 'Компаньон не активен' };
      for (const l of list) { r.garage.leave(l.id); l.behind(p); }
      return { ok: true, summary: `Перенесены к ${p.name}: ${list.map(l => l.name).join(', ')}` };
    }

    case 'klod.restart': {
      if (!r.klod) return { ok: false, error: 'Клод не подключён' };
      r.klod.mind.stop();
      return { ok: true, summary: 'Мозг Клода перезапущен' };
    }

    case 'world.suits.reset': {
      r.power.suits.forEach((s, i) => {
        const st = FORT_STANDS[i % FORT_STANDS.length];
        s.by = ''; s.x = st[0]; s.z = st[1]; s.yaw = st[2]; s.hp = 100; s.cell = 100; s.fort = true;
      });
      r.power.send();
      return { ok: true, summary: 'Силовая броня возвращена на стойки и заряжена' };
    }

    case 'world.base.repair': {
      let fixed = 0;
      for (const q of r.base.pieces.values()) {
        const full = pieceHp(PIECES[q.t], q.m);
        if (q.hp < full) { q.hp = full; fixed++; }
      }
      if (fixed > 0) r.broadcast('base', r.base.full());
      return { ok: true, summary: fixed ? `Починено деталей базы: ${fixed}` : 'Все детали базы целы' };
    }

    case 'world.drops.clear': {
      const n = r.drops.length;
      r.drops = [];
      r.sendDrops();
      return { ok: true, summary: `Убрано сумок лута: ${n}` };
    }

    // ——— СЮЖЕТ, ФЛАГИ, РОЗЫСК, ЗАКАЗЫ ———
    case 'mission.setStage': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      const st = Math.floor(Number(params.stage));
      if (!Number.isInteger(st) || st < 0 || st >= ALL_STAGES.length) return { ok: false, error: 'Неверный номер стадии' };
      if (saveDir) createSnapshot(saveDir, { label: `Перед сменой стадии на ${st}`, kind: 'before-stage', stage: r.mission.stage, worldDay: r.worldDay, worldTime: r.worldTime });
      const m = r.mission;
      if (st >= 2) m.flags.code = true;
      if (st >= 3) { m.flags.unlocked = true; m.door = 1; }
      m.setStage(st);
      for (const p of r.players.values()) { m.ensureKit(p); r.sendInv(p); }
      r.sendRoster();
      return { ok: true, summary: `Стадия изменена на #${st}: «${ALL_STAGES[st]?.title ?? st}»` };
    }

    case 'mission.resetStage': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      r.mission.resetStage();
      return { ok: true, summary: 'Текущий этап перезапущен с начала' };
    }

    case 'mission.restart': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      r.mission.restart();
      return { ok: true, summary: 'Глава перезапущена заново' };
    }

    case 'towns.clearWanted': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      const town = String(params.town ?? '') as Town;
      if (town === 'all' as unknown as Town) {
        for (const t of Object.keys(TOWNS) as Town[]) r.mission.towns.clearWanted(t);
        return { ok: true, summary: 'Розыск снят во всех поселениях' };
      }
      if (!Object.hasOwn(TOWNS, town)) return { ok: false, error: 'Неизвестное поселение' };
      r.mission.towns.clearWanted(town);
      return { ok: true, summary: `Розыск снят: ${TOWNS[town].name}` };
    }

    case 'flags.set': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      const scope = String(params.scope ?? '');
      const key = String(params.key ?? '').trim();
      if (!key) return { ok: false, error: 'Не указан ключ флага' };
      const val = params.value;
      if (scope === 'mission') {
        if (!Object.hasOwn(r.mission.flags, key)) return { ok: false, error: 'Такого флага миссии нет' };
        r.mission.flags[key] = Boolean(val);
        r.mission.sync();
      } else if (scope === 'legends') {
        const cur = r.legends.get(key);
        if (cur === undefined) return { ok: false, error: 'Такого флага легенд нет' };
        const typed = typeof cur === 'number' ? Number(val) : typeof cur === 'boolean' ? Boolean(val) : String(val);
        r.legends.set(key, typed as never);
      } else if (scope === 'vaults') {
        const vf = (r.vaults as unknown as { flags?: Record<string, unknown> }).flags;
        if (!vf || !Object.hasOwn(vf, key)) return { ok: false, error: 'Такого флага убежищ нет' };
        const cur = vf[key];
        vf[key] = typeof cur === 'number' ? Number(val) : typeof cur === 'boolean' ? Boolean(val) : String(val);
      } else {
        return { ok: false, error: 'Неизвестная область флагов' };
      }
      r.saveAll();
      return { ok: true, summary: `Флаг ${scope}.${key} = ${String(val)}` };
    }

    case 'jobs.reset': {
      if (!r.mission) return { ok: false, error: 'Миссия не запущена' };
      const id = String(params.id ?? '');
      const j = r.mission.eco.jobs.find(x => x.id === id);
      if (!j) return { ok: false, error: 'Заказ не найден' };
      j.state = 'open';
      return { ok: true, summary: `Заказ «${JOBS.find(x => x.id === id)?.title ?? id}» возвращён на доску` };
    }

    default:
      return { ok: false, error: `Неизвестная команда: ${action}` };
  }
}

// ——— ДАННЫЕ ДЛЯ ИНТЕРФЕЙСА ———

export function readOverview(r: WorldRoom | null) {
  const m = r?.mission;
  const stageId = m?.stage ?? 0;
  const saveDir = WorldRoom.saveDir;
  const snaps = saveDir ? listSnapshots(saveDir) : { items: [], totalBytes: 0 };
  const flags: string[] = [];
  if (process.env.GOD_MODE) flags.push('GOD_MODE');
  if (process.env.NO_SAVE) flags.push('NO_SAVE');
  if (process.env.DEBUG_CMDS) flags.push('DEBUG_CMDS');
  if (process.env.ARENA) flags.push('ARENA');
  if (process.env.NO_ENEMIES) flags.push('NO_ENEMIES');
  return {
    live: !!r,
    code: WorldRoom.code,
    build: WorldRoom.build,
    metrics: readMetrics(),
    playersCount: r ? [...r.players.values()].filter(p => !p.offline).length : 0,
    enemiesCount: r ? r.enemies.filter(e => e.state !== ES.Dead && !e.ally).length : 0,
    stage: {
      id: stageId,
      chapter: stageId > CH1_LAST ? 2 : 1,
      title: ALL_STAGES[Math.min(stageId, ALL_STAGES.length - 1)]?.title ?? '',
      done: !!m?.done,
    },
    clock: r ? { day: r.worldDay, minutes: Math.round(r.worldTime), paused: r.clockPaused, dayMin: Math.round(1440 / (r.clockBaseRate * 60)) || DEFAULT_DAY_MIN } : null,
    event: m?.events.ev ? { kind: m.events.ev.kind, title: EVENTS[m.events.ev.kind].title, leftSec: Math.max(0, Math.round(m.events.ev.t)) } : null,
    save: {
      disabled: !saveDir,
      lastAt: r?.saves?.lastSavedAt ?? 0,
      lastError: r?.saves?.lastError ?? '',
      errorCount: r?.saves?.errorCount ?? 0,
      lastCorrupt: r?.saves?.lastCorrupt ?? '',
      snapshots: snaps.items.length,
      bytes: snaps.totalBytes,
    },
    flags,
  };
}

export function readPlayers(r: WorldRoom | null) {
  if (!r) return [];
  return [...r.players.values()].filter(p => !p.offline).map(p => {
    const pv = progView(p.base, p.prog, p.level);
    const car = r.garage.of(p.id);
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      slot: p.slot,
      level: p.level,
      xp: p.xp,
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      ap: Math.round(p.ap),
      apMax: Math.round(p.apMax),
      rads: Math.round(p.rads),
      radPenHp: Math.round(radEffects(p.rads).maxHpMul < 1 ? p.baseMaxHp - p.maxHp : 0),
      state: p.state === PS.Ok ? 'ok' : p.state === PS.Down ? 'down' : 'dead',
      timer: Math.max(0, Math.round(p.timer)),
      x: r1(p.s.x),
      y: r1(p.s.y),
      z: r1(p.s.z),
      levelId: levelAt(p.s.x),
      place: placeAt(p.s.x, p.s.z)?.name ?? '',
      weapon: p.weapon,
      ammo: p.ammo,
      caps: p.inv.caps ?? 0,
      weight: r1(invWeight(p.inv)),
      carry: r1(r.power.carry(p)),
      inv: p.inv,
      skillPts: pv.skillPts,
      perkPts: pv.perkPts,
      perks: p.prog.perks,
      god: !!p.god,
      frozen: !!p.frozen,
      inCar: car ? `${car[0].def.name} (#${car[0].id})` : '',
    };
  });
}

export function readCars(r: WorldRoom | null) {
  if (!r) return { on: false, cars: [] };
  return {
    on: r.garage.on,
    cars: r.garage.cars.map(c => {
      const driverId = c.seats[0];
      const driver = driverId ? (r.players.get(driverId)?.name ?? r.pals.find(l => l.id === driverId)?.name ?? driverId) : '';
      return {
        id: c.id,
        type: c.type,
        name: c.def.name,
        hp: Math.round(c.hp),
        maxHp: c.def.hp,
        x: r1(c.s.x),
        z: r1(c.s.z),
        place: placeAt(c.s.x, c.s.z)?.name ?? '',
        driver,
        occupants: c.seats.filter(Boolean).length,
        seats: c.seats.length,
        burning: c.fuse > 0,
        gone: c.gone > 0,
        goneSec: Math.ceil(c.gone),
      };
    }),
  };
}

export function readWorldDetails(r: WorldRoom | null) {
  const m = r?.mission;
  const enemyByKind: Record<string, number> = {};
  if (r) {
    for (const e of r.enemies) {
      if (e.state === ES.Dead || e.ally) continue;
      enemyByKind[e.def.name] = (enemyByKind[e.def.name] ?? 0) + 1;
    }
  }
  const wanted = m
    ? (Object.keys(TOWNS) as Town[]).map(t => ({ id: t, name: TOWNS[t].name, wanted: !!m.flags[wantedFlag(t)] }))
    : [];
  const flags: { scope: 'mission' | 'legends' | 'vaults'; key: string; value: unknown }[] = [];
  if (m) {
    for (const [k, v] of Object.entries(m.flags)) flags.push({ scope: 'mission', key: k, value: v });
    const leg = (r.legends as unknown as { state?: Record<string, unknown> }).state ?? (r.legends.save?.() as unknown as { flags?: Record<string, unknown> })?.flags ?? {};
    for (const [k, v] of Object.entries(leg)) {
      if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') flags.push({ scope: 'legends', key: k, value: v });
    }
    const vf = (r.vaults as unknown as { flags?: Record<string, unknown> }).flags ?? {};
    for (const [k, v] of Object.entries(vf)) {
      if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') flags.push({ scope: 'vaults', key: k, value: v });
    }
  }
  return {
    stages: ALL_STAGES.map((s, i) => ({ id: i, title: s.title })),
    events: Object.entries(EVENTS).map(([id, d]) => ({ id, title: d.title })),
    sirenSec: r ? Math.ceil(r.routine.sirenT) : 0,
    enemiesByKind: enemyByKind,
    pals: r ? r.pals.map(l => ({ id: l.id, name: l.name, state: l.state === PS.Ok ? 'ok' : 'down', hp: Math.round(l.hp), maxHp: l.maxHp, x: r1(l.s.x), z: r1(l.s.z) })) : [],
    klodOn: !!r?.klod,
    suits: r ? r.power.suits.map(s => ({ id: s.id, name: POWER[s.kind].name, hp: Math.round(s.hp), cell: Math.round(s.cell), by: s.by ? (r.players.get(s.by)?.name ?? s.by) : '', x: r1(s.x), z: r1(s.z) })) : [],
    base: r ? { pieces: r.base.pieces.size, damaged: [...r.base.pieces.values()].filter(q => q.hp < pieceHp(PIECES[q.t], q.m)).length } : { pieces: 0, damaged: 0 },
    drops: r ? r.drops.length : 0,
    wanted,
    jobs: m ? m.eco.jobs.map(j => ({ id: j.id, title: JOBS.find(d => d.id === j.id)?.title ?? j.id, state: j.state })) : [],
    flags,
    itemsCatalog: Object.entries(ITEMS).map(([id, d]) => ({ id, name: d.name, cat: d.cat, w: d.w })),
  };
}

export function readMap(r: WorldRoom | null, level = 4) {
  const lvl = Number.isFinite(level) ? level : 4;
  return {
    level: lvl,
    players: r ? [...r.players.values()].filter(p => !p.offline && levelAt(p.s.x) === lvl).map(p => ({ id: p.id, name: p.name, color: p.color, x: r1(p.s.x), z: r1(p.s.z), yaw: p.s.yaw, state: p.state })) : [],
    enemies: r ? r.enemies.filter(e => e.state !== ES.Dead && levelAt(e.x) === lvl).slice(0, 120).map(e => ({ x: r1(e.x), z: r1(e.z), name: e.def.name, ally: !!e.ally })) : [],
    cars: r && lvl === 4 && r.garage.on ? r.garage.cars.filter(c => !c.gone).map(c => ({ id: c.id, name: c.def.name, x: r1(c.s.x), z: r1(c.s.z), driver: !!c.seats[0] })) : [],
    pals: r ? r.pals.filter(l => levelAt(l.s.x) === lvl).map(l => ({ id: l.id, name: l.name, x: r1(l.s.x), z: r1(l.s.z) })) : [],
    places: lvl === 4 ? PLACES.map(p => ({ id: p.id, name: p.name, x: p.x, z: p.z })) : [],
    event: r?.mission?.events.ev && lvl === 4 ? { x: r1(r.mission.events.ev.x), z: r1(r.mission.events.ev.z), title: EVENTS[r.mission.events.ev.kind].title } : null,
  };
}
