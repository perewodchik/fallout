// Скриншоты макета в headless Chromium (программный WebGL — медленно, 30–120 с на экран).
// Пример: node tools/shoot.mjs --screen hud --out /tmp/hud.png [--dsf 2] [--w 1440 --h 810] [--wait 6000]
//         [--mouse 980,560] [--say "обыщи ящик|стреляй по гулям"] [--tabs inv,data] [--click "#selector"]
// Нужен запущенный сервер: node serve.mjs. three.js берётся из node_modules (npm install), а не с CDN.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const screen = arg('screen', 'menu'), out = arg('out', `/tmp/${screen}.png`), wait = +arg('wait', 6000);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +arg('w', 1600), height: +arg('h', 900) }, deviceScaleFactor: +arg('dsf', 1) });
const errs = [];
p.on('console', m => { const t = m.text(); if (['error', 'warning'].includes(m.type()) && !/GPU stall|ERR_FAILED|ReadPixels/.test(t)) errs.push(`${m.type()}: ${t}`); });
p.on('pageerror', e => errs.push('PAGEERR ' + e.stack));
await p.route('https://unpkg.com/three@0.170.0/**', r => r.fulfill({ path: join(root, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
await p.goto(`${arg('url', 'http://localhost:8080')}/#${screen}`);
await p.waitForFunction(s => document.querySelector(`#s-${s}.on`), screen, { timeout: 400000 });
if (arg('mouse')) { const [x, y] = arg('mouse').split(',').map(Number); await p.mouse.move(x, y); }
await p.waitForTimeout(3000);
if (arg('eval')) { console.log('eval →', await p.evaluate(arg('eval'))); await p.waitForTimeout(2000); }
for (const sel of (arg('click', '') || '').split('|').filter(Boolean)) { await p.evaluate(s => document.querySelector(s)?.click(), sel); await p.waitForTimeout(2500); }
for (const cmd of (arg('say', '') || '').split('|').filter(Boolean)) {
  await p.evaluate(t => { const i = document.querySelector('.screen.on #kInput, .screen.on .kinput'); i.value = t; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }, cmd);
  await p.waitForTimeout(+arg('step', 10000));
}
await p.waitForTimeout(wait);
const shot = async f => { await p.evaluate(() => document.getElementById('mocknav').style.visibility = 'hidden'); await p.screenshot({ path: f, timeout: 400000 }); await p.evaluate(() => document.getElementById('mocknav').style.visibility = ''); };
await shot(out);
for (const t of (arg('tabs', '') || '').split(',').filter(Boolean)) { await p.evaluate(t => document.querySelector(`#pTabs span[data-t=${t}]`)?.click(), t); await p.waitForTimeout(4000); await shot(out.replace(/\.png$/, `-${t}.png`)); }
const log = await p.evaluate(() => [...document.querySelectorAll('.screen.on #kLog div, .screen.on .klog div')].map(d => d.textContent).join('\n'));
if (log) console.log(log);
console.log(errs.slice(0, 20).join('\n') || 'no errors');
await b.close();
