// Испытательный стенд: страница с ?stand=1 присылает кадры и состояние, сервер пишет их в папку отчётов.
// Включается только переменной STAND_REPORTS=<папка> (её ставит tools/stand.mjs); принимает только с этого же ПК.
// Раскладка: <папка>/<run>/NN-сценарий-кадр.jpg, <run>/report.jsonl (по строке на событие), <папка>/latest.txt — последний прогон.
import express, { type Express } from 'express';
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STARTED = Date.now();
const local = (ip = '') => { ip = ip.replace(/^::ffff:/, ''); return ip === '::1' || ip.startsWith('127.'); };
const clean = (s: unknown, n = 60) => String(s ?? '').replace(/[^\p{L}\p{N}_.-]+/gu, '-').slice(0, n) || 'x';

export function serveStand(app: Express) {
  const dir = process.env.STAND_REPORTS; if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const run = `${new Date(STARTED).toISOString().replace(/[:T]/g, '-').slice(0, 16)}-${clean(process.env.STAND_COMMIT ?? 'dev', 8)}`;
  const scen = process.env.STAND_SCENARIOS || fileURLToPath(new URL('../../../stand/scenarios.json', import.meta.url));
  let n = 0;
  app.get('/stand/info', (_req, res) => res.json({ started: STARTED, run, commit: process.env.STAND_COMMIT ?? '' }));
  app.get('/stand/scenarios', (_req, res) => { try { res.type('json').send(existsSync(scen) ? readFileSync(scen, 'utf8') : '[]'); } catch { res.json([]); } });
  app.post('/stand/report', express.json({ limit: '6mb' }), (req, res) => {
    if (!local(req.socket.remoteAddress)) { res.status(403).end(); return; }
    const b = req.body ?? {}, r = join(dir, clean(b.run, 80)); mkdirSync(r, { recursive: true });
    const rec: Record<string, unknown> = { at: new Date().toISOString(), ...b }; delete rec.frame;
    if (typeof b.frame === 'string' && b.frame.startsWith('data:image/jpeg;base64,')) {
      const file = `${String(++n).padStart(3, '0')}-${clean(b.scen, 24)}-${clean(b.name, 32)}.jpg`;
      writeFileSync(join(r, file), Buffer.from(b.frame.slice(23), 'base64')); rec.frame = file;
    }
    appendFileSync(join(r, 'report.jsonl'), JSON.stringify(rec) + '\n');
    writeFileSync(join(dir, 'latest.txt'), clean(b.run, 80) + '\n');
    writeFileSync(join(dir, 'heartbeat.txt'), new Date().toISOString() + '\n');
    res.json({ ok: true });
  });
  console.log(`  Стенд: отчёты → ${dir} (прогон ${run})`);
}
