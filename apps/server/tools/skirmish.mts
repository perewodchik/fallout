// Сколько длится типовая стычка: двое стрелков подходят к лагерю с 45 м и воюют из пистолета. Запуск: npx tsx apps/server/tools/skirmish.mts [прогонов] [old]; old — чутьё выключено, как было до 24.12
// Числа до и после правок ИИ врагов сравнивать здесь (docs/systems/ai.md).
import { WorldRoom } from '../src/WorldRoom.ts';
import { ENEMIES, ES, DEFAULT_LOOK, DEFAULT_PROFILE, WORLD, floorAt, shove } from '@db/shared';
const N = +(process.argv[2] ?? 40), OLD = process.argv[3] === 'old'; let seed = 1; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = true;
const CAMPS: [string, [string, number, number][]][] = [
  ['рейдеры в поле', [['raider', 640, 660], ['raider', 630, 652], ['raider_rifle', 646, 654], ['raider_smg', 636, 664]]],
  ['рейдеры у домов', [['raider', 1180, 30], ['raider', 1188, 34], ['raider_shot', 1184, 40], ['raiderb', 1178, 38]]],
  ['гули', [['ghoul', 640, 660], ['ghoul', 634, 655], ['ghoul', 645, 652], ['ghoul', 638, 667], ['ghoul', 630, 662]]],
];
for (const [name, camp] of CAMPS) {
  const T: number[] = [], D: number[] = []; let stuck = 0;
  for (let i = 0; i < N; i++) {
    seed = 1000 + i * 77; const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate(); let t = 1e6; r.now = () => t; if (OLD) r.senses.has = () => false;
    for (const id of ['A', 'B']) r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
    const cx = camp.reduce((s, c) => s + c[1], 0) / camp.length, cz = camp.reduce((s, c) => s + c[2], 0) / camp.length, a = i / N * Math.PI * 2, es = camp.map(([k, x, z]) => { const e = r.spawnAt(ENEMIES[k], x, z); e.tag = 'wild:test'; return e; });
    const ps = [...r.players.values()] as any[]; let dmg = 0; const hurt = r.hurt.bind(r); r.hurt = (p: any, d: number, f: number) => { dmg += d; hurt(p, d, f); p.hp = p.maxHp; };
    ps.forEach((p, k) => { p.s = { ...p.s, x: cx + Math.sin(a + k * 0.1) * 45, z: cz + Math.cos(a + k * 0.1) * 45 }; p.s.y = floorAt(p.s.x, p.s.z); p.cd = k * 0.2; });
    let start = -1, end = -1;
    for (let q = 0; q < 180 * 30; q++) {
      t += 1000 / 30;
      for (const p of ps) {
        const foes = es.filter(e => e.state !== ES.Dead).map(e => ({ e, d: Math.hypot(e.x - p.s.x, e.z - p.s.z) })).sort((m, n) => m.d - n.d), f = foes.find(o => o.d < 32 && r.los(p.s.x, p.s.z, o.e.x, o.e.z)); p.cd -= 1 / 30; p.s.vx = p.s.vz = 0;
        if (f) { if (p.cd <= 0) { p.cd = 0.4; if (start < 0) start = q; r.noise(p); if (Math.random() < Math.max(0.25, 0.8 - f.d / 60)) r.damageEnemy(p, f.e, 17, 'торс', false); } }
        else if (foes[0]) { const o = foes[0], dx = o.e.x - p.s.x, dz = o.e.z - p.s.z, s = { x: p.s.x, z: p.s.z }; shove(s, dx / o.d * 3.4 / 30, dz / o.d * 3.4 / 30, WORLD.boxes, 0.35); p.s = { ...p.s, x: s.x, z: s.z, y: floorAt(s.x, s.z), vx: dx / o.d * 3.4, vz: dz / o.d * 3.4 }; }
      }
      const had = dmg; r.updateEnemies(); r.fx = []; if (start < 0 && dmg > had) start = q;
      if (es.every(e => e.state === ES.Dead)) { end = q; break; }
    }
    if (end < 0) stuck++; else { T.push((end - start) / 30); D.push(dmg); }
  }
  const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]?.toFixed(1), avg = (v: number[]) => (v.reduce((s, x) => s + x, 0) / v.length).toFixed(1);
  console.log(`${name}: длится ${avg(T)} с (медиана ${med(T)}), урон отряду ${avg(D)}, не закончились за 3 мин: ${stuck} из ${N}`);
}
process.exit(0);
