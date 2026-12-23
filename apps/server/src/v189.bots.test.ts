// Убежище 189: боты-обходчики. Ходят по трём ярусам настоящими вводами игрока (взгляд + «вперёд»),
// путь — по сетке проходимости в обход мебели, между ярусами — по лестнице и трещине. Ищут: где застревают,
// куда проваливаются, до каких точек E не дотянуться, где жители стоят в мебели, и что ломается от всех кнопок подряд.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, DWELLERS, V189, V189_REGIONS, levelAt, in189, dwellerPosAt, type Box } from '@db/shared';

const STAIRS: Record<number, Record<number, string>> = { 1: { 2: 'vault_189_down1' }, 2: { 1: 'vault_189_up2', 3: 'vault_189_crack' }, 3: { 2: 'vault_189_crack_up' } };
const inside = (x: number, z: number, b: Box, pad = 0) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;
const T = (z: number) => V189.tier(z);

function room(enemies = false) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = !enemies; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join };
}
/** Пробка в кабинет куратора уже взорвана, «Техник» уже убит (иначе в бетоне бой, а боты ходят) */
function opened(r: any) { r.vaults.flags.v189_plug = true; r.vaults.flags.v189_technik_dead = true; r.vaults.mirror189(); }
const inn = (p: any) => { p.s = { ...p.s, x: V189.hotelIn[0], z: V189.hotelIn[1], y: 0, vx: 0, vz: 0 }; };

interface Bot { p: any; seq: number; stuck: [number, number][]; log: string[] }
const bot = (p: any): Bot => { inn(p); return { p, seq: 0, stuck: [], log: [] }; };
const tick = (r: any) => r.update();
const use = (r: any, b: Bot, id: string) => { const it = INTERACT.find(i => i.id === id)!; r.mission.startUse(b.p, id); for (let i = 0; i < (it.hold + 0.3) * SERVER_HZ; i++) tick(r); };

/** Сетка проходимости яруса 0,5 м (радиус игрока + запас) */
const CELL = 0.5;
const BOUNDS: Record<number, { x0: number; x1: number; z0: number; z1: number }> = {
  1: { x0: 1760, x1: 1856, z0: -64, z1: -32 }, 2: { x0: 1760, x1: 1890, z0: -20, z1: 26 }, 3: { x0: 1808, x1: 1892, z0: 31, z1: 62 },
};
const free = (x: number, z: number) => !WORLD.boxes.some(w => w.kind !== 'water' && !(w.y && w.y >= 1.7) && inside(x, z, w, 0.42));
const grids = new Map<number, { x0: number; z0: number; nx: number; nz: number; ok: Uint8Array }>();
function grid(tier: number) {
  let g = grids.get(tier); if (g) return g;
  const B = BOUNDS[tier], nx = Math.ceil((B.x1 - B.x0) / CELL), nz = Math.ceil((B.z1 - B.z0) / CELL), ok = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) ok[j * nx + i] = free(B.x0 + (i + 0.5) * CELL, B.z0 + (j + 0.5) * CELL) ? 1 : 0;
  g = { x0: B.x0, z0: B.z0, nx, nz, ok }; grids.set(tier, g); return g;
}
function route(x: number, z: number, tx: number, tz: number): [number, number][] | null {
  const g = grid(T(z)), ci = (v: number) => Math.floor((v - g.x0) / CELL), cj = (v: number) => Math.floor((v - g.z0) / CELL);
  const near = (i: number, j: number) => {
    for (let r = 0; r < 6; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.nx && b < g.nz && g.ok[b * g.nx + a]) return b * g.nx + a; }
    return -1;
  };
  const s0 = near(ci(x), cj(z)), t0 = near(ci(tx), cj(tz)); if (s0 < 0 || t0 < 0) return null;
  const prev = new Int32Array(g.nx * g.nz).fill(-1); prev[s0] = s0; const q = [s0];
  for (let h = 0; h < q.length && prev[t0] < 0; h++) {
    const c = q[h], i = c % g.nx, j = (c - i) / g.nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue;
      const n = b * g.nx + a; if (!g.ok[n] || prev[n] >= 0) continue;
      if (di && dj && (!g.ok[j * g.nx + a] || !g.ok[b * g.nx + i])) continue;
      prev[n] = c; q.push(n);
    }
  }
  if (prev[t0] < 0) return null;
  const out: [number, number][] = []; for (let c = t0; c !== s0; c = prev[c]) { const i = c % g.nx; out.push([g.x0 + (i + 0.5) * CELL, g.z0 + ((c - i) / g.nx + 0.5) * CELL]); }
  return out.reverse().concat([[tx, tz]]);
}

function go(r: any, b: Bot, tx: number, tz: number, near = 0.6, limit = 90): boolean {
  let lx = b.p.s.x, lz = b.p.s.z, still = 0, path: [number, number][] | null = null, goal = '';
  for (let t = 0; t < limit * SERVER_HZ; t++) {
    const s = b.p.s;
    if (!in189(s.x) || levelAt(s.x) !== 7) { b.log.push(`вылетел из убежища в (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`); return false; }
    if (s.y < -1) { b.log.push(`провалился под пол в (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) y=${s.y.toFixed(1)}`); return false; }
    const want = T(tz), at = T(s.z);
    let gx = tx, gz = tz;
    if (want !== at) {
      const sid = STAIRS[at][want > at ? at + 1 : at - 1], it = INTERACT.find(i => i.id === sid)!;
      if (Math.hypot(s.x - it.x, s.z - it.z) < it.r - 0.2) { use(r, b, sid); path = null; if (T(b.p.s.z) === at) { b.log.push(`лестница ${sid} не сработала`); return false; } continue; }
      gx = it.x; gz = it.z;
    } else if (Math.hypot(s.x - tx, s.z - tz) < near) return true;
    if (!path || goal !== `${gx},${gz}`) { path = route(s.x, s.z, gx, gz); goal = `${gx},${gz}`; if (!path) { b.log.push(`нет пути из (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) в (${gx}, ${gz})`); return false; } }
    while (path.length > 1 && Math.hypot(path[0][0] - s.x, path[0][1] - s.z) < 0.45) path.shift();
    const [wx, wz] = path[0], dx = wx - s.x, dz = wz - s.z;
    const yaw = Math.atan2(-dx, -dz), sprint = Math.hypot(dx, dz) > 1.5;
    b.p.queue.push({ seq: ++b.seq, mx: 0, mz: -1, yaw, jump: false, sprint, crouch: false }, { seq: ++b.seq, mx: 0, mz: -1, yaw, jump: false, sprint, crouch: false });
    tick(r);
    still = Math.hypot(b.p.s.x - lx, b.p.s.z - lz) < 0.02 ? still + 1 : 0; lx = b.p.s.x; lz = b.p.s.z;
    if (still > 15) { b.stuck.push([+lx.toFixed(1), +lz.toFixed(1)]); still = 0; path = null; }
  }
  b.log.push(`не дошёл до (${tx.toFixed(1)}, ${tz.toFixed(1)}): стоит в (${b.p.s.x.toFixed(1)}, ${b.p.s.z.toFixed(1)})`);
  return false;
}

test('боты 189: мебель не отрезает углов — в каждой комнате всё свободное место связано с дверью', () => {
  const { r } = room(); opened(r); grids.clear();
  const dead: string[] = [];
  for (const reg of V189_REGIONS) {
    if (!reg.door) continue;
    const [dx, dz] = reg.door, g = grid(T((reg.z0 + reg.z1) / 2));
    const seen = new Uint8Array(g.nx * g.nz), ci = (v: number) => Math.floor((v - g.x0) / CELL), cj = (v: number) => Math.floor((v - g.z0) / CELL);
    const s0 = cj(dz - reg.out![1] * 0.6) * g.nx + ci(dx - reg.out![0] * 0.6); if (!g.ok[s0]) { dead.push(`${reg.id}: проём закрыт`); continue; }
    const q = [s0]; seen[s0] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], i = c % g.nx, j = (c - i) / g.nx; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue; const n = b * g.nx + a; if (g.ok[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
    let n = 0; for (let i = ci(reg.x0) + 1; i < ci(reg.x1); i++) for (let j = cj(reg.z0) + 1; j < cj(reg.z1); j++) if (g.ok[j * g.nx + i] && !seen[j * g.nx + i]) n++;
    if (n > 2) dead.push(`${reg.id}: ${n} клеток не достать`);
  }
  assert.deepEqual(dead, []);
});

const POINTS = INTERACT.filter(i => in189(i.x) && levelAt(i.x) === 7 && !i.id.startsWith('talk_') && !i.id.startsWith('pocket_'));

test('боты 189: каждая точка E достижима вводами игрока, без застреваний и провалов', () => {
  const { r, join } = room(); const a = bot(join('A')); opened(r);
  r.worldTime = 12 * 60;
  const unreachable: string[] = [];
  for (const it of POINTS) {
    if (it.id === 'vault_189_exit' || it.id === 'vault_189_metro_door') continue;   // выводят на поверхность — отдельно
    if (!go(r, a, it.x, it.z, Math.max(0.4, it.r - 0.4))) unreachable.push(`${it.id}: ${a.log.at(-1)}`);
    else if (r.mission.canUse(a.p, it) === 'далеко') unreachable.push(`${it.id}: стоим рядом, а «далеко»`);
  }
  assert.deepEqual(unreachable, [], 'все точки достижимы');
  assert.ok(a.stuck.length < 25, `застреваний многовато: ${JSON.stringify(a.stuck)}`);
});

test('боты 189: обход всех помещений по очереди, с яруса на ярус', () => {
  const { r, join } = room(); const a = bot(join('A')); opened(r);
  const fails: string[] = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const reg of V189_REGIONS) {
    const cx = (reg.x0 + reg.x1) / 2, cz = (reg.z0 + reg.z1) / 2;
    let px = cx, pz = cz;
    for (let k = 0; k < 60 && WORLD.boxes.some(b => inside(px, pz, b, 0.5)); k++) { px = reg.x0 + 0.8 + rnd() * (reg.x1 - reg.x0 - 1.6); pz = reg.z0 + 0.8 + rnd() * (reg.z1 - reg.z0 - 1.6); }
    if (!go(r, a, px, pz, 0.8)) fails.push(`${reg.id}: ${a.log.at(-1)}`);
  }
  assert.deepEqual(fails, [], 'все помещения');
});

test('боты 189: жители в мебели не стоят ни в какое время, к каждому можно подойти поговорить', () => {
  const { r, join } = room(); const a = bot(join('A')); opened(r);
  const ids = DWELLERS.filter(d => d.id.startsWith('v189_'));
  assert.ok(ids.length >= 10, 'жители на месте');
  const bad: string[] = [];
  for (const t of [8 * 60 + 5, 9 * 60, 12 * 60, 15 * 60, 20 * 60 + 15, 23 * 60 + 30, 3 * 60]) {
    for (const d of ids) {
      const at = dwellerPosAt(d, t); if (levelAt(at.x) !== 7 || d.sit) continue;   // сидячие — на лавках и койках, внутри их коробок
      const hit = WORLD.boxes.find(b => b.kind !== 'bound' && inside(at.x, at.z, b, 0.25));
      if (hit) bad.push(`${d.id} в ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} стоит в ${hit.kind} (${hit.x}, ${hit.z})`);
    }
  }
  for (const t of [9 * 60, 20 * 60 + 15]) {
    r.worldTime = t;
    for (const d of ids) {
      const at = dwellerPosAt(d, t); if (levelAt(at.x) !== 7) continue;
      if (!go(r, a, at.x, at.z, 1.6)) bad.push(`к ${d.id} в ${t / 60 | 0}:00: ${a.log.at(-1)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('боты 189: выходы и входы не в стенах; лестница и трещина ведут туда и обратно', () => {
  const pts: [string, number, number][] = [['hotelIn', ...V189.hotelIn], ['metroIn', ...V189.metroIn], ...Object.entries(V189.stairs).map(([k, s]): [string, number, number] => [k, s.to[0], s.to[1]])];
  for (const [k, x, z] of pts) assert.ok(!WORLD.boxes.some(b => b.kind !== 'bound' && inside(x, z, b, 0.35)), `${k} — не в мебели и не в стене`);
  for (const [k, [x, z]] of [['surfaceOut', V189.surfaceOut], ['metroOut', V189.metroOut]] as const) assert.ok(!WORLD.boxes.some(b => b.kind !== 'bound' && b.kind !== 'water' && inside(x, z, b, 0.35)), `${k} на поверхности — свободно`);
  const { r, join } = room(); const a = bot(join('A')); opened(r);
  for (const sid of ['vault_189_down1', 'vault_189_crack', 'vault_189_crack_up', 'vault_189_up2']) {
    const it = INTERACT.find(i => i.id === sid)!;
    assert.ok(go(r, a, it.x, it.z, 0.8), `${sid}: ${a.log.at(-1)}`);
    const before = T(a.p.s.z); use(r, a, sid);
    assert.notEqual(T(a.p.s.z), before, `${sid} сменила ярус`);
  }
  assert.equal(T(a.p.s.z), 1, 'вернулись в гостиницу');
});

test('боты 189: гули и «Техник» в бетоне, все кнопки подряд вдвоём, днём и ночью — без падений сервера', () => {
  const { r, join } = room(true); const a = bot(join('A')), c = bot(join('B'));
  const crack = INTERACT.find(i => i.id === 'vault_189_crack')!;
  a.p.s = { ...a.p.s, x: crack.x, z: crack.z, y: 0 }; use(r, a, 'vault_189_crack');
  assert.equal(T(a.p.s.z), 3);
  assert.equal(r.enemies.filter((e: any) => e.tag === 'v189_t3' && e.state !== 3).length, V189.ghouls.length + 1, 'гули и «Техник» внизу');
  for (let i = 0; i < 6 * SERVER_HZ; i++) tick(r);
  for (const t of [8 * 60 + 1, 12 * 60, 23 * 60 + 30]) {
    r.worldTime = t;
    for (const it of POINTS) {
      if (it.id === 'vault_189_exit' || it.id === 'vault_189_metro_door') continue;
      for (const b of [a, c]) { b.p.state = 0; b.p.hp = b.p.hpMax ?? 100; b.p.s = { ...b.p.s, x: it.x, z: it.z, y: 0, vx: 0, vz: 0 }; r.mission.startUse(b.p, it.id); }
      for (let i = 0; i < (it.hold + 0.5) * SERVER_HZ; i++) tick(r);
      for (const b of [a, c]) { r.mission.cancelUse?.(b.p); b.p.use = null; }
    }
  }
  assert.ok(true);
});

test('боты 189: двое бродят по случайным точкам, прыгают — не проходят сквозь стены и не вылетают', () => {
  const { r, join } = room(); const a = bot(join('A')), c = bot(join('B')); opened(r);
  let seed = 189; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bad: string[] = [];
  for (let n = 0; n < 30; n++) {
    const reg = V189_REGIONS[Math.floor(rnd() * V189_REGIONS.length)];
    let px = 0, pz = 0;
    for (let k = 0; k < 60; k++) { px = reg.x0 + 0.8 + rnd() * (reg.x1 - reg.x0 - 1.6); pz = reg.z0 + 0.8 + rnd() * (reg.z1 - reg.z0 - 1.6); if (!WORLD.boxes.some(b => inside(px, pz, b, 0.5))) break; }
    for (const b of [a, c]) {
      b.p.queue.push({ seq: ++b.seq, mx: 0, mz: -1, yaw: rnd() * 6.28, jump: true, sprint: true, crouch: false });
      if (!go(r, b, px, pz, 0.9, 60)) bad.push(`${b.p.id} → ${reg.id}: ${b.log.at(-1)}`);
      const s = b.p.s, wall = WORLD.boxes.find(w => (w.kind === 'wall' || w.kind === 'door') && inside(s.x, s.z, w, -0.05) && s.y < w.h);
      if (wall) bad.push(`${b.p.id} внутри стены (${wall.x}, ${wall.z}) в (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
    }
  }
  assert.deepEqual(bad, []);
  if (a.stuck.length + c.stuck.length) console.log('упирались (обходили боком):', JSON.stringify([...a.stuck, ...c.stuck]));
});
