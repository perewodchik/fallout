// Убежище 156: боты-обходчики. Ходят по всем ярусам настоящими вводами игрока (как клиент: взгляд + «вперёд»),
// путь — по сетке проходимости в обход мебели, между ярусами — по лестницам. Ищут: где застревают, куда проваливаются,
// до каких точек E не дотянуться, где жители стоят в мебели, и что ломается от боя и всех кнопок подряд.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, DWELLERS, V156, V156_REGIONS, levelAt, in156, dwellerPosAt, type Box } from '@db/shared';

const STAIRS: Record<number, Record<number, string>> = { 1: { 2: 'vault_156_down1' }, 2: { 1: 'vault_156_up2', 3: 'vault_156_down2' }, 3: { 2: 'vault_156_up3' } };
const inside = (x: number, z: number, b: Box, pad = 0) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;

function room(enemies = false) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = !enemies; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); return r.players.get(id); };
  return { r, join };
}

interface Bot { p: any; seq: number; stuck: [number, number][]; log: string[] }
const bot = (p: any): Bot => ({ p, seq: 0, stuck: [], log: [] });
const tick = (r: any) => r.update();
const use = (r: any, b: Bot, id: string) => { const it = INTERACT.find(i => i.id === id)!; r.mission.startUse(b.p, id); for (let i = 0; i < (it.hold + 0.3) * SERVER_HZ; i++) tick(r); };

/** Сетка проходимости яруса 0,5 м (радиус игрока + запас): путь в обход мебели, как ходит живой игрок */
const CELL = 0.5, GZ0 = -17, GZ1 = 17;
const free = (x: number, z: number) => !WORLD.boxes.some(w => w.kind !== 'bound' && !(w.y && w.y >= 1.7) && inside(x, z, w, 0.42));
const grids = new Map<number, { x0: number; nx: number; nz: number; ok: Uint8Array }>();
function grid(tier: number) {
  let g = grids.get(tier); if (g) return g;
  const x0 = tier === 1 ? 1509 : tier === 2 ? 1615 : 1710, x1 = tier === 1 ? 1615 : tier === 2 ? 1710 : 1760;
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((GZ1 - GZ0) / CELL), ok = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) ok[j * nx + i] = free(x0 + (i + 0.5) * CELL, GZ0 + (j + 0.5) * CELL) ? 1 : 0;
  g = { x0, nx, nz, ok }; grids.set(tier, g); return g;
}
/** Путь по сетке (BFS, 8 соседей); null — не добраться */
function route(x: number, z: number, tx: number, tz: number): [number, number][] | null {
  const g = grid(V156.tier(x)), ci = (v: number) => Math.floor((v - g.x0) / CELL), cj = (v: number) => Math.floor((v - GZ0) / CELL);
  const near = (i: number, j: number) => {   // ближайшая свободная клетка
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
      if (di && dj && (!g.ok[j * g.nx + a] || !g.ok[b * g.nx + i])) continue;   // углы не срезать
      prev[n] = c; q.push(n);
    }
  }
  if (prev[t0] < 0) return null;
  const out: [number, number][] = []; for (let c = t0; c !== s0; c = prev[c]) { const i = c % g.nx; out.push([g.x0 + (i + 0.5) * CELL, GZ0 + ((c - i) / g.nx + 0.5) * CELL]); }
  return out.reverse().concat([[tx, tz]]);
}

/** Дойти до (tx, tz) вводами игрока; при смене яруса — по лестнице. Возвращает, дошёл ли за limit секунд */
function go(r: any, b: Bot, tx: number, tz: number, near = 0.6, limit = 90): boolean {
  let lx = b.p.s.x, lz = b.p.s.z, still = 0, path: [number, number][] | null = null, goal = '';
  for (let t = 0; t < limit * SERVER_HZ; t++) {
    const s = b.p.s;
    if (!in156(s.x) || levelAt(s.x) !== 6) { b.log.push(`вылетел из убежища в (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`); return false; }
    if (s.y < -1) { b.log.push(`провалился под пол в (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) y=${s.y.toFixed(1)}`); return false; }
    const want = V156.tier(tx), at = V156.tier(s.x);
    let gx = tx, gz = tz;
    if (want !== at) {
      const sid = STAIRS[at][want > at ? at + 1 : at - 1], it = INTERACT.find(i => i.id === sid)!;
      if (Math.hypot(s.x - it.x, s.z - it.z) < it.r) { use(r, b, sid); path = null; if (V156.tier(b.p.s.x) === at) { b.log.push(`лестница ${sid} не сработала`); return false; } continue; }
      gx = it.x; gz = it.z;
    } else if (Math.hypot(s.x - tx, s.z - tz) < near) return true;
    if (!path || goal !== `${gx},${gz}`) { path = route(s.x, s.z, gx, gz); goal = `${gx},${gz}`; if (!path) { b.log.push(`нет пути из (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) в (${gx}, ${gz})`); return false; } }
    while (path.length > 1 && Math.hypot(path[0][0] - s.x, path[0][1] - s.z) < 0.45) path.shift();
    const [wx, wz] = path[0], dx = wx - s.x, dz = wz - s.z;
    const yaw = Math.atan2(-dx, -dz), sprint = Math.hypot(dx, dz) > 1.5;
    b.p.queue.push({ seq: ++b.seq, mx: 0, mz: -1, yaw, jump: false, sprint, crouch: false }, { seq: ++b.seq, mx: 0, mz: -1, yaw, jump: false, sprint, crouch: false });
    tick(r);
    still = Math.hypot(b.p.s.x - lx, b.p.s.z - lz) < 0.02 ? still + 1 : 0; lx = b.p.s.x; lz = b.p.s.z;
    if (still > 15) { b.stuck.push([+lx.toFixed(1), +lz.toFixed(1)]); still = 0; path = null; }   // упёрся в то, чего нет на сетке, — заново
  }
  b.log.push(`не дошёл до (${tx.toFixed(1)}, ${tz.toFixed(1)}): стоит в (${b.p.s.x.toFixed(1)}, ${b.p.s.z.toFixed(1)})`);
  return false;
}

/** Открыть портрет и ворота, как игроки: кнопка + лампа разом */
function openUp(r: any, a: Bot, c: Bot) {
  const put = (b: Bot, id: string) => { const it = INTERACT.find(i => i.id === id)!; b.p.s = { ...b.p.s, x: it.x, z: it.z, y: 0, vx: 0, vz: 0 }; };
  put(a, 'vault_156_archive_button'); put(c, 'vault_156_archive_lamp');
  use(r, a, 'vault_156_archive_button'); use(r, c, 'vault_156_archive_lamp');
  for (let i = 0; i < 20; i++) tick(r);
  assert.ok(r.vaults.flags.v156_archive_unlocked, 'портрет открыт');
}

test('боты 156: мебель не отрезает углов — в каждой комнате всё свободное место связано с дверью', () => {
  const { r, join } = room(); openUp(r, bot(join('A')), bot(join('B'))); grids.clear();
  const dead: string[] = [];
  for (const reg of V156_REGIONS) {
    const [dx, dz] = reg.door!, g = grid(V156.tier(reg.x0 + 0.1));
    const seen = new Uint8Array(g.nx * g.nz), ci = (v: number) => Math.floor((v - g.x0) / CELL), cj = (v: number) => Math.floor((v - GZ0) / CELL);
    const s0 = cj(dz - reg.out![1] * 0.6) * g.nx + ci(dx - reg.out![0] * 0.6); if (!g.ok[s0]) { dead.push(`${reg.id}: проём закрыт`); continue; }
    const q = [s0]; seen[s0] = 1;
    for (let h = 0; h < q.length; h++) { const c = q[h], i = c % g.nx, j = (c - i) / g.nx; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (a < 0 || b < 0 || a >= g.nx || b >= g.nz) continue; const n = b * g.nx + a; if (g.ok[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
    let n = 0; for (let i = ci(reg.x0) + 1; i < ci(reg.x1); i++) for (let j = cj(reg.z0) + 1; j < cj(reg.z1); j++) if (g.ok[j * g.nx + i] && !seen[j * g.nx + i]) n++;
    if (n > 2) dead.push(`${reg.id}: ${n} клеток не достать`);
  }
  assert.deepEqual(dead, []);
});

const POINTS = INTERACT.filter(i => in156(i.x) && levelAt(i.x) === 6 && !i.id.startsWith('talk_') && !i.id.startsWith('pocket_'));

test('боты 156: каждая точка E достижима вводами игрока, без застреваний и провалов', () => {
  const { r, join } = room(); const a = bot(join('A')), c = bot(join('B'));
  openUp(r, a, c);
  r.worldTime = 12 * 60;
  const unreachable: string[] = [];
  for (const it of POINTS) {
    if (it.id === 'vault_156_gate' || it.id === 'vault_156_exit') continue;   // за воротами — отдельно
    if (!go(r, a, it.x, it.z, Math.max(0.4, it.r - 0.4))) unreachable.push(`${it.id}: ${a.log.at(-1)}`);
    else if (r.mission.canUse(a.p, it) === 'далеко') unreachable.push(`${it.id}: стоим рядом, а «далеко»`);
  }
  assert.deepEqual(unreachable, [], 'все точки достижимы');
  assert.ok(a.stuck.length < 25, `застреваний многовато: ${JSON.stringify(a.stuck)}`);
});

test('боты 156: обход всех комнат туда-обратно и центры помещений', () => {
  const { r, join } = room(); const a = bot(join('A')), c = bot(join('B'));
  openUp(r, a, c);
  const fails: string[] = [];
  for (const reg of V156_REGIONS) {
    const cx = (reg.x0 + reg.x1) / 2, cz = (reg.z0 + reg.z1) / 2;
    // точка в комнате, свободная от мебели
    let px = cx, pz = cz;
    for (let k = 0; k < 40 && WORLD.boxes.some(b => inside(px, pz, b, 0.5)); k++) { px = cx + (Math.random() - 0.5) * (reg.x1 - reg.x0 - 2); pz = cz + (Math.random() - 0.5) * (reg.z1 - reg.z0 - 2); }
    if (!go(r, a, px, pz, 0.8)) fails.push(`${reg.id}: ${a.log.at(-1)}`);
  }
  assert.deepEqual(fails, [], 'все комнаты');
});

test('боты 156: жители в мебели не стоят, и к каждому можно подойти поговорить', () => {
  const { r, join } = room(); const a = bot(join('A')), c = bot(join('B'));
  openUp(r, a, c);
  const bad: string[] = [];
  for (const t of [9 * 60, 12 * 60, 15 * 60, 20 * 60 + 15, 23 * 60]) {
    r.worldTime = t;
    for (const d of DWELLERS.filter(d => d.id.startsWith('v156_'))) {
      const at = dwellerPosAt(d, t); if (levelAt(at.x) !== 6 || d.sit) continue;   // сидячие — на лавках и койках
      const hit = WORLD.boxes.find(b => b.kind !== 'bound' && inside(at.x, at.z, b, 0.25));
      if (hit) bad.push(`${d.id} в ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} стоит в ${hit.kind} (${hit.x}, ${hit.z})`);
    }
  }
  r.worldTime = 12 * 60;
  for (const d of DWELLERS.filter(d => d.id.startsWith('v156_'))) {
    const at = dwellerPosAt(d, 12 * 60); if (levelAt(at.x) !== 6) continue;
    if (!go(r, a, at.x, at.z, 1.6)) bad.push(`к ${d.id}: ${a.log.at(-1)}`);
  }
  assert.deepEqual(bad, []);
});

test('боты 156: мыши в трубе, все кнопки подряд вдвоём — без падений сервера', () => {
  const { r, join } = room(true); const a = bot(join('A')), c = bot(join('B'));
  const hatch = INTERACT.find(i => i.id === 'vault_156_hatch')!;
  a.p.s = { ...a.p.s, x: hatch.x, z: hatch.z, y: 0 }; use(r, a, 'vault_156_hatch');
  assert.equal(levelAt(a.p.s.x), 6);
  for (let i = 0; i < 6 * SERVER_HZ; i++) tick(r);   // мыши кусаются
  openUp(r, a, c);
  for (const t of [12 * 60, 20 * 60]) {
    r.worldTime = t;
    for (const it of POINTS) {
      if (it.id.includes('vent') || it.id.includes('pipe_hatch') || it.id === 'vault_156_exit') continue;
      for (const b of [a, c]) { b.p.state = 0; b.p.hp = b.p.hpMax ?? 100; b.p.s = { ...b.p.s, x: it.x, z: it.z, y: 0, vx: 0, vz: 0 }; r.mission.startUse(b.p, it.id); }
      for (let i = 0; i < (it.hold + 0.5) * SERVER_HZ; i++) tick(r);
      for (const b of [a, c]) { r.mission.cancelUse?.(b.p); b.p.use = null; }
    }
  }
  assert.ok(true);
});

test('боты 156: двое бродят по случайным точкам пять минут игры, прыгают — не проходят сквозь стены и не вылетают', () => {
  const { r, join } = room(); const a = bot(join('A')), c = bot(join('B'));
  openUp(r, a, c);
  let seed = 156; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bad: string[] = [];
  for (let n = 0; n < 30; n++) {
    const reg = V156_REGIONS[Math.floor(rnd() * V156_REGIONS.length)];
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
