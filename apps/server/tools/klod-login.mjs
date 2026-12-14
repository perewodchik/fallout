// Вход в Claude Code своей подпиской — один раз. Откроется браузер, вход идёт на сайте Anthropic; игра ключей и паролей не видит.
import { spawnSync } from 'node:child_process';
const { findClaude, cleanEnv } = await import('../src/KlodMind.ts');
const bin = findClaude();
if (!bin) { console.log('Claude Code не найден. Установите приложение Claude для ПК или Claude Code: https://code.claude.com/docs'); process.exit(1); }
const run = (...a) => spawnSync(bin, ['auth', ...a], { stdio: a[0] === 'status' ? 'pipe' : 'inherit', env: cleanEnv(), encoding: 'utf8' });
const ok = () => { try { return JSON.parse(run('status').stdout).loggedIn; } catch { return false; } };
if (!ok()) run('login', '--claudeai');
console.log(ok() ? '\nГотово: Клод думает по вашей подписке. Игру перезапускать не нужно.' : '\nВход не выполнен — Клод остаётся на правилах.');
