// Убежище 163 «Сладкий Сон» в мире (В3): зал капсул и лагерь во сне. Везде можно дойти, вещи во сне не теряются,
// беды отдыхающих решаются делом, сбой чинят наяву, поручения Кречета и пять концовок.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import {
  DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, DIALOGS, DREAM, HOUSES163, PODS163, V163, V163_BOXES, V163_DWELLERS, V163_INTERACT, V163_REGIONS, V163_SCHEDULES,
  dwellerPosAt, levelAt, regionAt, setV163, type Profile,
} from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  r.vaults.dream.dutyT = Infinity;   // повязка «Дежурного» сама не переходит: тесты ставят D.duty руками (переход по времени — отдельный тест)
  const join = (id: string, prof: Partial<Profile> = {}) => {
    const profile: Profile = { ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats }, tags: [...DEFAULT_PROFILE.tags], ...prof };
    r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' });
    const p = r.players.get(id); p.profile = profile; return p;
  };
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === `vault_163_${id}`)!; assert.ok(it, `точка ${id}`); put(p, it.x, it.z); r.mission.startUse(p, it.id); run(r, it.hold + 0.2); };
const flags = (r: any) => r.vaults.flags;
/** Поговорить: реплики по порядку; проверяем, что узел начала — ожидаемый */
function talk(r: any, p: any, npc: string, start: string, ...picks: string[]) {
  const d = V163_DWELLERS.find(d => d.id === npc), at = d ? dwellerPosAt(d, r.worldTime) : INTERACT.find(i => i.id === 'vault_163_nanny')!;
  put(p, at.x, at.z + 1); r.vaults.dream.mirror(); r.mission.openDialog(p, npc);
  assert.equal(r.mission.dlg.node, start, `${npc} начинает с ${start}`);
  for (const t of picks) { const o = DIALOGS[npc][r.mission.dlg.node].options!; const i = o.findIndex(o => o.text.includes(t)); assert.ok(i >= 0, `${npc}: «${t}»`); r.mission.choose(p, i); }
  run(r, 5.2); r.mission.dlg = null;
}
/** Куда можно дойти от точки: сетка 0.25 м, человек радиусом 0.3 */
function reach(from: [number, number], x0: number, x1: number, z0: number, z1: number) {
  const st = 0.25, W = Math.round((x1 - x0) / st), D = Math.round((z1 - z0) / st), free = new Uint8Array(W * D).fill(1);
  for (const b of WORLD.boxes) if (b.x + b.w / 2 > x0 && b.x - b.w / 2 < x1) for (let i = Math.max(0, Math.ceil((b.x - b.w / 2 - 0.3 - x0) / st)); i <= Math.min(W - 1, (b.x + b.w / 2 + 0.3 - x0) / st); i++) for (let k = Math.max(0, Math.ceil((b.z - b.d / 2 - 0.3 - z0) / st)); k <= Math.min(D - 1, (b.z + b.d / 2 + 0.3 - z0) / st); k++) free[i * D + k] = 0;
  const seen = new Uint8Array(W * D), q = [[Math.round((from[0] - x0) / st), Math.round((from[1] - z0) / st)]]; seen[q[0][0] * D + q[0][1]] = free[q[0][0] * D + q[0][1]];
  while (q.length) { const [i, k] = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + a, m = k + b; if (n < 0 || m < 0 || n >= W || m >= D || seen[n * D + m] || !free[n * D + m]) continue; seen[n * D + m] = 1; q.push([n, m]); } }
  return (x: number, z: number, r: number) => { for (let i = 0; i < W; i++) for (let k = 0; k < D; k++) if (seen[i * D + k] && Math.hypot(x0 + i * st - x, z0 + k * st - z) <= r) return true; return false; };
}

test('163: два уровня, всё в своих полосах, помещения, до каждой точки и человека можно дойти', () => {
  setV163({});
  assert.equal(levelAt(2800), 8); assert.equal(levelAt(2899), 8); assert.equal(levelAt(3050), 9); assert.equal(levelAt(2400), 4);
  assert.ok(V163_BOXES.every(b => levelAt(b.x) === 8 || levelAt(b.x) === 9));
  assert.equal(PODS163.length, 64); assert.equal(PODS163.filter(p => p.dark).length, 12);
  for (const g of V163_REGIONS) assert.equal(regionAt((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2)?.id, g.id, `помещение ${g.id}`);
  const real = reach(V163.inside, 2800, 2890, -27, 28), dream = reach(DREAM.wake[0], 3000, 3100, -48, 46);
  const wet = new Set(['vault_163_krechet', 'vault_163_dome']);
  for (const i of V163_INTERACT) if (!wet.has(i.id)) assert.ok((levelAt(i.x) === 8 ? real : dream)(i.x, i.z, Math.max(0.6, i.r - 0.5)), `не дойти: ${i.id}`);
  for (const d of V163_DWELLERS) {
    assert.ok(dream(d.x, d.z, 1.8), `не подойти: ${d.name}`);
    for (const s of V163_SCHEDULES[d.id] ?? []) { assert.ok(dream(s.x, s.z, 1.8), `не подойти: ${d.name} в ${s.from}`); assert.ok(!WORLD.boxes.some(b => Math.abs(s.x - b.x) < b.w / 2 && Math.abs(s.z - b.z) < b.d / 2), `${d.name} в мебели в ${s.from}`); }
  }
  for (const h of HOUSES163) assert.ok(dream(h.x, h.z, 2), `не войти: ${h.name}`);
  setV163({ v163_grate: true }); assert.ok(reach(V163.inside, 2800, 2890, -27, 28)(2882, 0, 1), 'за открытой решёткой — капсула Кречета'); setV163({});
});

test('163: у всех диалогов есть начало, все переходы ведут к репликам', () => {
  for (const id of [...V163_DWELLERS.map(d => d.id), 'v163_nanny']) {
    const t = DIALOGS[id]; assert.ok(t?.start, id);
    for (const [k, n] of Object.entries(t)) { for (const o of n.options ?? []) { assert.ok(t[o.ok], `${id}.${k} → ${o.ok}`); if (o.fail) assert.ok(t[o.fail], `${id}.${k} → ${o.fail}`); } assert.ok(n.end || n.options?.length, `${id}.${k}: тупик`); }
  }
});

test('163: спуск, капсула, сон; вещи остаются; край сна будит; сохранение во сне ничего не теряет', () => {
  const { r, join } = room(); const a = join('A'), b = join('B'); a.inv.caps = 77; a.inv.stim = 3;
  use(r, a, 'dome'); assert.equal(levelAt(a.s.x), 8);
  use(r, a, 'pod61'); assert.equal(levelAt(a.s.x), 9); assert.equal(a.inv.caps, 77); assert.equal(r.vaults.isInDream(a.id), true);
  put(b, 2804, 0); use(r, b, 'pod61'); assert.equal(levelAt(b.s.x), 8, 'капсула занята');
  use(r, b, 'pod62'); assert.equal(levelAt(b.s.x), 9);
  put(a, 3002, 10); run(r, 0.2); assert.equal(levelAt(a.s.x), 8, 'за рябью — проснулся'); assert.equal(a.inv.stim, 3); assert.equal(r.vaults.isInDream(a.id), false);
  use(r, b, 'd_bed'); assert.equal(levelAt(b.s.x), 8);
  put(a, 3050, 0); run(r, 0.2); assert.equal(levelAt(a.s.x), 8, 'загрузились спящим — проснулись у капсулы');
  use(r, a, 'exit'); assert.equal(levelAt(a.s.x), 4);
});

test('163: путёвка, двенадцать бед, сбой, костёр — свобода', () => {
  const { r, join } = room(); const a = join('A', { stats: { ...DEFAULT_PROFILE.stats, ИНТ: 10 } as any }); const f = flags(r), D = r.vaults.dream;
  use(r, a, 'dome'); use(r, a, 'pod61');
  talk(r, a, 'v163_ada', 'start', 'вы давно'); talk(r, a, 'v163_klava', 'start', 'Вкусно');
  D.duty = 'stepan'; talk(r, a, 'v163_dudkin', 'start', 'Что ты помнишь', 'Как это закончить');
  assert.ok(f.v163_closing); assert.equal(r.vaults.quests.q163_arrival.status, 'done');
  // беды во сне
  const ask = (n: number) => talk(r, a, `v163_g${n}`, 'start', 'Что случилось', 'Поможем'), give = (n: number) => { const t = DIALOGS[`v163_g${n}`].ready.options![0].text; talk(r, a, `v163_g${n}`, 'ready', t); assert.ok(D.helped.has(n), `помогли ${n}`); };
  ask(2); use(r, a, 'd_swim'); assert.ok(D.helped.has(2));
  ask(3); use(r, a, 'd_tower'); give(3);
  ask(5); talk(r, a, 'v163_dudkin', 'hub', 'Записка от Тоси'); give(5);
  ask(6); use(r, a, 'd_mug'); give(6);
  ask(9); for (let i = 0; i < 4; i++) use(r, a, 'd_dog'); give(9);
  ask(10); for (const i of [0, 1, 2]) use(r, a, `d_berry${i}`); give(10);
  ask(11); use(r, a, 'd_leaf0'); give(11);
  talk(r, a, 'v163_g1', 'start', 'Что случилось', 'Поможем'); ask(4);
  // костёр: дрова только из настоящих деревьев
  use(r, a, 'd_fake0'); for (let i = 0; i < 5; i++) use(r, a, `d_tree${i}`); assert.ok(D.fire.has('wood'));
  for (let i = 1; i < 5; i++) use(r, a, `d_leaf${i}`); assert.ok(D.fire.has('song'));
  D.duty = 'stepan'; talk(r, a, 'v163_palych', 'start', 'Уже идём'); talk(r, a, 'v163_palych', 'hub', 'Сыграем', 'Архангельск', 'Астрахань', 'Кострома'); assert.ok(D.fire.has('bugle'));
  // три вещи — сбой: выбросило наяву, узлы чинят там
  assert.ok(f.v163_glitch); assert.equal(levelAt(a.s.x), 8); assert.ok(D.ghouls() > 0); r.enemies = [];
  use(r, a, 'pod61'); assert.equal(levelAt(a.s.x), 8, 'без питания не лечь');
  for (const i of [0, 1, 2]) use(r, a, `node${i}`); assert.ok(!f.v163_glitch);
  use(r, a, 'cap27'); use(r, a, 'cap41');
  use(r, a, 'pod61'); D.duty = 'stepan';
  use(r, a, 'd_fire'); assert.notEqual(f.v163_outcome, 'freed');
  give(4); give(1); D.duty = 'stepan'; talk(r, a, 'v163_klava', 'hub', 'спички');
  const it = INTERACT.find(i => i.id === 'vault_163_d_chest')!; put(a, it.x, it.z); r.vaults.on(a, { do: 'safe_code', id: 'safe_163_banner', code: '31417' });
  assert.equal(D.fire.size, 5); assert.ok(D.helped.size >= 8);
  use(r, a, 'd_fire'); assert.equal(f.v163_outcome, 'freed'); assert.equal(levelAt(a.s.x), 8); assert.ok(a.inv.v163_shift_badge >= 8);
  assert.ok(r.mission.flags.v163_empty, 'лагерь опустел');
});

test('163: поручения Кречета до конца; Лидию и Аду можно спасти; пятое — только всем отрядом', () => {
  const { r, join } = room(); const a = join('A'), b = join('B'); const f = flags(r), D = r.vaults.dream;
  use(r, a, 'dome'); use(r, b, 'dome'); use(r, a, 'pod61'); use(r, b, 'pod62'); f.v163_pass = f.v163_compot = true;
  const order = (n: number, who = 'stepan') => { D.duty = who; D.sulk = false; talk(r, a, `v163_${who}`, `duty${n}`, DIALOGS.v163_stepan[`duty${n}`].options![0].text); };
  order(1); use(r, a, 'd_hook'); assert.equal(f.v163_p1, 'done');
  D.duty = 'stepan'; talk(r, a, 'v163_stepan', 'duty2', 'Не будем'); talk(r, a, 'v163_stepan', 'dend', 'Уйти');
  order(2); use(r, a, 'd_pot'); D.duty = 'stepan'; talk(r, a, 'v163_klava', 'sad', 'Уйти');
  use(r, a, 'd_flowers'); D.duty = 'stepan'; talk(r, a, 'v163_klava', 'sad', 'Это мы'); assert.equal(f.v163_p2, 'forgiven');
  order(3); talk(r, a, 'v163_g1', 'bad', 'утонул'); assert.ok(f.v163_lida_water); use(r, a, 'd_boat'); assert.equal(f.v163_p3, 'saved'); assert.ok(D.helped.has(1));
  r.enemies = []; for (const i of [0, 1, 2]) use(r, f.v163_glitch && levelAt(a.s.x) === 8 ? a : b, `node${i}`); assert.ok(!f.v163_glitch);
  for (const [p, n] of [[a, 61], [b, 62]] as const) if (levelAt(p.s.x) === 8) use(r, p, `pod${n}`);
  order(4); use(r, a, 'd_bolt'); assert.ok(f.v163_iso_fire); for (let i = 0; i < 8; i++) use(r, i % 2 ? a : b, 'd_bucket'); assert.equal(f.v163_p4, 'saved');
  D.duty = 'stepan'; talk(r, a, 'v163_ada', 'saved');
  order(5); use(r, a, 'd_bed'); use(r, b, 'd_bed');
  use(r, a, 'cap12_off'); assert.notEqual(f.v163_outcome, 'tortured'); use(r, b, 'cap12_off'); assert.equal(f.v163_outcome, 'tortured'); assert.ok(a.inv.v163_bugle_wakeup && b.inv.v163_bugle_wakeup);
});

test('163: изолятор — увели троих, последнего заперли; пожар без вёдер кончается сам', () => {
  const { r, join } = room(); const a = join('A'); const f = flags(r), D = r.vaults.dream;
  use(r, a, 'dome'); use(r, a, 'pod61'); for (const k of ['v163_pass', 'v163_compot', 'v163_met_palych', 'v163_met_stepan', 'v163_met_dudkin']) f[k] = true;
  talk(r, a, 'v163_dudkin', 'hub', 'повязку');
  D.duty = 'palych'; talk(r, a, 'v163_ada', 'hub', 'тонет'); D.duty = 'palych'; talk(r, a, 'v163_klava', 'hub', 'малины'); D.duty = 'palych'; talk(r, a, 'v163_stepan', 'hub', 'флагшток');
  assert.equal(D.duty, 'palych'); D.away.add('ada'); talk(r, a, 'v163_palych', 'dend', 'В изоляторе'); assert.ok(f.v163_in_iso);
  use(r, a, 'd_bolt'); assert.equal(f.v163_outcome, 'jailed'); assert.ok(WORLD.v163.iso); setV163({});
});

test('163: решётка Кречета — ключ или Взлом 80; сердце сна бьют с подтверждением; потом не лечь', () => {
  const { r, join } = room(); const a = join('A'); const f = flags(r);
  use(r, a, 'dome'); use(r, a, 'grate'); assert.ok(!f.v163_grate); a.inv.key_163_grate = 1; use(r, a, 'grate'); assert.ok(f.v163_grate);
  use(r, a, 'krechet'); assert.equal(f.v163_outcome, 'executed');
  use(r, a, 'heart'); assert.equal(f.v163_outcome, 'executed', 'первый раз — предупреждение'); use(r, a, 'heart'); assert.equal(f.v163_outcome, 'collapsed');
  use(r, a, 'pod61'); assert.equal(levelAt(a.s.x), 8);
  const save = r.vaults.save(); const q = room(); q.r.vaults.restore(save); assert.ok(q.r.mission.flags.v163_empty); setV163({});
});

test('163: повязка «Дежурного» переходит по времени, но не посреди разговора с тем, на ком она', () => {
  const { r, join } = room(); const a = join('A'); const f = flags(r), D = r.vaults.dream;
  use(r, a, 'dome'); use(r, a, 'pod61'); f.v163_pass = true;
  D.duty = 'stepan'; D.dutyT = 0.5;
  const st = V163_DWELLERS.find(d => d.id === 'v163_stepan')!, at = dwellerPosAt(st, r.worldTime); put(a, at.x, at.z + 1);
  r.mission.openDialog(a, 'v163_stepan'); assert.equal(r.mission.dlg?.npc, 'v163_stepan');
  run(r, 3); assert.equal(D.duty, 'stepan', 'пока говорим — повязка на Степане');
  r.mission.dropDialog(); run(r, 0.3); assert.notEqual(D.duty, 'stepan', 'разговор кончился — повязка перешла');
});

test('163: до первого сна «Путёвка» не выдаёт дел лагеря', () => {
  const { r, join } = room(), a = join('A'); run(r, 0.2);
  assert.deepEqual(r.vaults.dream.todo(false), []);
  r.vaults.dream.sleep(a); assert.ok(r.vaults.dream.todo(true).length > 0); assert.ok(r.vaults.dream.todo(false).length > 0, 'после сна дела видны и наяву');
});
