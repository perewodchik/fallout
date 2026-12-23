// Убежище 174 внутри: до всего можно дойти, разговоры без тупиков, полный путь от Ефима на остановке до почты и яруса «Д»
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, DWELLERS, INTERACT, S, SERVER_HZ, V174, V174_BOXES, V174_DIALOGS, V174_DWELLERS, V174_INTERACT, V174_LINKS, V174_SCHEDULES, WORLD, levelAt, setV174, v174Start, v174At, VAULT_CONTAINERS, VAULT_TERMINALS, VAULT_SAFES } from '@db/shared';

function room() {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  const join = (id: string) => { const own: any[] = []; r.onJoin({ sessionId: id, send: (t: string, m: any) => own.push([t, m]) }, { name: id, look: DEFAULT_LOOK, profile: structuredClone(DEFAULT_PROFILE) }); return [r.players.get(id), own] as const; };
  return { r, join, sent, f: () => r.mission.flags, v: () => r.vaults.flags };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const use = (r: any, p: any, id: string, sec = 0) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); run(r, 0.6); r.mission.startUse(p, id); run(r, sec || (it.hold ?? 0) + 0.6); };
const free = (x: number, z: number, pad = 0.35) => !WORLD.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);
function walkable(open: boolean) {
  setV174(open ? { v174_nz_open: true, v174_crack: true } : {});
  const q = 0.25, key = (i: number, j: number) => i * 1000 + j, seen = new Set<number>(), st = [[(V174.inside[0] - 3500) / q | 0, 24 / q]];
  while (st.length) { const [i, j] = st.pop()!, x = 3500 + i * q, z = -24 + j * q; if (seen.has(key(i, j)) || x < 3500 || x > 3620 || Math.abs(z) > 24 || !free(x, z)) continue; seen.add(key(i, j)); st.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
  return (x: number, z: number, r: number) => [...seen].some(k => Math.hypot(3500 + Math.floor(k / 1000) * q - x, -24 + (k % 1000) * q - z) < r);
}

test('174: уровень 11, до всех точек и людей можно дойти, закрытое закрыто', () => {
  for (const b of V174_BOXES) assert.equal(levelAt(b.x), 11);
  const shut = walkable(false); assert.ok(shut(3594.6, 4, 0.6)); assert.ok(!shut(3601, 4, 0.6), 'склад НЗ заперт');
  const ok = walkable(true);
  for (const i of V174_INTERACT.filter(i => levelAt(i.x) === 11)) assert.ok(ok(i.x, i.z, Math.min(0.9, i.r - 0.4)), `не дойти: ${i.id}`);
  for (const d of V174_DWELLERS) { assert.ok(d.sit || free(d.x, d.z, 0.05), `в мебели: ${d.name} ${d.id}`); if (d.talk && levelAt(d.x) === 11) assert.ok(ok(d.x, d.z, 1.6), `не подойти: ${d.name}`); }
  for (const [id, [s]] of Object.entries(V174_SCHEDULES)) { assert.ok(DWELLERS.some(d => d.id === id), id); assert.ok(DWELLERS.find(d => d.id === id)!.sit || free(s.x, s.z, 0.1), `на Счёте в мебели: ${id}`); }
  for (const i of V174_INTERACT.filter(i => levelAt(i.x) === 4)) assert.ok([0, 1, 2, 3, 4, 5, 6, 7].some(k => free(i.x + Math.cos(k * 0.785) * (i.r - 0.5), i.z + Math.sin(k * 0.785) * (i.r - 0.5))), `снаружи не подойти: ${i.id}`);
  for (const [x, z] of [V174.inside, V174.surfaceOut, V174.hatchIn, V174.hatchOut]) assert.ok(free(x, z), `выход в стене ${x},${z}`);
  setV174({});
});

test('174: разговоры без тупиков, ссылки на ящики и терминалы живые', () => {
  for (const id of Object.keys(V174_DIALOGS)) { const t = DIALOGS[id]; assert.ok(t?.start, id); for (const [k, n] of Object.entries(t)) { assert.ok(n.options?.length || n.end, `${id}.${k}`); for (const o of n.options ?? []) { assert.ok(t[o.ok], `${id}.${k} → ${o.ok}`); if (o.fail) assert.ok(t[o.fail], `${id}.${k} → ${o.fail}`); } } }
  for (const f of [{}, { v174_met: 1 }, { v174_open: 1 }, { v174_d_truth: 1 }, { v174_d_black: 1 }, { v174_filter_fixed: 1 }, { v174_clue_deck_d: 1 }, { v174_h_returned: 1 }, { v174_h_exiled: 1 }, { v174_h_search: 1 }]) for (const id of Object.keys(V174_DIALOGS)) { const s = v174Start(id, f); if (s) assert.ok(V174_DIALOGS[id][s], `${id} ${s}`); }
  for (const d of V174_DWELLERS) if (d.talk) assert.ok(V174_DIALOGS[d.id], `нет реплик: ${d.id}`);
  for (const l of Object.values(V174_LINKS)) { const id = (l.container ?? l.terminal ?? l.safe)!; assert.ok([...VAULT_CONTAINERS, ...VAULT_TERMINALS, ...VAULT_SAFES].some((x: any) => x.id === id), id); assert.ok(v174At(id), id); }
});

test('174: Ефим → фильтр вдвоём → изгнание → День Счёта → ярус «Д» → почта', () => {
  const { r, join, f, v } = room(), [a, ownA] = join('A'), [b] = join('B'), T = r.vaults.count; run(r, 1);
  assert.ok(f().v174_efim_out); assert.ok(!T.allowed()); use(r, a, 'vault_174_cabin_a'); assert.ok(!v().v174_quarantine);
  use(r, a, 'vault_174_door'); assert.equal(levelAt(a.s.x), 4);
  T.dialogEnd('v174_search', a); run(r, 0.6); use(r, a, 'vault_174_filter_src'); assert.equal(a.inv.v174_filter_heart, 1); run(r, 0.6); assert.ok(f().v174_has_heart);
  T.dialogEnd('v174_heart', a); assert.equal(v().v174_hodok, 'escorted'); assert.ok(!a.inv.v174_filter_heart); run(r, 0.6); assert.ok(!f().v174_efim_out && f().v174_efim_in);
  a.rads = b.rads = 0; use(r, a, 'vault_174_cabin_a'); assert.ok(!v().v174_quarantine, 'одному из двоих мало'); use(r, b, 'vault_174_cabin_b'); assert.ok(v().v174_quarantine);
  for (const p of [a, b]) { use(r, p, 'vault_174_door'); assert.equal(levelAt(p.s.x), 11); }
  // фильтр: без напарника никак, не тот блок не даётся
  use(r, a, 'vault_174_block1'); assert.equal(r.vaults.filterBlocks, 0);
  const hold = () => { const it = INTERACT.find(i => i.id === 'vault_174_valve')!; put(b, it.x, it.z); run(r, 0.2); r.mission.startUse(b, it.id); run(r, 0.1); assert.equal(b.use?.id, it.id); };
  hold(); use(r, a, 'vault_174_block0'); assert.equal(r.vaults.filterBlocks, 0);
  for (const i of V174.order) { hold(); use(r, a, `vault_174_block${i}`); } assert.ok(v().v174_filter_fixed);
  run(r, 1); assert.ok(f().v174_can_day);
  // анализы и изгнание
  a.profile.skills = { ...a.profile.skills }; a.profile.stats['ВОС'] = 8;
  use(r, a, 'vault_174_c_sych'); assert.ok(v().v174_clue_sych); for (const p of [a, b]) { use(r, p, 'vault_174_exit'); assert.equal(levelAt(p.s.x), 4); }
  run(r, 1); assert.equal(v().v174_hodok, 'exiled'); assert.ok(f().v174_efim_out && f().v174_can_return);
  use(r, a, 'vault_174_door'); assert.equal(levelAt(a.s.x), 11, 'пускают и дальше'); T.dialogEnd('v174_return', a); assert.equal(v().v174_hodok, 'returned');
  // выстрел не запирает навсегда
  T.dialogEnd('v174_scare', a); assert.equal(v().v174_days_left, 365); run(r, 1); assert.ok(f().v174_can_day); use(r, a, 'vault_174_exit'); use(r, a, 'vault_174_door'); assert.equal(levelAt(a.s.x), 11);
  T.dialogEnd('v174_bell_ok', a); run(r, 0.6); use(r, a, 'vault_174_bell'); assert.ok(v().v174_open); run(r, 0.6); assert.ok(f().v174_nz_open && WORLD.v174.nz);
  // склад, фальш-стена, дневник, люк
  use(r, a, 'vault_174_c_reserve'); use(r, a, 'vault_174_crack'); assert.ok(v().v174_crack && WORLD.v174.crack); use(r, a, 'vault_174_c_deck'); assert.ok(v().v174_know_d); assert.ok(a.inv.key_174_deck_d);
  use(r, a, 'vault_174_hatch_in'); assert.equal(levelAt(a.s.x), 4); use(r, a, 'vault_174_hatch'); assert.equal(levelAt(a.s.x), 11);
  run(r, 0.6); assert.ok(f().v174_can_d); T.dialogEnd('v174_truth', a); assert.equal(v().v174_deck_d, 'truth'); run(r, 0.6); assert.ok(f().v174_d_truth && !f().v174_can_d);
  // почта
  use(r, a, 'vault_174_mailbox'); run(r, 0.6); use(r, a, 'vault_174_mail_brod'); assert.ok(!v().v174_mail); use(r, a, 'vault_174_mail_izdelie'); assert.ok(v().v174_mail);
  for (const q of ['q174_hodok', 'q174_quarantine', 'q174_exile', 'q174_day', 'q174_deck_d', 'q174_post']) assert.equal(r.vaults.quests[q]?.status, 'done', q);
  assert.ok(ownA.length);
});

test('174: Ефим с Варей уходят в Брод; один чинит с Остапом; в семь все у счётчика', () => {
  const { r, join, f, v, sent } = room(), [a] = join('A'), T = r.vaults.count; r.vaults.setFlag('v174_hodok', 'escorted'); r.vaults.setFlag('v174_quarantine', true); run(r, 1);
  for (const i of V174.order) use(r, a, `vault_174_block${i}`); assert.ok(v().v174_filter_fixed);
  r.worldTime = 7 * 60; put(a, 3525, 0); run(r, 1); assert.ok(sent.filter(([t]: any) => t === 'fx').flatMap(([, m]: any) => m.fx).some((x: any) => /минус ночь|Барабан|гулять/.test(x.text ?? '')));
  const t = INTERACT.find(i => i.id === 'talk_v174_ryabova')!; assert.ok(Math.hypot(t.x - 3535.2, t.z - 3.6) < 0.1, `смотрительница на Счёте: ${t.x},${t.z}`);
  put(a, 555, 803); run(r, 1); assert.equal(v().v174_hodok, 'exiled'); T.dialogEnd('v174_varya_yes', a); T.dialogEnd('v174_ford', a); run(r, 0.6); assert.ok(f().v174_ford && f().v174_varya_out);
});
