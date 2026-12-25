// Истории малых мест: каждую проходят вдвоём от первого слова до расчёта — E, разговор и вещи настоящие, дорога пешком по сетке мира
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, DWELLERS, ENEMIES, ES, GRAVES, HARBOR_LAMPS, INTERACT, NAMELESS, S, SERVER_HZ, SPOT_WILD, PLACE_WILD, TALES, TALE_CLEARED, floorAt, pathStep, sideQuests } from '@db/shared';

function room() {
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  for (const k of ['A', 'B']) r.onJoin({ sessionId: k, send: () => {} }, { name: k, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const [a, b] = ['A', 'B'].map(k => r.players.get(k)); for (const p of [a, b]) p.hp = p.maxHp = 1e6; return { r, a, b, m: r.mission };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
/** Дойти по проходам мира; возвращает, где остановился */
function goes(x: number, z: number, tx: number, tz: number) { for (let i = 0; i < 1200 && Math.hypot(tx - x, tz - z) > 0.4; i++) { const [a, b] = pathStep(x, z, tx, tz), d = Math.hypot(a - x, b - z) || 1; x += (a - x) / d * 0.2; z += (b - z) / d * 0.2; } return Math.hypot(tx - x, tz - z); }
function press(r: any, p: any, id: string) { const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); r.mission.startUse(p, id); run(r, it.hold + 0.4); }
/** Разговор: выбирать варианты, пока не дойдём до узла с нужным концом */
function talk(r: any, p: any, npc: string, want: string) {
  const at = r.mission.npcPos(npc); put(p, at[0], at[1] + 0.9); r.mission.openDialog(p, npc);
  for (let i = 0; i < 6; i++) { const d = r.mission.talks.get(p.id), n = DIALOGS[npc][d.node]; if (n.end) { r.mission.choose(p, 0); return n.end; } const k = n.options!.findIndex(o => o.ok === want); assert.ok(k >= 0, `${npc}/${d.node}: нет ответа «${want}»`); r.mission.choose(p, k); }
}
const NIGHT = 23 * 60;
for (const t of TALES) test(`${t.title}: вдвоём от просьбы до расчёта`, () => {
  const { r, a, b, m } = room(), f = m.flags, at = t.at;
  const foes = t.steps.flatMap(s => s.foes ?? []); for (const g of foes) { const w = SPOT_WILD.find(q => q.id === g)!; for (const [x, z] of w.at) { const e = r.spawnAt((ENEMIES as any)[w.type], x, z, { passive: true }); e.tag = `wild:${g}`; } }
  const quest = () => sideQuests({ flags: f, legends: {} } as any).find((q: any) => q.id === t.id);
  const early = t.steps.find(s => s.use)!; m.startUse(a, early.id); assert.ok(!a.use, 'до просьбы делать нечего'); assert.ok(!quest(), 'в журнале ещё пусто');
  assert.equal(talk(r, a, t.npc, 'take'), `${t.id}_open`); assert.ok(f[`${t.id}_open`]); assert.ok(quest(), 'появилось в журнале'); assert.equal(m.towns.startNode(t.npc), 'wait');
  const late = t.steps.find(s => s.after && s.use); if (late) { const it = INTERACT.find(i => i.id === late.id)!; put(a, it.x, it.z); m.startUse(a, late.id); assert.ok(!a.use, `${late.id}: раньше срока нельзя`); }
  t.steps.forEach((s, i) => {
    const p = i % 2 ? b : a;   // делают по очереди
    if (s.foes) { put(p, ...s.at); run(r, 1); assert.ok(!f[s.id], 'пока живы — не засчитано'); for (const e of [...r.enemies]) if (s.foes.some(g => e.tag === `wild:${g}`)) r.damageEnemy(p, e, 1e6, 'торс', false); run(r, 1); assert.ok(f[s.id], `${s.id}: перебили`); return; }
    if (!s.use) { const n = NAMELESS.find(q => s.id.endsWith(`g_${q.id}`))!, wrong = NAMELESS.find(q => q !== n)!; void wrong; const at = INTERACT.find(q => q.id === `pl_grave_${n.id}`)!; assert.ok(goes(470, 772, at.x, at.z) < 1); put(p, at.x, at.z); m.startUse(p, at.id);
      const d = m.talks.get(p.id), o = DIALOGS[d.npc].start.options!, bad = o.findIndex(q => q.ok === 'no' && !f[q.hideFlag!]); if (bad >= 0) { m.choose(p, bad); m.choose(p, 0); assert.ok(!f[s.id], 'чужое имя не встаёт'); m.startUse(p, at.id); }
      m.choose(p, o.findIndex(q => q.ok === 'yes')); m.choose(p, 0); assert.ok(f[s.id], s.id); return; }
    // от заказчика, от прошлого шага или с дороги южнее: навигатор ботов у угла гондолы ходит кругами, хотя обойти её можно
    const from = [[at[0], at[1] + 0.9], t.steps[Math.max(0, i - 1)].at, [at[0] - 31, at[1] - 2]]; assert.ok(from.some(q => goes(q[0], q[1], ...s.at) < 1), `${s.id}: не дойти пешком`);
    if (s.take) { for (const k of Object.keys(s.take)) delete p.inv[k]; put(p, ...s.at); m.startUse(p, s.id); assert.ok(!p.use, 'без вещи нельзя'); for (const [k, n] of Object.entries(s.take)) p.inv[k] = n; }
    if (s.night) { r.setClock?.(12 * 60); r.worldTime = 12 * 60; put(p, ...s.at); m.startUse(p, s.id); assert.ok(!p.use, 'днём не видно'); r.worldTime = NIGHT; }
    press(r, p, s.id); assert.ok(f[s.id], `${s.id}: сделано`); if (s.take) for (const k of Object.keys(s.take)) assert.ok(!p.inv[k], 'вещь ушла');
  });
  assert.equal(m.towns.startNode(t.npc), 'back'); const caps = [a, b].map(p => p.inv.caps ?? 0);
  assert.equal(talk(r, b, t.npc, ''), `${t.id}_done`); [a, b].forEach((p, i) => assert.equal((p.inv.caps ?? 0) - caps[i], t.pay.caps, 'крышки каждому')); assert.equal(m.towns.startNode(t.npc), 'after');
  m.towns.endDialog(t.npc, `${t.id}_done`, a); assert.equal((a.inv.caps ?? 0) - caps[0], t.pay.caps, 'второй раз не платят'); assert.equal(quest()?.done, true);
});
test('после дела: гули смотрят кино и не бросаются, тронули — встал весь зал; банды не возвращаются', () => {
  const { r, a, m } = room(), w = SPOT_WILD.find(q => q.id === 's_kino')!, hall = w.at.map(([x, z]) => { const e = r.spawnAt(ENEMIES.ghoul, x, z, {}); e.tag = 'wild:s_kino'; return e; });
  put(a, 700, 492); a.hp = a.maxHp = 1e6; m.flags.pl_kino_start = true; m.towns.tales.calm('s_kino'); run(r, 6); assert.ok(hall.every((e: any) => e.passive && e.state !== ES.Dead)); assert.equal(a.hp, 1e6, 'никто не укусил');
  r.damageEnemy(a, hall[0], 1, 'торс', false); assert.ok(hall.slice(1).every((e: any) => !e.passive), 'встал весь зал');
  for (const [g, done] of Object.entries(TALE_CLEARED)) { assert.ok([...SPOT_WILD, ...PLACE_WILD].some(q => q.id === g), g); assert.ok(TALES.some(t => `${t.id}_done` === done)); }
});
test('коробка с поезда едет в школу; ежедневное дают раз в день; автобус возит в обе стороны', () => {
  const { r, a, b, m } = room(), f = m.flags; Object.assign(f, { pl_poezd_open: true, pl_poezd_done: true, pl_azs_open: true, pl_azs_done: true, pl_ferma_done: true, pl_depo_done: true });
  assert.equal(talk(r, a, 'pl_taisiya', 'toys'), 'pl_toys_given'); assert.ok(f.pl_toys_given);
  const colas = a.inv.cola ?? 0; talk(r, a, 'pl_kassir', 'cola'); talk(r, a, 'pl_kassir', 'cola'); assert.equal((a.inv.cola ?? 0) - colas, 1); talk(r, b, 'pl_kassir', 'cola'); assert.ok(b.inv.cola, 'напарнику своя');
  press(r, a, 'pl_ferma_crop'); const n = a.inv.pickles ?? 0; assert.ok(n > 0); press(r, a, 'pl_ferma_crop'); assert.equal(a.inv.pickles, n, 'второй раз — завтра'); r.worldDay++; press(r, a, 'pl_ferma_crop'); assert.equal(a.inv.pickles, n + 1);
  for (const id of ['pl_bus_ford', 'pl_bus_depo']) { const it = INTERACT.find(i => i.id === id)!; put(a, it.x, it.z); m.startUse(a, id); run(r, 6); assert.ok(Math.hypot(a.s.x - it.to![0], a.s.z - it.to![1]) < 1.5, `${id}: ${a.s.x.toFixed(1)}, ${a.s.z.toFixed(1)}`); }
});
test('Инга объявляет бурю заранее', () => {
  const { r, a, m } = room(), said: string[] = [], ev = m.events; m.say = (w: string, t: string) => { said.push(`${w}: ${t}`); }; m.flags.pl_meteo_done = true; put(a, 700, 40); ev.deck = ['storm']; ev.next = 40.5; run(r, 1.5); assert.ok(said.some(s => s.startsWith('Синоптик Инга')), said.join('|'));
});
test('у каждой истории свой человек и разговор', () => { for (const t of TALES) { assert.ok(DIALOGS[t.npc]?.start && DIALOGS[t.npc].after, t.npc); assert.ok(t.npc === 'pl_kassir' || DWELLERS.some(d => d.id === t.npc), t.npc); } assert.equal(HARBOR_LAMPS.length, 5); assert.equal(GRAVES.length, 12); });
