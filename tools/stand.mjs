#!/usr/bin/env node
// Испытательный стенд DUST BUDDIES для Мака хоста: `npm run stand` (один раз запустить и оставить работать).
// Что делает, кругами раз в минуту:
//   1. держит рядом с вашей папкой отдельную копию игры (git worktree «<папка>-stand») на ветке разработки
//      (по умолчанию claude/cloud-playtest) — ВАША папка, её ветка и несохранённые правки не трогаются вообще;
//   2. тянет из GitHub новые коммиты этой ветки (только вперёд); появились — пересобирает клиент и перезапускает сервер стенда (порт 7790);
//   3. один раз открывает игру в Chrome с ?debug=1&stand=1 — страница сама проходит сценарии stand/scenarios.json
//      и присылает кадры (снятые вашей видеокартой), FPS, ошибки и состояние;
//   4. складывает отчёты в «<папка>-reports» и отправляет их в ветку playtest-reports (один коммит, перезаписывается).
// Остановить — Ctrl+C. Мак не засыпает, пока стенд работает (caffeinate). Подробности — README, раздел «Испытательный стенд».
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync, mkdirSync, createWriteStream } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const BRANCH = process.env.STAND_BRANCH || 'claude/cloud-playtest';
const REPORTS = process.env.STAND_REPORTS_BRANCH || 'playtest-reports';
const PORT = Number(process.env.STAND_PORT || 7790);
const EVERY = Number(process.env.STAND_EVERY || 60) * 1000;
const KEEP = Number(process.env.STAND_KEEP || 6);            // сколько последних прогонов держать в отчётах
const START_STAGE = process.env.STAND_STAGE || 'hub';
const isMac = process.platform === 'darwin';

let server = null, serverLog = null, awake = null;   // объявлены первыми: die() → cleanup() может сработать при первой же проверке
const say = (s) => console.log(`[стенд ${new Date().toLocaleTimeString('ru-RU')}] ${s}`);
const die = (s) => { console.error(`\n[стенд] СТОП: ${s}\n`); cleanup(); process.exit(1); };
function git(cwd, ...args) { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }; }
function must(cwd, ...args) { const r = git(cwd, ...args); if (!r.ok) die(`git ${args.join(' ')}\n${r.err}`); return r.out; }

// ---------- Node.js: сборке (vite 8, colyseus 0.18) нужен 22.12+; ничего не ставим — ищем уже установленный ----------
const NEED = [22, 12];
const verOf = (bin) => { const r = spawnSync(bin, ['-v'], { encoding: 'utf8' }); const m = /^v(\d+)\.(\d+)/.exec((r.stdout || '').trim()); return m ? [+m[1], +m[2]] : null; };
const newer = (a, b) => !b || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
const enough = (v) => v && !newer(NEED, v) ;
function findNode() {
  if (enough(verOf(process.execPath))) return process.execPath;
  const H = process.env.HOME || '', c = [];
  // nvm, fnm, asdf, volta, Homebrew, установщик с nodejs.org
  for (const base of ['.nvm/versions/node', 'Library/Application Support/fnm/node-versions', '.local/share/fnm/node-versions', '.asdf/installs/nodejs', '.volta/tools/image/node'].map(b => join(H, b)))
    if (existsSync(base)) for (const d of readdirSync(base)) c.push(join(base, d, 'bin', 'node'), join(base, d, 'installation', 'bin', 'node'));
  for (const d of ['/opt/homebrew/opt', '/usr/local/opt']) if (existsSync(d)) for (const n of readdirSync(d)) if (/^node(@\d+)?$/.test(n)) c.push(join(d, n, 'bin', 'node'));
  c.push('/opt/homebrew/bin/node', '/usr/local/bin/node');
  let best = null, bv = null;
  for (const f of c) { if (!existsSync(f)) continue; const v = verOf(f); if (enough(v) && newer(v, bv)) { best = f; bv = v; } }
  return best;
}
const NODE = findNode();
if (!NODE) die(`для сборки игры нужен Node.js ${NEED.join('.')} или новее, а у вас ${process.version}, и более нового на Маке я не нашёл. Поставьте Node 22 (с nodejs.org или «brew install node@22») и запустите стенд заново.`);
const nodeVer = (verOf(NODE) || []).join('.');
if (NODE !== process.execPath) say(`ваш node ${process.version} не годится для сборки — беру установленный ${NODE} (v${nodeVer})`);
const childEnv = { ...process.env, PATH: dirname(NODE) + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH || '') };
function npm(cwd, args, log) { const r = spawnSync('npm', args, { cwd, encoding: 'utf8', env: childEnv, shell: process.platform === 'win32' }); if (log) writeFileSync(log, (r.stdout || '') + (r.stderr || '')); return r.status === 0; }

// ---------- папки ----------
const home = must(process.cwd(), 'rev-parse', '--show-toplevel');
const stand = process.env.STAND_DIR || join(dirname(home), basename(home) + '-stand');
const reports = process.env.STAND_REPORTS_DIR || join(dirname(home), basename(home) + '-reports');
say(`ваша папка: ${home} (не трогаю)`);
say(`копия для стенда: ${stand} · отчёты: ${reports}`);

function remoteHas(branch) { return git(home, 'ls-remote', '--exit-code', '--heads', 'origin', branch).ok; }
function fetchBranch(branch) { return git(home, 'fetch', '--quiet', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`).ok; }

if (!fetchBranch(BRANCH)) die(`не получилось скачать ветку ${BRANCH} из GitHub (есть ли интернет и доступ к репозиторию?)`);
if (!existsSync(stand)) { say('создаю копию игры для стенда (git worktree)…'); must(home, 'worktree', 'add', '--detach', stand, `origin/${BRANCH}`); }
if (!existsSync(reports)) {
  say('создаю папку отчётов…');
  if (remoteHas(REPORTS)) { fetchBranch(REPORTS); must(home, 'worktree', 'add', '--detach', reports, `origin/${REPORTS}`); }
  else { must(home, 'worktree', 'add', '--detach', reports, `origin/${BRANCH}`); must(reports, 'rm', '-rq', '.'); }
}
const runsDir = join(reports, 'runs'); mkdirSync(runsDir, { recursive: true });
// перезапуск загрузчиком: окно стенда в Chrome уже открыто и само перезагрузится, когда сервер поднимется — второе не открываем
const pageAlive = !!process.env.STAND_RESTART;
// страница стенда сейчас в игре? — по выводу сервера: «[мир] вошёл Стенд» / «[мир] вышел Стенд»
let pageIn = 0, pageOutAt = 0;   // когда окно стенда вышло из игры (перезагрузка страницы — тоже выход на несколько секунд)
const pageOnline = () => pageIn > 0;   // сколько окон стенда в игре (лишнее окно само уходит на пустую страницу — stand.ts)
const REOPEN = 240000;   // столько же страница стенда сама ждёт вход в игру (stand.ts)

// ---------- сервер стенда ----------
let opened = pageAlive, lastBuildOk = true, startedAt = 0, commit = '';
// копия стенда — его собственная: то, что в ней поменял npm (package-lock.json) или что-то ещё, откатываем.
// Чужие правки (если вдруг правили руками) не теряются — сохраняются патчем во временную папку.
function restoreOwn() {
  const files = git(stand, '-c', 'core.quotePath=false', 'diff', '--name-only', 'HEAD').out.split('\n').filter(Boolean);   // изменённые отслеживаемые файлы (и в индексе, и нет), путь целиком
  if (!files.length) return;
  const other = files.filter(f => basename(f) !== 'package-lock.json');
  if (other.length) { const patch = join(tmpdir(), `stand-changes-${Date.now()}.patch`); writeFileSync(patch, git(stand, 'diff', 'HEAD').out + '\n'); say(`в копии стенда были правки (${other.slice(0, 5).join(', ')}${other.length > 5 ? '…' : ''}) — откатываю, копия сохранена: ${patch}`); }
  must(stand, 'checkout', 'HEAD', '--', ...files);
}
const sha = (f) => existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex') : '';
const selfSha = sha(fileURLToPath(import.meta.url)); let selfWarned = false;
function headOf(dir) { return git(dir, 'rev-parse', 'HEAD').out; }
function build() {
  const lock = join(stand, 'package-lock.json'), mark = join(stand, 'node_modules', '.stand-lock');
  const lockNow = sha(lock) + ':node' + nodeVer.split('.')[0];   // по содержимому: npm сам переписывает файл
  if (!existsSync(join(stand, 'node_modules')) || (existsSync(mark) ? readFileSync(mark, 'utf8') : '') !== lockNow) {
    say('npm install (первый раз — несколько минут)…');
    // npm ci ставит ровно по package-lock и не переписывает его; если lock не сходится с package.json — обычный install
    const ok = npm(stand, ['ci', '--no-audit', '--no-fund'], join(reports, 'install.log')) || npm(stand, ['install', '--no-audit', '--no-fund'], join(reports, 'install.log'));
    restoreOwn();
    if (!ok) { say('npm install упал — см. install.log'); return false; }
    writeFileSync(mark, lockNow);
  }
  say('сборка клиента…');
  const ok = npm(stand, ['run', 'build'], join(reports, 'build.log'));
  say(ok ? 'сборка готова' : 'сборка упала — лог уйдёт в отчёт (build.log)');
  return ok;
}
function stopServer() { const s = server; server = null; if (!s || s.exitCode !== null) return Promise.resolve();
  return new Promise(done => { const t = setTimeout(() => { try { s.kill('SIGKILL'); } catch {} done(); }, 6000); s.once('exit', () => { clearTimeout(t); done(); }); try { s.kill('SIGINT'); } catch { done(); } }); }
async function startServer() {
  await stopServer();   // порт освободится только после выхода старого сервера
  serverLog?.end(); writeFileSync(join(reports, 'server.log'), ''); serverLog = createWriteStream(join(reports, 'server.log'), { flags: 'a' });   // дозапись: tail() может укоротить файл
  commit = headOf(stand).slice(0, 8); startedAt = Date.now();
  const me = spawn(NODE, [join(stand, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'src/index.ts'], {
    cwd: join(stand, 'apps', 'server'),
    env: { ...childEnv, PORT: String(PORT), DEBUG_CMDS: '1', GOD_MODE: '1', NO_SAVE: '1', NO_QR: '1', NO_KLOD: '1', START_STAGE, STAND_REPORTS: runsDir, STAND_COMMIT: commit, STAND_SCENARIOS: join(stand, 'stand', 'scenarios.json') },
  });
  pageIn = 0; me.stdout.on('data', (b) => { for (const m of String(b).matchAll(/\[мир\] (вошёл|вышел) Стенд/g)) if (server === me) { pageIn = Math.max(0, pageIn + (m[1] === 'вошёл' ? 1 : -1)); if (!pageIn) pageOutAt = Date.now(); } });
  server = me; me.stdout.pipe(serverLog, { end: false }); me.stderr.pipe(serverLog, { end: false });
  me.on('exit', (code) => { if (server === me) { server = null; say(`сервер стенда упал (код ${code}) — см. server.log; перезапущу на следующем круге`); } });
  say(`сервер стенда: http://localhost:${PORT} (коммит ${commit})`);
}
const url = () => `http://localhost:${PORT}/?debug=1&stand=1&bot=${encodeURIComponent('Стенд')}&view=tp&fresh=1`;
function openChrome() {
  if (!isMac) { say(`откройте в Chrome: ${url()}`); opened = true; return; }
  // новое окно, чтобы вкладка была видимой: в фоновой вкладке Chrome не рисует кадры
  const r = spawnSync('open', ['-na', 'Google Chrome', '--args', '--new-window', url()]);
  if (r.status !== 0) spawnSync('open', [url()]);
  opened = true; say('игра открыта в Chrome — не сворачивайте это окно, пусть будет видно на экране');
}

// ---------- отчёты в GitHub ----------
function prune() {
  const runs = readdirSync(runsDir).filter(d => statSync(join(runsDir, d)).isDirectory()).sort();
  for (const d of runs.slice(0, Math.max(0, runs.length - KEEP))) rmSync(join(runsDir, d), { recursive: true, force: true });
}
function tail(file, n = 400) { if (!existsSync(file)) return; const l = readFileSync(file, 'utf8').split('\n'); if (l.length > n) writeFileSync(file, l.slice(-n).join('\n')); }
// папку compare/ в ветке отчётов кладут сравнения «до/после» из облака; стенд её не трогает, а переносит в свой коммит
function keepCompare() {
  const ref = `refs/remotes/origin/${REPORTS}`;
  if (!git(reports, 'fetch', '--quiet', 'origin', `+refs/heads/${REPORTS}:${ref}`).ok) return;
  if (!git(reports, 'rev-parse', '--verify', '-q', `${ref}:compare`).ok) return;
  git(reports, 'rm', '-r', '-q', '--cached', '--ignore-unmatch', 'compare');
  if (!git(reports, 'read-tree', `--prefix=compare/`, `${ref}:compare`).ok) say('не получилось сохранить compare/ в отчётах');
}
function pushReports() {
  prune();
  writeFileSync(join(reports, 'stand.json'), JSON.stringify({ at: new Date().toISOString(), branch: BRANCH, commit, buildOk: lastBuildOk, serverUp: !!server, port: PORT,
    heartbeat: existsSync(join(runsDir, 'heartbeat.txt')) ? readFileSync(join(runsDir, 'heartbeat.txt'), 'utf8').trim() : null, os: `${process.platform} ${process.arch}`, node: process.version }, null, 1));
  writeFileSync(join(reports, 'README.md'), '# Отчёты испытательного стенда\n\nПишет `npm run stand` (tools/stand.mjs) на ПК хоста. `runs/<прогон>/` — кадры и report.jsonl, `stand.json` — состояние стенда, `server.log`, `build.log`.\nВетка перезаписывается одним коммитом: историю не хранит.\n');
  must(reports, 'add', '-A');
  keepCompare();
  if (!git(reports, 'diff', '--cached', '--quiet').ok || !git(reports, 'rev-parse', '--verify', 'HEAD').ok) {
    const tree = must(reports, 'write-tree');
    // имя автора в git может быть не настроено — тогда подписываемся стендом (только для этого коммита)
    const who = git(reports, 'config', 'user.email').out ? {} : { GIT_AUTHOR_NAME: 'Стенд DUST BUDDIES', GIT_AUTHOR_EMAIL: 'stand@localhost', GIT_COMMITTER_NAME: 'Стенд DUST BUDDIES', GIT_COMMITTER_EMAIL: 'stand@localhost' };
    const c = spawnSync('git', ['commit-tree', tree, '-m', `стенд: отчёты ${new Date().toISOString()} (${BRANCH} ${commit})`], { cwd: reports, encoding: 'utf8', env: { ...process.env, ...who } });
    if (c.status !== 0) { say('не получилось собрать коммит отчётов: ' + c.stderr); return; }
    const id = c.stdout.trim(); must(reports, 'reset', '--soft', id);
    const p = git(reports, 'push', '--quiet', '--force', 'origin', `${id}:refs/heads/${REPORTS}`);
    say(p.ok ? 'отчёты отправлены в GitHub' : `не получилось отправить отчёты: ${p.err.split('\n')[0]} (есть ли у этого Мака право пушить в репозиторий?)`);
  }
}

// ---------- главный круг ----------
let busy = false;
async function cycle(first = false) {
  if (busy) return; busy = true;
  try {
    if (!fetchBranch(BRANCH)) { say('GitHub недоступен — попробую через минуту'); return; }
    const dirty = git(stand, 'status', '--porcelain', '--untracked-files=no').out;
    if (dirty) restoreOwn();
    const want = git(home, 'rev-parse', `origin/${BRANCH}`).out, have = headOf(stand);
    const changed = want && want !== have;
    if (changed) { const ff = git(stand, 'merge-base', '--is-ancestor', have, want).ok; say(`новые изменения в ${BRANCH}: ${have.slice(0, 8)} → ${want.slice(0, 8)}${ff ? '' : ' (ветку переписали — беру новую)'}`); must(stand, 'checkout', '--quiet', '--detach', want); }
    if (changed && !selfWarned && !process.env.STAND_BOOT && sha(join(stand, 'tools', 'stand.mjs')) !== selfSha) { selfWarned = true; say('сам скрипт стенда обновился — когда будет удобно, остановите стенд (Ctrl+C) и запустите заново'); }
    if (first || changed || (lastBuildOk && !server)) { if (first || changed) lastBuildOk = build(); if (lastBuildOk) { await startServer(); if (!opened) setTimeout(openChrome, 4000); } }
    // окна стенда нет в игре дольше четырёх минут после запуска сервера (закрыли окно, Chrome упал) — открыть заново.
    // Раньше было полторы минуты: тяжёлая страница не успевала войти после перезагрузки, и открывалось второе окно — два прохода шли разом
    if (server && Date.now() - startedAt > REOPEN && !pageOnline() && Date.now() - pageOutAt > REOPEN) { say(opened ? 'окна стенда нет в игре — открываю заново' : 'открываю игру в Chrome'); openChrome(); startedAt = Date.now(); }
    tail(join(reports, 'server.log')); pushReports();
  } finally { busy = false; }
}

if (isMac) awake = spawn('caffeinate', ['-dimsu', '-w', String(process.pid)], { stdio: 'ignore' });   // Мак не засыпает, пока стенд работает
function cleanup() { if (server) try { server.kill('SIGINT'); } catch {} try { awake?.kill(); } catch {} }
process.on('SIGINT', () => { say('выключаюсь'); cleanup(); process.exit(0); });
process.on('SIGTERM', () => { cleanup(); process.exit(0); });

say(`ветка ${BRANCH}, проверка раз в ${EVERY / 1000} с, отчёты → ${REPORTS}`);
await cycle(true);
setInterval(() => void cycle(), EVERY);
