#!/usr/bin/env node
// Загрузчик испытательного стенда DUST BUDDIES: запустить один раз и больше не трогать.
//   git fetch origin claude/cloud-playtest && git show FETCH_HEAD:tools/stand-boot.mjs > /tmp/stand-boot.mjs && node /tmp/stand-boot.mjs
// Раз в минуту берёт из ветки управления (claude/cloud-playtest) свежий tools/stand.mjs и stand/branch.txt —
// какую ветку игры проверять. Поменялся скрипт или ветка — мягко перезапускает стенд сам (Ctrl+C не нужен).
// Сам стенд (tools/stand.mjs) тянет новые коммиты проверяемой ветки, пересобирает игру и шлёт отчёты.
// Ничего не ставит и не трогает вашу папку: только git fetch и временный файл со скриптом.
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const CONTROL = process.env.STAND_CONTROL || 'claude/cloud-playtest';
const EVERY = Number(process.env.STAND_EVERY || 60) * 1000;
const say = (s) => console.log(`[загрузчик ${new Date().toLocaleTimeString('ru-RU')}] ${s}`);
const git = (...a) => { const r = spawnSync('git', a, { encoding: 'utf8', maxBuffer: 64 << 20 }); return { ok: r.status === 0, out: r.stdout || '', err: (r.stderr || '').trim() }; };
const top = git('rev-parse', '--show-toplevel');
if (!top.ok) { console.error('[загрузчик] запустите в папке игры (fallout-game)'); process.exit(1); }

const dir = join(tmpdir(), 'dust-buddies-stand'); mkdirSync(dir, { recursive: true });
let child = null, running = { sha: '', branch: '' }, quitting = false, lastFail = 0, starts = 0;

function fetchControl() {
  if (!git('fetch', '--quiet', 'origin', `+refs/heads/${CONTROL}:refs/remotes/origin/${CONTROL}`).ok) return null;
  const s = git('show', `origin/${CONTROL}:tools/stand.mjs`); if (!s.ok) return null;
  const b = git('show', `origin/${CONTROL}:stand/branch.txt`);
  const branch = process.env.STAND_BRANCH || (b.ok && b.out.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#'))) || CONTROL;
  return { code: s.out, sha: createHash('sha1').update(s.out).digest('hex'), branch };
}
function stopChild() {
  const c = child; child = null; if (!c || c.exitCode !== null) return Promise.resolve();
  return new Promise(done => { const t = setTimeout(() => { try { c.kill('SIGKILL'); } catch {} done(); }, 15000); c.once('exit', () => { clearTimeout(t); done(); }); c.kill('SIGINT'); });
}
async function startChild(want) {
  await stopChild();
  const file = join(dir, `stand-${want.sha.slice(0, 8)}.mjs`); writeFileSync(file, want.code);
  running = { sha: want.sha, branch: want.branch };
  say(`запускаю стенд: проверяю ветку ${want.branch} (скрипт ${want.sha.slice(0, 8)})`);
  const c = spawn(process.execPath, [file], { stdio: 'inherit', env: { ...process.env, STAND_BRANCH: want.branch, STAND_BOOT: '1', ...(starts++ ? { STAND_RESTART: '1' } : {}) } });
  child = c;
  c.on('exit', (code) => { if (child !== c || quitting) return; child = null; lastFail = Date.now(); say(`стенд остановился (код ${code}). Попробую снова через 5 минут или сразу, как в ветке ${CONTROL} появится исправление.`); });
}
let busy = false;
async function tick() {
  if (busy || quitting) return; busy = true;
  try {
    const want = fetchControl();
    if (!want) { if (!child) say('GitHub недоступен — попробую через минуту'); return; }
    const changed = want.sha !== running.sha || want.branch !== running.branch;
    if (changed && child) say(want.branch !== running.branch ? `ветка для проверки сменилась: ${running.branch} → ${want.branch}` : 'вышла новая версия стенда — перезапускаю его');
    if (changed || (!child && Date.now() - lastFail > 5 * 60000)) await startChild(want);
  } finally { busy = false; }
}
const quit = async () => { if (quitting) return; quitting = true; say('выключаюсь'); await stopChild(); process.exit(0); };
process.on('SIGINT', quit); process.on('SIGTERM', quit);
say(`слежу за веткой ${CONTROL}: свежий скрипт стенда и stand/branch.txt раз в ${EVERY / 1000} с. Остановить — Ctrl+C.`);
await tick();
setInterval(tick, EVERY);
