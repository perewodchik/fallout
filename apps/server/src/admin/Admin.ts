// Админка, первый раздел — «Телепорт»: страница /admin на том же сервере, что и игра, только с ПК хоста.
// Полный замысел — docs/admin/README.md. Места — places.ts, вид — page.html, проценты и заметки — docs/progress.md (читается при каждом открытии).
import express, { type Express, type Request, type Response } from 'express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PS, S, STAGES, floorAt, inDream, inPlateau } from '@db/shared';
import { WorldRoom, type Player } from '../WorldRoom.ts';
import { SPOTS_OF, freeNear, type Spot } from './places.ts';

const PAGE = fileURLToPath(new URL('./page.html', import.meta.url)), TABLE = fileURLToPath(new URL('../../../../docs/progress.md', import.meta.url));

export interface Row { group: string; name: string; done: string; checked: string; todo: string; spots: string[] }
/** Раздел «Места» таблицы готовности: у каждой строки — группа, готовность, проверял ли владелец, чего не хватает */
export function readPlaces(md: string): { rows: Row[]; paper: string[] } {
  const part = md.replace(/\r/g, '').split('\n## Места\n')[1]?.split('\n## ')[0] ?? '', rows: Row[] = []; let group = 'Долина', head: string[] = [], paper: string[] = [];
  for (const line of part.split('\n')) {
    if (line.startsWith('### ')) { group = line.slice(4).trim(); head = []; continue; }
    if (group.startsWith('Только на бумаге')) { if (line.trim()) paper = line.trim().replace(/\.$/, '').split(', '); continue; }
    if (!line.startsWith('|')) continue;
    const c = line.split('|').slice(1, -1).map(s => s.trim()); if (/^-+$/.test(c[0])) continue;
    if (!head.length) { head = c; continue; }
    const at = (n: string) => c[head.indexOf(n)] ?? '';
    rows.push({ group, name: c[0], done: at('Готово'), checked: at('Проверял владелец') || 'нет', todo: at('Чего не хватает'), spots: (SPOTS_OF[c[0]] ?? []).map(s => s.name) });
  }
  return { rows, paper };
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
  else { const q = freeNear(to.at, taken); taken.push(q); m.teleport(p, q); if (to.look) p.s.yaw = Math.atan2(q[0] - to.look[0], q[1] - to.look[1]); }
  if (wasCity && !inPlateau(p.s.x)) m.plateau.giveBack(p);   // сданное на Арке оружие не остаётся в камере хранения
  r.fx.push({ k: 'warp', id: p.id, yaw: p.s.yaw });
  if (withKlod && !inDream(p.s.x)) klod!.behind(p);
  return '';
}

/** Адрес, по которому открыта страница: только сам ПК. Чужой сайт, подставивший своё имя, сюда не попадёт */
const ownHost = (req: Request) => { const h = String(req.headers.host ?? '').replace(/:\d+$/, ''); return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || WorldRoom.urls.some(u => new URL(u).hostname === h); };
export function serveAdmin(app: Express, isHost: (req: Request) => boolean) {
  const guard = (req: Request, res: Response) => { if (isHost(req) && ownHost(req)) return true; res.status(403).type('text').send('Админка открывается только на ПК, где запущена игра.'); return false; };
  app.get('/admin', (req, res) => { if (guard(req, res)) res.type('html').set('Cache-Control', 'no-store').send(readFileSync(PAGE, 'utf8')); });
  app.get('/api/admin', (req, res) => {
    if (!guard(req, res)) return; const r = WorldRoom.live, m = r?.mission; let md = ''; try { md = readFileSync(TABLE, 'utf8'); } catch { /* таблицы нет — список пуст */ }
    res.set('Cache-Control', 'no-store').json({ ...readPlaces(md), early: !!m && m.stage < S.light, stage: m ? STAGES[Math.min(m.stage, STAGES.length - 1)]?.title ?? '' : '',
      players: r ? [...r.players.values()].filter(p => !p.offline).map(p => ({ id: p.id, name: p.name, back: back.has(p) })) : [] });
  });
  app.post('/api/admin/teleport', express.json({ type: () => true, limit: '2kb' }), (req, res) => {
    if (!guard(req, res)) return;
    let same = false; try { same = new URL(String(req.headers.origin)).host === req.headers.host; } catch { /* нет адреса страницы */ } if (!same) { res.status(403).json({ error: 'Чужая страница' }); return; }
    const r = WorldRoom.live, who = String(req.body?.player ?? ''), home = req.body?.back === true, name = String(req.body?.place ?? '');
    const spot = home ? null : Object.hasOwn(SPOTS_OF, name) ? SPOTS_OF[name][Number(req.body?.spot)] : undefined;
    if (!home && !spot) { res.status(400).json({ error: 'Такого места нет' }); return; }
    const ps = r ? [...r.players.values()].filter(p => !p.offline && (who === 'all' || p.id === who)) : []; if (!r || !ps.length) { res.status(409).json({ error: 'В игре никого нет. Зайдите в игру и попробуйте снова' }); return; }
    const taken: [number, number][] = [], bad = ps.map(p => [p.name, teleport(r, p, spot ?? null, taken)]).filter(([, e]) => e);
    res.json({ error: bad.map(([n, e]) => `${n}: ${e}`).join('. ') });
  });
}
