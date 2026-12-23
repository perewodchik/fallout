// Локальная админка DUST BUDDIES: страница /admin на сервере игры, только с ПК хоста (без сетевой части).
// Разделы: Обзор, Телепорт, Игроки, Машины (телепорт существующей без спавна), Мир, Сюжет и сохранения, Готовность, Баги, Карта, Логи.
import express, { type Express, type Request, type Response } from 'express';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PS, S, STAGES, floorAt, inDream, inPlateau, placeAt } from '@db/shared';
import { WorldRoom, type Player } from '../WorldRoom.ts';
import { SPOTS_OF, freeNear, type Spot } from './places.ts';
import { readCars, readMap, readOverview, readPlayers, readWorldDetails, runAdminOp, type OpResult } from './AdminOps.ts';
import { readGameProgress, updateGameProgress } from './ProgressParser.ts';
import { listSnapshots } from './Snapshots.ts';
import { exportLogsTxt, tailLogs, type LogLevel } from './LogTap.ts';
import { listEvents, readAudit } from './EventTap.ts';
import { DEFAULT_BUGS_DIR, createBug, listBugs, readBugReport, toggleBug } from '../Bugs.ts';

const PAGE = fileURLToPath(new URL('./page.html', import.meta.url));
const TABLE = fileURLToPath(new URL('../../../../docs/progress.md', import.meta.url));

export interface Row { group: string; name: string; done: string; checked: string; todo: string; spots: string[] }
/** Раздел «Места» таблицы готовности: у каждой строки — группа, готовность, проверял ли владелец, чего не хватает */
export function readPlaces(md: string): { rows: Row[]; paper: string[] } {
  const g = readGameProgress(md);
  return {
    rows: g.places.map(p => ({ group: p.group, name: p.name, done: p.done, checked: p.checked, todo: p.todo, spots: p.spots })),
    paper: g.paper,
  };
}

/** Куда вернуть после проверки: место каждого игрока до первого переноса */
const back = new WeakMap<Player, { x: number; z: number; y: number; yaw: number }>();

/** Перенести одного игрока. Возвращает причину отказа или '' */
export function teleport(r: WorldRoom, p: Player, to: Spot | null, taken: [number, number][] = []): string {
  const m = r.mission; if (!m) return 'Мир ещё не начат';
  const old = back.get(p); if (!to && !old) return 'Возвращаться некуда';
  if (p.ride) return 'Игрок сейчас на лестнице или в лифте. Подождите пару секунд';
  const klod = r.klod?.body, withKlod = !!klod && !r.garage.of(klod.id) && Math.hypot(klod.s.x - p.s.x, klod.s.z - p.s.z) < 30;
  r.garage.leave(p.id); r.chairs.leave(p.id); r.drop(p); if (p.carriedBy) { const h = r.players.get(p.carriedBy); if (h) r.drop(h); }
  if (p.state !== PS.Ok) { p.state = PS.Ok; p.hp = p.maxHp; p.timer = 0; p.revive = 0; }
  if (!old && to && !inDream(p.s.x)) back.set(p, { x: p.s.x, z: p.s.z, y: p.s.y, yaw: p.s.yaw });
  const wasCity = inPlateau(p.s.x);
  if (!to) { m.teleport(p, [old!.x, old!.z]); p.s.y = Math.max(old!.y, floorAt(old!.x, old!.z)); p.s.yaw = old!.yaw; back.delete(p); }
  else if (to.dream) { const no = r.vaults.dream.sleep(p); if (no) return no; }
  else { const q = freeNear(to.at, taken, to.y); taken.push(q); m.teleport(p, q); if (to.y !== undefined) p.s.y = to.y; if (to.look) p.s.yaw = Math.atan2(q[0] - to.look[0], q[1] - to.look[1]); }
  if (wasCity && !inPlateau(p.s.x)) m.plateau.giveBack(p);   // сданное на Арке оружие не остаётся в камере хранения
  r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
  if (withKlod && !inDream(p.s.x)) klod!.behind(p);
  return '';
}

function runQueued(r: WorldRoom | null, action: string, params: Record<string, unknown>): Promise<OpResult> {
  if (!r) return Promise.resolve(runAdminOp(null, action, params));
  return new Promise(resolve => {
    let done = false;
    const exec = () => { if (done) return; done = true; clearTimeout(timer); resolve(runAdminOp(r, action, params)); };
    r.adminQueue.push(exec);
    const timer = setTimeout(exec, 80);
  });
}

function readProgressMd(): string {
  try { return readFileSync(TABLE, 'utf8'); } catch { return ''; }
}

/** Адрес, по которому открыта страница: только сам ПК. Чужой сайт, подставивший своё имя, сюда не попадёт */
const ownHost = (req: Request) => {
  const h = String(req.headers.host ?? '').replace(/:\d+$/, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || WorldRoom.urls.some(u => new URL(u).hostname === h);
};

const sameOrigin = (req: Request) => {
  try { return new URL(String(req.headers.origin)).host === req.headers.host; } catch { return false; }
};

export function serveAdmin(app: Express, isHost: (req: Request) => boolean, bugsDir = DEFAULT_BUGS_DIR) {
  const guard = (req: Request, res: Response) => {
    if (isHost(req) && ownHost(req)) return true;
    res.status(403).type('text').send('Админка открывается только на ПК, где запущена игра.');
    return false;
  };
  const guardPost = (req: Request, res: Response) => {
    if (!guard(req, res)) return false;
    if (!sameOrigin(req)) { res.status(403).json({ error: 'Чужая страница' }); return false; }
    return true;
  };

  // Страница админки
  app.get('/admin', (req, res) => {
    if (guard(req, res)) res.type('html').set('Cache-Control', 'no-store').send(readFileSync(PAGE, 'utf8'));
  });

  // Совместимость со старым разделом «Телепорт»
  app.get('/api/admin', (req, res) => {
    if (!guard(req, res)) return;
    const r = WorldRoom.live, m = r?.mission;
    res.set('Cache-Control', 'no-store').json({
      ...readPlaces(readProgressMd()),
      early: !!m && m.stage < S.light,
      stage: m ? STAGES[Math.min(m.stage, STAGES.length - 1)]?.title ?? '' : '',
      players: r ? [...r.players.values()].filter(p => !p.offline).map(p => ({ id: p.id, name: p.name, back: back.has(p) })) : [],
    });
  });

  app.post('/api/admin/teleport', express.json({ type: () => true, limit: '2kb' }), (req, res) => {
    if (!guardPost(req, res)) return;
    const r = WorldRoom.live, who = String(req.body?.player ?? ''), home = req.body?.back === true, name = String(req.body?.place ?? '');
    const spot = home ? null : Object.hasOwn(SPOTS_OF, name) ? SPOTS_OF[name][Number(req.body?.spot)] : undefined;
    if (!home && !spot) { res.status(400).json({ error: 'Такого места нет' }); return; }
    const ps = r ? [...r.players.values()].filter(p => !p.offline && (who === 'all' || p.id === who)) : [];
    if (!r || !ps.length) { res.status(409).json({ error: 'В игре никого нет. Зайдите в игру и попробуйте снова' }); return; }
    const taken: [number, number][] = [], bad = ps.map(p => [p.name, teleport(r, p, spot ?? null, taken)]).filter(([, e]) => e);
    res.json({ error: bad.map(([n, e]) => `${n}: ${e}`).join('. ') });
  });

  // Полное состояние админки (обзор, игроки, машины, мир, снимки)
  app.get('/api/admin/state', (req, res) => {
    if (!guard(req, res)) return;
    const r = WorldRoom.live;
    const snaps = WorldRoom.saveDir ? listSnapshots(WorldRoom.saveDir) : { items: [], totalBytes: 0 };
    res.set('Cache-Control', 'no-store').json({
      overview: readOverview(r),
      players: readPlayers(r),
      cars: readCars(r),
      world: readWorldDetails(r),
      snapshots: snaps,
    });
  });

  // Выполнение любой команды админки
  app.post('/api/admin/op', express.json({ type: () => true, limit: '32kb' }), async (req, res) => {
    if (!guardPost(req, res)) return;
    const action = String(req.body?.action ?? '');
    const params = req.body?.params && typeof req.body.params === 'object' ? req.body.params as Record<string, unknown> : {};
    if (!action) { res.status(400).json({ ok: false, error: 'Не указана команда' }); return; }
    const result = await runQueued(WorldRoom.live, action, params);
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Карта сверху по уровню
  app.get('/api/admin/map', (req, res) => {
    if (!guard(req, res)) return;
    const level = Number(req.query.level ?? 4);
    res.set('Cache-Control', 'no-store').json(readMap(WorldRoom.live, level));
  });

  // Логи, события и журнал действий админки
  app.get('/api/admin/logs', (req, res) => {
    if (!guard(req, res)) return;
    const level = String(req.query.level ?? 'all') as LogLevel | 'all';
    const n = Number(req.query.n ?? 200);
    res.set('Cache-Control', 'no-store').json({
      events: listEvents(n),
      logs: tailLogs(n, level),
      audit: readAudit(WorldRoom.saveDir, n),
    });
  });

  app.get('/api/admin/logs.txt', (req, res) => {
    if (!guard(req, res)) return;
    res.set('Content-Disposition', 'attachment; filename="dust-buddies-logs.txt"').type('text/plain; charset=utf-8').send(exportLogsTxt());
  });

  // Готовность всей игры (docs/progress.md)
  app.get('/api/admin/progress', (req, res) => {
    if (!guard(req, res)) return;
    res.set('Cache-Control', 'no-store').json(readGameProgress(readProgressMd()));
  });

  app.post('/api/admin/progress', express.json({ type: () => true, limit: '8kb' }), (req, res) => {
    if (!guardPost(req, res)) return;
    const kind = req.body?.kind === 'quests' ? 'quests' : req.body?.kind === 'places' ? 'places' : null;
    const name = String(req.body?.name ?? '').trim();
    if (!kind || !name) { res.status(400).json({ error: 'Укажите раздел и название объекта' }); return; }
    const patch = {
      kind,
      name,
      ...(req.body?.done !== undefined ? { done: String(req.body.done) } : {}),
      ...(req.body?.checked !== undefined ? { checked: String(req.body.checked) } : {}),
      ...(req.body?.todo !== undefined ? { todo: String(req.body.todo) } : {}),
    };
    const upd = updateGameProgress(readProgressMd(), patch);
    if (!upd.ok || !upd.md) { res.status(400).json({ error: upd.error ?? 'Не удалось обновить таблицу' }); return; }
    writeFileSync(TABLE, upd.md, 'utf8');
    res.json({ ok: true, progress: readGameProgress(upd.md) });
  });

  // Синхронизация багов (bugs/BUGS.md)
  app.get('/api/admin/bugs', (req, res) => {
    if (!guard(req, res)) return;
    res.set('Cache-Control', 'no-store').json({ bugs: listBugs(bugsDir), file: 'bugs/BUGS.md' });
  });

  app.get('/api/admin/bugs/:id', (req, res) => {
    if (!guard(req, res)) return;
    const report = readBugReport(req.params.id, bugsDir);
    res.set('Cache-Control', 'no-store').json({ id: req.params.id, report: report ?? '' });
  });

  app.post('/api/admin/bugs', express.json({ type: () => true, limit: '32kb' }), (req, res) => {
    if (!guardPost(req, res)) return;
    const text = String(req.body?.text ?? '').trim();
    if (!text) { res.status(400).json({ error: 'Опишите баг словами' }); return; }
    const pid = String(req.body?.pid ?? '');
    const r = WorldRoom.live;
    const p = pid && r ? r.players.get(pid) : undefined;
    const place = String(req.body?.place ?? '').trim() || (p ? (placeAt(p.s.x, p.s.z)?.name ?? '') : '');
    const meta = {
      screen: 'admin',
      ...(place ? { place } : {}),
      ...(p ? { x: p.s.x, y: p.s.y, z: p.s.z, yaw: p.s.yaw, hero: p.name, weapon: p.weapon || undefined } : {}),
    };
    try {
      const bug = createBug({ text, meta }, bugsDir);
      res.status(201).json({ bug });
    } catch (e) {
      res.status(400).json({ error: String((e as Error)?.message ?? e) });
    }
  });

  app.post('/api/admin/bugs/:id/toggle', express.json({ type: () => true, limit: '4kb' }), (req, res) => {
    if (!guardPost(req, res)) return;
    if (typeof req.body?.fixed !== 'boolean') { res.status(400).json({ error: 'Ожидается fixed: boolean' }); return; }
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const bug = toggleBug(req.params.id, req.body.fixed, bugsDir, note);
    if (!bug) { res.status(404).json({ error: 'Баг не найден' }); return; }
    res.json({ bug });
  });
}
