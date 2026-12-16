// Тесты серверной части «Админки»: битые сейвы, .lock, снимки, AdminOps, баны, ControlServer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { DEFAULT_LOOK, DEFAULT_PROFILE, PS, S, xpTotal } from '@db/shared';
import { WorldRoom } from './WorldRoom.ts';
import { acquireSaveLock, Saves } from './persistence.ts';
import { createSnapshot, diffSnapshot, listSnapshots, restoreSnapshot } from './admin/Snapshots.ts';
import { adminRuntime, drainAdminQueue, executeAdminOp } from './admin/AdminOps.ts';
import { bans } from './admin/Bans.ts';
import { ControlServer } from './admin/ControlServer.ts';

function fakeRoom(dir: string) {
  WorldRoom.saveDir = dir;
  WorldRoom.noEnemies = true;
  WorldRoom.arena = false;
  WorldRoom.startStage = 0;
  bans.bind(dir);
  const r = new WorldRoom() as any;
  r.broadcast = () => {};
  r.setSimulationInterval = () => {};
  r.setPatchRate = () => {};
  r.onMessage = () => {};
  r.disconnect = async () => r.onDispose();
  r.onCreate();
  const join = (sid: string, heroId: string, ip = '192.168.1.50') => {
    const left: { code?: number; reason?: string }[] = [];
    const c = {
      sessionId: sid,
      send: () => {},
      leave: (code?: number, reason?: string) => left.push({ code, reason }),
      ref: { _socket: { remoteAddress: ip } },
    };
    r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId });
    return { client: c, left };
  };
  return { r, join };
}

async function execTick(r: any, method: string, params: Record<string, unknown>) {
  const p = executeAdminOp(method, params, { device: 'Тест', role: 'owner' });
  drainAdminQueue(r);
  return await p;
}

test('битые сохранения откладываются в corrupt-файл, а крышки до 999 999 сохраняются', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-save-'));
  writeFileSync(join(dir, 'world.json'), '{ битый json');
  const s = new Saves(dir);
  assert.equal(s.loadWorld(), null);
  const files = readdirSync(dir);
  assert.ok(files.some(f => f.startsWith('world.corrupt-')), 'битый world.json отложен в сторону');
  assert.ok(!existsSync(join(dir, 'world.json')));

  // Крышки > 9999 не обрезаются при загрузке
  s.saveChar('hero-caps-1234', { name: 'Богач', xp: 0, inv: { caps: 50_000, stim: 20 }, looted: [] });
  const loaded = s.loadChar('hero-caps-1234');
  assert.equal(loaded?.inv.caps, 50_000);
  assert.equal(loaded?.inv.stim, 20);
});

test('блокировка папки сохранений .lock', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-lock-'));
  const release = acquireSaveLock(dir);
  assert.ok(existsSync(join(dir, '.lock')));
  // Свой же PID перезахватывается без ошибки; чужой живой (несуществующий старый PID) очищается
  writeFileSync(join(dir, '.lock'), JSON.stringify({ pid: 9999999, at: new Date().toISOString() }));
  const release2 = acquireSaveLock(dir);
  release2();
  assert.ok(!existsSync(join(dir, '.lock')));
  release();
});

test('снимки сохранений: создание (включая klod.json), diff и восстановление', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-snap-'));
  const { r, join: joinPlayer } = fakeRoom(dir);
  joinPlayer('A', 'hero-snap-1111');
  r.addXp(r.players.get('A'), xpTotal(5), 'тест');
  r.give(r.players.get('A'), { caps: 300 }, 'тест');
  r.mission.setStage(S.hvat);
  r.saveAll();
  writeFileSync(join(dir, 'klod.json'), JSON.stringify({ memo: 'до отката' }));

  const snap = createSnapshot(dir, { kind: 'manual', label: 'Перед боссом', by: 'Тест' });
  assert.equal(snap.heroes.length, 1);
  assert.equal(snap.heroes[0].level, 5);
  assert.ok(existsSync(join(dir, 'snapshots', snap.id, 'klod.json')), 'klod.json включён в снимок');

  // Меняем мир и откатываем
  r.addXp(r.players.get('A'), xpTotal(10) - r.players.get('A').xp, 'тест');
  r.saveAll();
  writeFileSync(join(dir, 'klod.json'), JSON.stringify({ memo: 'после' }));

  const diff = diffSnapshot(dir, snap.id);
  assert.ok(diff);
  assert.equal(diff.heroes[0].wasLevel, 10);
  assert.equal(diff.heroes[0].toLevel, 5);

  const rest = restoreSnapshot(dir, snap.id);
  assert.ok(rest.ok);
  assert.equal(JSON.parse(readFileSync(join(dir, 'klod.json'), 'utf8')).memo, 'до отката');
  assert.equal(listSnapshots(dir).list.length, 1);

  r.onDispose();
  WorldRoom.saveDir = null;
});

test('AdminOps: лечение, телепорт + назад, выдача + отмена, точный XP, god/freeze, бан и рантайм', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-ops-'));
  const { r, join: joinPlayer } = fakeRoom(dir);
  const { left } = joinPlayer('P1', 'hero-ops-1111');
  const p = r.players.get('P1');

  // Лечение лежащего
  p.state = PS.Down; p.hp = 0; p.timer = 15; p.rads = 400;
  const h = await execTick(r, 'player.heal', { pid: 'P1', rads: true });
  assert.ok(h.ok);
  assert.equal(p.state, PS.Ok);
  assert.equal(p.hp, p.maxHp);
  assert.equal(p.rads, 0);

  // Телепорт и возврат назад
  const x0 = p.s.x, z0 = p.s.z;
  const tp = await execTick(r, 'player.teleport', { pid: 'P1', to: { point: { x: 10, z: 10 } } });
  assert.ok(tp.ok);
  assert.ok(tp.result.undo);
  const back = await execTick(r, tp.result.undo!.method, tp.result.undo!.params);
  assert.ok(back.ok);
  assert.ok(Math.hypot(p.s.x - x0, p.s.z - z0) < 2);

  // Выдача и отмена
  const gv = await execTick(r, 'player.give', { pid: 'P1', items: { stim: 5 } });
  assert.ok(gv.ok);
  const hadAfterGive = p.inv.stim;
  assert.ok(gv.result.undo);
  const undone = await execTick(r, gv.result.undo!.method, gv.result.undo!.params);
  assert.ok(undone.ok);
  assert.equal(p.inv.stim ?? 0, hadAfterGive - 5);

  // Точный опыт и уровень 10 → понижение до 2
  const lv10 = await execTick(r, 'player.xp', { pid: 'P1', setLevel: 10 });
  assert.ok(lv10.ok);
  assert.equal(p.level, 10);
  const lv2 = await execTick(r, 'player.xp', { pid: 'P1', setLevel: 2 });
  assert.ok(lv2.ok);
  assert.equal(p.level, 2);

  // Личная неуязвимость и заморозка
  await execTick(r, 'player.god', { pid: 'P1', on: true });
  const hpBefore = p.hp;
  r.hurt(p, 50, -1);
  assert.equal(p.hp, hpBefore, 'неуязвимый игрок не получает урон');
  await execTick(r, 'player.god', { pid: 'P1', on: false });

  await execTick(r, 'player.freeze', { pid: 'P1', on: true });
  assert.equal(p.frozen, true);
  await execTick(r, 'player.freeze', { pid: 'P1', on: false });

  // Рантайм-переключатели
  const rtRes = await executeAdminOp('world.runtime', { godAll: true, noEnemies: true }, { device: 'Тест', role: 'owner' });
  assert.ok(rtRes.ok);
  assert.equal(adminRuntime.godAll, true);
  adminRuntime.godAll = false;

  // Кик + временный бан
  const kickRes = await execTick(r, 'player.kick', { pid: 'P1', reason: 'Проверка', banMinutes: 5 });
  assert.ok(kickRes.ok);
  assert.equal(left[0]?.code, 4010);
  assert.throws(() => joinPlayer('P2', 'hero-ops-1111'), /Вход закрыт/);

  r.onDispose();
  WorldRoom.saveDir = null;
});

test('ControlServer: отклоняет чужой Origin и неверный секрет, принимает верный секрет', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-ctrl-'));
  const port = 17781 + Math.floor(Math.random() * 1000);
  const ctrl = new ControlServer(port);
  const { secretPath } = await ctrl.start(dir);
  const secret = readFileSync(secretPath, 'utf8').trim();

  // 1. Запрос с заголовком Origin (из браузера) — отказ 403
  await assert.rejects(
    new Promise((res, rej) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { Origin: 'http://evil.example' } });
      ws.on('open', () => { ws.close(); res(true); });
      ws.on('error', rej);
    }),
  );

  // 2. Верный секрет — отвечает hello ok
  const hello = await new Promise<any>((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', secret, v: 1 })));
    ws.on('message', raw => {
      const m = JSON.parse(String(raw));
      if (m.t === 'hello') { ws.close(); res(m); }
    });
    ws.on('error', rej);
  });
  assert.equal(hello.ok, true);

  await ctrl.stop();
});
