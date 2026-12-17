// Устойчивость M6.5: каждую команду заданий, шоу, Союза, «Прогресс» и убежищ шлём с обычными и мусорными данными.
// Сервер не должен падать, портить числа (NaN, минус крышек) и обязан сохраняться и восстанавливаться без потерь.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, INTERACT, S } from '@db/shared';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const uniq = (a: string[]) => [...new Set(a)];
const cases = (f: string) => uniq([...src(f).matchAll(/case '([a-z0-9_]+)'/g)].map(m => m[1]));
/** Все строковые константы файла: среди них id вариантов, дверей, улик — ими и заполняем поля */
const words = (f: string) => uniq([...src(f).matchAll(/'([a-z][a-z0-9_]{1,30})'/g)].map(m => m[1]));
/** Имена полей, которые читает контроллер */
const fields = (f: string) => uniq([...src(f).matchAll(/msg\??\.([a-zA-Z0-9]+)/g)].map(m => m[1])).filter(k => k !== 'do' && k !== 'act');

const GROUPS: { name: string; file: string; cmds: string[]; send: (r: any, p: any, m: any) => void; state: (r: any) => any }[] = [
  { name: 'Суд, почта, «Ковчег»', file: './legends/CourtMailArk.ts', cmds: cases('./legends/CourtMailArk.ts'), send: (r, p, m) => r.legends.on(p, m), state: r => r.legends.p46 },
  { name: 'Медногорск', file: './legends/MednogorskQuests.ts', cmds: words('./legends/MednogorskQuests.ts').filter(w => /^l\d\d_/.test(w)), send: (r, p, m) => r.legends.on(p, m), state: r => r.legends.mednogorsk },
  { name: 'Дома', file: './legends/Homes.ts', cmds: cases('./legends/Homes.ts'), send: (r, p, m) => r.legends.on(p, m), state: r => r.legends.homes },
  { name: 'Союз', file: './legends/Union.ts', cmds: words('./legends/Union.ts').filter(w => /^(union_|r0\d_)/.test(w)), send: (r, p, m) => r.legends.on(p, m), state: r => r.legends.union },
  { name: '«Прогресс»', file: './legends/Zavtra.ts', cmds: cases('./legends/Zavtra.ts'), send: (r, p, m) => r.legends.zavtra.on(p, m), state: r => r.legends.zavtra },
  { name: 'Шоу', file: './legends/Show.ts', cmds: cases('./legends/Show.ts'), send: (r, p, m) => r.legends.show.on(p, m), state: r => r.legends.show },
  { name: 'Убежища', file: './vaults/VaultsController.ts', cmds: cases('./vaults/VaultsController.ts'), send: (r, p, m) => r.vaults.on(p, m), state: r => r.vaults },
];

function mk() {
  process.env.DEBUG_CMDS = '1';
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; const on = new Map<string, (c: any, m: any) => void>();
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = (t: string, fn: any) => { on.set(t, fn); };
  r.onCreate();
  const add = (sid: string) => { const c = { sessionId: sid, send: () => {} }; r.onJoin(c, { name: sid, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(sid); };
  return { r, on, a: add('a'), b: add('b') };
}
/** Предсказуемый «случай», чтобы упавший тест повторялся */
function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
const JUNK: unknown[] = [undefined, null, NaN, Infinity, -1, 0, 1e12, -1e12, 0.5, '', '__proto__', 'constructor', {}, [], true, 'нет такого'];
/** Числа в сохранении — настоящие: NaN и бесконечность в JSON превращаются в null */
function badNumber(v: unknown, at = ''): string | null {
  if (typeof v === 'number') return Number.isFinite(v) ? null : at;
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { const b = badNumber(x, `${at}.${k}`); if (b) return b; }
  return null;
}
const checkBag = (p: any, what: string) => { for (const [id, n] of Object.entries(p.inv)) assert.ok(Number.isFinite(n) && (n as number) >= 0, `${what}: в сумке ${id} = ${n}`); assert.ok(Number.isFinite(p.hp), `${what}: здоровье ${p.hp}`); };

for (const g of GROUPS) test(`Устойчивость: ${g.name} — ${g.cmds.length} команд с обычными и мусорными данными`, () => {
  assert.ok(g.cmds.length > 5 && g.cmds.every(Boolean), 'команды нашлись');
  const W = words(g.file), F = fields(g.file);
  for (let seed = 1; seed <= 6; seed++) {
    const { r, a, b } = mk(), rnd = rng(seed), pick = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
    for (const p of [a, b]) Object.assign(p.inv, { caps: 5000, union_bond: 300, steel: 50, stim: 5 });
    const xp = new Map<string, number>(), give = r.giveXp.bind(r); r.giveXp = (n: number, why: string, ...a: unknown[]) => { if (!/ринг/.test(why)) xp.set(why, (xp.get(why) ?? 0) + 1); give(n, why, ...a); };
    for (let i = 0; i < 900; i++) {
      const cmd = pick(g.cmds), m: any = { do: cmd }; if (g.name === '«Прогресс»' && rnd() < 0.5) { delete m.do; m.act = cmd; }
      for (const f of F) if (rnd() < 0.8) m[f] = rnd() < 0.3 ? pick(JUNK) : rnd() < 0.45 ? Math.floor(rnd() * 12) : pick(W);
      const p = rnd() < 0.7 ? a : b, what = `${g.name}, зерно ${seed}, шаг ${i}, ${JSON.stringify(m)}`;
      try { g.send(r, p, m); if (i % 5 === 0) r.legends.update?.(1 / 30); } catch (e) { assert.fail(`${what}: ${(e as Error).stack?.split('\n').slice(0, 4).join(' | ')}`); }
      checkBag(p, what);
    }
    assert.deepEqual([...xp].filter(([, n]) => n > 1), [], `${g.name}: опыт за одно и то же дан повторно`);
    const c = g.state(r), save = c.save(), bad = badNumber(save); assert.equal(bad, null, `${g.name}: в сохранении не число: ${bad}`);
    const json = JSON.parse(JSON.stringify(save)), next = g.state(mk().r); next.restore(json);
    assert.deepEqual(JSON.parse(JSON.stringify(next.save())), json, `${g.name}: сохранение пережило перезапуск`);
    JSON.stringify(c.view?.(a.id) ?? null);
  }
});

test('Устойчивость: битые сохранения не роняют контроллеры', () => {
  for (const g of GROUPS) for (const raw of [undefined, null, {}, [], 'x', 5, { day: 'a', flags: 3, list: null }]) {
    const c = g.state(mk().r); try { c.restore(raw); JSON.stringify(c.save()); } catch (e) { assert.fail(`${g.name}, ${JSON.stringify(raw)}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); }
  }
});

test('Устойчивость: каждая точка E на поверхности доводится до конца без ошибок', () => {
  const { r, a } = mk(); r.mission.ch2.start();
  let done = 0;
  for (const i of INTERACT.filter(i => i.x > 250)) {
    a.s = { ...a.s, x: i.x, z: i.z, y: 0 }; a.state = 0; a.hp = a.maxHp;
    try { if (r.mission.towns.use(a, i) || r.mission.towns.complete(a, i, 'тест')) done++; } catch (e) { assert.fail(`${i.id}: ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); }
    checkBag(a, i.id);
  }
  assert.ok(done > 40, `сработало точек: ${done}`);
});

test('Союз: каждая точка и каждая реплика открывает свой раздел терминала', () => {
  const { r, a } = mk(), u = r.legends.union, open = () => u.view(a.id).openTab;
  for (const [id, tab] of Object.entries({ union_kpp: 'kpp', union_exchange: 'exchange', union_elections: 'elections', union_archive: 'diary', union_treaty_table: 'treaty', union_boundary_post: 'boundary', union_surrender_post: 'laws' })) {
    const it = INTERACT.find(i => i.id === id); assert.ok(it, `точка ${id} есть`); r.mission.towns.complete(a, it, ''); assert.equal(open(), tab, id);
  }
  for (const [n, tab] of Object.entries({ r01: 'elections', r03: 'walker', r07: 'treaty', 'мусор': 'exchange' })) { u.on(a, { do: 'union_open', tab: n }); assert.equal(open(), tab); }
});
