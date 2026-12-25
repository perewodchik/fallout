#!/usr/bin/env node
// Осмотр игры глазами видеокарты: поднимает СВОЙ сервер (без сохранений и без Клода), открывает игру в невидимом Chrome
// с ?debug=1, проходит шаги и складывает кадры вместе с интерфейсом, FPS и ошибки. Несколько осмотров идут разом на разных портах.
//   node tools/look.mjs --port 7801 --out reports/shots/имя --steps шаги.json [--q mid|high|low] [--stage hub] [--two] [--god 0] [--size 1280x720]
//   node tools/look.mjs --port 7801 --out … --do "time 13; tp hills; settle 6000; shot холмы; look 90 0; wait 800; shot холмы-запад"
// Шаги — язык стенда (apps/client/src/stand.ts): do, wait, settle, shot, orbit, walk, hold, person, probe. Дополнительно:
//   { "text": 1 } — текст интерфейса в журнал; { "state": 1 } — состояние; { "eval": "js" } — выражение на странице;
//   { "b": {шаг} } — тот же шаг у напарника (--two). Строкой (--do) шаги через «;»: незнакомое слово — команда пульта.
// Перед запуском нужна сборка: npm run build. Кадры reports/shots не попадают в git.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };
const port = +arg('port', 7801), out = arg('out', 'reports/shots/look'), q = arg('q', 'mid'), stage = arg('stage', 'hub');
const [W, H] = String(arg('size', '1280x720')).split('x').map(Number);
const OWN = ['wait', 'settle', 'shot', 'hold', 'text', 'state', 'person', 'walk', 'orbit', 'eval', 'probe'];
const parse = (s) => s.split(';').map(x => x.trim()).filter(Boolean).map(l => {
  const [c, ...a] = l.split(/\s+/);
  if (!OWN.includes(c)) return { do: l };
  if (c === 'wait' || c === 'settle') return { [c]: +a[0] };
  if (c === 'hold') return { hold: a[0], ms: +(a[1] ?? 1000) };
  if (c === 'walk') return { walk: [+a[0], +a[1]], ms: +(a[2] ?? 30000) };
  if (c === 'probe') return { probe: a.slice(0, 4).map(Number) };
  if (c === 'orbit') return { orbit: a[0], r: +(a[1] ?? 30), h: +(a[2] ?? 16), n: +(a[3] ?? 4) };
  return { [c]: a.join(' ') || 1 };
});
const steps = arg('do') ? parse(arg('do')) : JSON.parse(readFileSync(arg('steps'), 'utf8'));
mkdirSync(out, { recursive: true });
const logFile = join(out, 'report.txt'); writeFileSync(logFile, '');
const log = (s) => { console.log(s); appendFileSync(logFile, s + '\n'); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Очередь: разом идут не больше LOOK_SLOTS осмотров (3), иначе Маку не хватает памяти. --alone — один на всю машину (замер FPS).
const { mkdirSync: md, rmSync } = await import('node:fs'); const SLOTS = +(process.env.LOOK_SLOTS || 3), mine = [];
const slotDir = (i) => join(tmpdir(), `dust-look-slot-${i}`);
const alive = (i) => { try { process.kill(+readFileSync(join(slotDir(i), 'pid'), 'utf8'), 0); return true; } catch { return false; } };
const take = (i) => { try { md(slotDir(i)); } catch { if (alive(i)) return false; try { rmSync(slotDir(i), { recursive: true, force: true }); md(slotDir(i)); } catch { return false; } } writeFileSync(join(slotDir(i), 'pid'), String(process.pid)); mine.push(i); return true; };
process.on('exit', () => { for (const i of mine) try { rmSync(slotDir(i), { recursive: true, force: true }); } catch {} });
for (const t0 = Date.now(); ;) {
  for (let i = 0; i < SLOTS && mine.length < (arg('alone') ? SLOTS : 1); i++) if (!mine.includes(i)) take(i);
  if (mine.length >= (arg('alone') ? SLOTS : 1)) break;
  if (Date.now() - t0 > 480000) { console.log('СБОЙ: 8 минут не дождался очереди'); process.exit(1); }
  await sleep(1000 + Math.random() * 1000);
}

const server = spawn(process.execPath, [join(root, 'node_modules/tsx/dist/cli.mjs'), join(root, 'apps/server/src/index.ts')], {
  cwd: join(root, 'apps/server'), stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, PORT: String(port), NO_SAVE: '1', SAVE_DIR: mkdtempSync(join(tmpdir(), 'look-')), DEBUG_CMDS: '1', NO_KLOD: '1', NO_KLOD_TTS: '1', NO_QR: '1', START_STAGE: stage, ...(arg('god', '1') !== '0' ? { GOD_MODE: '1' } : {}) },
});
let srv = ''; server.stdout.on('data', d => { srv += d; }); server.stderr.on('data', d => { srv += d; });
let browser; const stop = async () => { try { await browser?.close(); } catch {} server.kill(); };
process.on('SIGINT', async () => { await stop(); process.exit(1); }); process.on('SIGTERM', async () => { await stop(); process.exit(1); });

async function open(name) {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  // житель до загрузки страницы: hero.ts читает его раньше, чем debug.ts успевает записать (?bot= срабатывает только со второй загрузки)
  await page.addInitScript(([name, view]) => { const heroId = 'h-look-' + name; if (localStorage.getItem('db.hero.v1')) return;
    localStorage.setItem('db.hero.v1', JSON.stringify({ v: 2, made: true, name, heroId, look: { sex: name === 'Напарник' ? 'f' : 'm', hair: 'Hair_SimpleParted', hairColor: '#3b2416', trim: '#e8b83a', num: '67' }, profile: { stats: { СИЛ: 6, ВОС: 6, ВЫН: 5, ИНТ: 6, ХАР: 5, ЛОВ: 6, УДЧ: 6 }, tags: ['Лёгкое оружие', 'Взлом', 'Наука'], bg: 2 } }));
    localStorage.setItem('db.prologue.' + heroId, '1'); if (view) localStorage.setItem('db.view', view); }, [name, arg('view', '')]);
  page.on('requestfailed', r => { if (!r.failure()?.errorText.includes('ABORTED')) log(`! ${name}: не загрузилось ${r.url()}`); });
  page.on('response', r => { if (r.status() >= 400 && !r.url().includes('/voice/')) log(`! ${name}: ${r.status()} ${r.url()}`); });
  await page.goto(`http://localhost:${port}/?debug=1&bot=${encodeURIComponent(name)}&q=${q}`);
  const t0 = Date.now();
  // не вошли за 40 с — кадр и ошибки в отчёт: сразу видно, на каком экране встали
  try { await page.waitForFunction(() => window.__net?.room && window.__ready && window.__debug, null, { timeout: 40000, polling: 300 }); }
  catch { await page.screenshot({ path: join(out, 'вход-сбой.jpg'), type: 'jpeg', quality: 70 });
    throw new Error(`${name} не вошёл: ` + JSON.stringify(await page.evaluate(() => ({ room: !!window.__net?.room, ready: !!window.__ready, dbg: !!window.__debug, err: window.__debug?.errors(10), text: document.body.innerText.slice(0, 600) })))); }
  await page.evaluate(() => window.__debug.exec('hide'));
  log(`${name}: вошёл за ${((Date.now() - t0) / 1000).toFixed(1)} с`);
  return page;
}
const exec = (p, s) => p.evaluate(s => window.__debug.exec(s), s);
const at = (p) => p.evaluate(() => { const m = window.__net.me; return [m.x, m.y ?? 0, m.z]; });
const FPS = (f) => `fps ${f.now} (мин ${f.min30s}), отрисовок ${f.calls}, тр. ${Math.round((f.tris ?? 0) / 1000)}к`;
async function shot(p, name) {
  await p.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 78 });
  const s = await p.evaluate(() => window.__debug.state());
  log(`[${name}] ${JSON.stringify(s.pos)} ${s.place} ${s.time ?? ''} | ${FPS(s.fps ?? {})}`);
}
async function step(p, s) {
  if (s.do) { const r = await exec(p, s.do); log(`> ${s.do} → ${String(r).slice(0, 1500)}`); }
  else if (s.wait) await sleep(s.wait);
  else if (s.settle) { let prev = -1, calm = 0; const t0 = Date.now(); while (Date.now() - t0 < s.settle && calm < 4) { await sleep(500); const f = await p.evaluate(() => window.__debug.fps().now); calm = Math.abs(f - prev) <= 3 ? calm + 1 : 0; prev = f; } }
  else if (s.shot) await shot(p, s.shot);
  else if (s.orbit) {
    const [x, y, z] = await at(p), r = s.r ?? 30, h = s.h ?? 16, n = s.n ?? 4;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.6; await exec(p, `cam ${x + Math.sin(a) * r} ${y + h} ${z + Math.cos(a) * r} ${x} ${y + 1} ${z}`); await sleep(1000); await shot(p, `${s.orbit}-${i + 1}`); }
    await exec(p, 'cam off');
  } else if (s.walk) {
    const [x, z] = s.walk, t0 = Date.now(), ms = s.ms ?? 30000; await p.evaluate(([x, z, ms]) => { window.__debug.walk(x, z, ms); }, [x, z, ms]);
    let a; do { await sleep(250); a = await at(p); } while (Date.now() - t0 < ms && Math.hypot(a[0] - x, a[2] - z) > 0.8);
    log(`walk → ${x}, ${z}: ${Math.hypot(a[0] - x, a[2] - z) < 0.9 ? 'дошёл' : `застрял в ${a[0].toFixed(1)}, ${a[2].toFixed(1)}`} за ${Math.round((Date.now() - t0) / 1000)} с`); await exec(p, 'stop');
  } else if (s.probe) { await exec(p, `probe ${s.probe.join(' ')}`); await sleep(9000); log('probe ' + s.probe.join(' ') + ' → ' + (await p.evaluate(() => [...document.querySelectorAll('pre')].map(e => e.textContent).join('\n'))).split('\n')[0]); }
  else if (s.person) {
    const n = await p.evaluate(id => { const f = window.__debug.findSpots(id).find(q => q.kind === 'житель'); return f ? { x: f.x, z: f.z, name: f.name } : null; }, s.person);
    if (!n) { log(`житель ${s.person} не найден`); return; }
    await exec(p, `tp ${n.x + 3} ${n.z + 3}`); await sleep(2500); const y = (await at(p))[1], d = s.d ?? 2.2;
    for (const [k, dx, dz] of [['а', 1, 0], ['б', -0.5, 0.87], ['в', -0.5, -0.87]]) { await exec(p, `cam ${n.x + dx * d} ${y + 1.4} ${n.z + dz * d} ${n.x} ${y + 1.1} ${n.z}`); await sleep(900); await shot(p, `${s.name ?? s.person}-${k}`); }
    await exec(p, 'cam off');
  } else if (s.hold) { await p.evaluate(k => window.__keys.press(k), s.hold); await sleep(s.ms ?? 1000); await p.evaluate(k => window.__keys.release(k), s.hold); }
  else if (s.text) log('--- экран:\n' + (await p.evaluate(() => (document.getElementById('root')?.innerText ?? '').replace(/\n{2,}/g, '\n').slice(0, 2500))) + '\n---');
  else if (s.state) log(JSON.stringify(await p.evaluate(() => window.__debug.state())));
  else if (s.eval) log('= ' + JSON.stringify(await p.evaluate(s.eval))?.slice(0, 3000));
}
let code = 0;
try {
  for (let i = 0; i < 120; i++) { if (server.exitCode !== null) throw new Error('сервер не поднялся:\n' + srv.slice(-1500)); if (await fetch(`http://localhost:${port}/`).then(r => r.ok, () => false)) break; await sleep(250); }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(process.platform === 'win32' ? ['--use-angle=d3d11', '--force_high_performance_gpu'] : ['--use-angle=metal']), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
  const a = await open('Осмотр'), b = arg('two') ? await open('Напарник') : null;
  for (const s of steps) { try { if (s.b) await step(b, s.b); else await step(a, s); } catch (e) { log(`! шаг ${JSON.stringify(s).slice(0, 200)} упал: ${e.message.slice(0, 300)}`); } }
  for (const [n, p] of [['Осмотр', a], ['Напарник', b]]) if (p) { const e = await p.evaluate(() => window.__debug.errors(30)); log(`ошибки консоли (${n}): ${e.length ? '\n' + e.join('\n') : 'нет'}`); log(`видеокарта: ${await p.evaluate(() => window.__debug.fps().gpu)}`); }
} catch (e) { log('СБОЙ: ' + e.message); log(srv.slice(-1500)); code = 1; }
writeFileSync(join(out, 'server.log'), srv);
await stop(); process.exit(code);
