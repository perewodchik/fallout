// Хранилище Смотрителей: раскладка недели, каждая из шести комнат, правила, Казначей с обмоткой, награда и таблица, брошенный прогон и загрузка
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_SW, DUTY4, ES, FILES4, H4_INTERACT, INTERACT, KEEP, KINDS4, LAB4, PAY4, PS, SERVER_HZ, STRIPS4, WORLD, at4, floorAt, h4Goal, in18, layout4, part4, pay4, addBest, readBest, roomX, sideQuests, stripOn, weekOf, type Kind4, type Mod4 } from '@db/shared';
import { room } from './storyRoom.ts';

type R = ReturnType<typeof room>;
const run = (o: R, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: floorAt(x, z), vx: 0, vz: 0 }; };
const use = (o: R, id: string, p = o.p) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); put(p, it.x, it.z); o.r.mission.startUse(p, id); run(o, it.hold + 0.4); };
const alive = (o: R, tag: string) => o.r.enemies.filter((e: any) => e.tag === tag && e.state !== ES.Dead);
const kill = (o: R, tag: string) => { for (const e of alive(o, tag)) o.r.damageEnemy(o.p, e, 99999, 'торс', false); };
const step = (o: R) => sideQuests({ flags: o.f, legends: o.w } as any).find(q => q.id === 'keep')?.step;
/** Неделя, где есть нужные комнаты и правила (или нет запретных) */
const find = (rooms: Kind4[], mods: Mod4[] = [], no: Mod4[] = []) => { for (let w = 1; w < 3000; w++) { const l = layout4(w); if (rooms.every(k => l.rooms.includes(k)) && mods.every(k => l.mods.includes(k)) && !no.some(k => l.mods.includes(k))) return w; } throw new Error('нет такой недели'); };
const start = (names: string[], week: number) => {
  const o = room(names); for (const k of ['h1_met', 'h1_done', 'h1_unlocked', 'h2_met', 'h2_done', 'h3_met', 'h3_done', 'm12_done', 'm13_done', 'm13_door', 'm14_done']) o.f[k] = true;
  const day = (week * 7 - 3 + 1) * 86400000; assert.equal(weekOf(day), week); Date.now = () => day; for (const p of o.ps) p.hp = p.maxHp = 1e6; run(o, 0.7); assert.equal(o.w.h4_week, week); assert.equal(step(o), 'meet');
  o.r.mission.towns.h4.dialogEnd('h4_met'); assert.equal(step(o), 'down'); for (const p of o.ps) use(o, 'h4_down', p); assert.ok(o.ps.every(p => in18(p.s.x)), 'внизу'); return o;
};
const go = (o: R) => { use(o, 'h4_start'); assert.ok(o.f.h4_go && o.f.h4_d0); };
const enter = (o: R, i: number) => { for (const p of o.ps) put(p, roomX(i) + 1.6, 0); run(o, 0.2); };
/** Пройти комнату так, как задумано */
const solve = (o: R, i: number) => {
  const l = layout4(Number(o.w.h4_week)), k = l.rooms[i]; enter(o, i); assert.equal(step(o), k, `цель комнаты ${k}`); assert.ok(!o.f[`h4_d${i + 1}`]);
  if (k === 'guard') { assert.ok(alive(o, 'h4_men').length); kill(o, 'h4_men'); run(o, 0.2); }
  if (k === 'keys') { use(o, `h4_key${l.order[1]}`); assert.ok(alive(o, 'h4_men').length, 'ошибка выпускает дрон'); assert.equal(o.w.h4_seq, 0); kill(o, 'h4_men'); for (const j of l.order) use(o, `h4_key${j}`); }
  if (k === 'floor') { const h = o.p.hp; put(o.p, roomX(i) + STRIPS4[0], 0); run(o, 5); assert.ok(o.p.hp < h, 'пол бьёт'); use(o, 'h4_panel'); }
  if (k === 'steam') { kill(o, 'h4_men'); for (const j of [0, 1, 2]) use(o, `h4_valve${j}`); }
  if (k === 'lock') { use(o, 'h4_count'); assert.ok(o.f.h4_lockon); let seen = 0; for (let t = 0; t < DUTY4.lockT + 1; t++) { run(o, 1); seen += alive(o, 'h4_men').length; kill(o, 'h4_men'); } assert.ok(seen >= 6, `волны: ${seen}`); }
  if (k === 'files') { use(o, `h4_file${(l.file + 1) % 6}`); assert.ok(alive(o, 'h4_men').length, 'не то дело'); kill(o, 'h4_men'); assert.ok(!o.f[`h4_d${i + 1}`]); use(o, `h4_file${l.file}`); }
  assert.ok(o.f[`h4_d${i + 1}`], `дверь после ${k}: ${o.denied.at(-1)}`);
};
const boss = (o: R) => {
  enter(o, 4); run(o, 0.3); const b = alive(o, 'h4_boss')[0]; assert.ok(b); assert.equal(step(o), 'boss');
  for (const n of [1, 2]) {
    o.r.damageEnemy(o.p, b, b.hp - b.maxHp * (1 - DUTY4.core * n) + 1, 'торс', false); run(o, 0.1); assert.ok(o.f.h4_shield, `обмотка ${n}`); assert.equal(step(o), 'shield'); const hp = b.hp;
    o.r.damageEnemy(o.p, b, 200, 'торс', false); run(o, 0.1); assert.equal(b.hp, hp, 'под обмоткой не пробить'); for (const j of [0, 1]) { put(o.p, ...CORE_SW[j]); use(o, `h4_sw${j}`); } run(o, 0.1); assert.ok(!o.f.h4_shield);
  }
  o.r.damageEnemy(o.p, b, 99999, 'торс', false); run(o, 0.2); assert.ok(o.f.h4_d5); assert.equal(step(o), 'loot');
};

test('раскладка: четыре разные комнаты, два правила, одно и то же для одной недели; точки свободны, проходы не заставлены', () => {
  const seen = new Set<string>(); for (let w = 0; w < 400; w++) { const l = layout4(w); assert.equal(new Set(l.rooms).size, 4); assert.equal(new Set(l.mods).size, 2); assert.equal([...l.order].sort().join(), '0,1,2,3'); l.rooms.forEach(k => seen.add(k)); } assert.equal(seen.size, KINDS4.length);
  assert.equal(weekOf(Date.UTC(2026, 11, 21)) + 1, weekOf(Date.UTC(2026, 11, 28))); assert.equal(weekOf(Date.UTC(2026, 11, 21)), weekOf(Date.UTC(2026, 11, 27, 23, 59)));
});
test('каждая из шести комнат проходится как задумано, вдвоём', () => {
  for (const w of [find(['guard', 'keys', 'floor', 'steam'], [], ['melee']), find(['lock', 'files'], [], ['melee'])]) {
    const o = start(['Вася', 'Маша'], w); go(o); for (let i = 0; i < 4; i++) solve(o, i);
    for (const it of H4_INTERACT) { const p = part4(it.x); if (!in18(it.x) || p < 0 || p > 3) continue; const inBox = WORLD.boxes.find(b => !b.slab && Math.abs(it.x - b.x) < b.w / 2 && Math.abs(it.z - b.z) < b.d / 2); assert.ok(!inBox, `${it.id} внутри коробки`); }
  }
});
test('Казначей: обмотка дважды, сейф, награда каждому, таблица, золотой комбинезон, подъём наверх', () => {
  const o = start(['Вася', 'Маша'], find(['guard'], [], ['melee', 'storm'])); go(o); for (let i = 0; i < 4; i++) solve(o, i); boss(o);
  const c = o.ps.map(p => p.inv.caps ?? 0); use(o, 'h4_loot'); assert.ok(o.f.h4_won && o.f.h4_done && o.w.h4_gold); o.ps.forEach((p, i) => assert.equal((p.inv.caps ?? 0) - c[i], 30000, 'быстро и без падений — 30 000 каждому'));
  assert.equal(readBest(o.w.h4_best)[0].who, 'Вася и Маша'); run(o, 15); assert.ok(o.ps.every(p => !in18(p.s.x)), 'подняли'); assert.equal(step(o), 'done'); assert.ok(!o.f.h4_go);
  for (const p of o.ps) use(o, 'h4_down', p); go(o); for (let i = 0; i < 4; i++) solve(o, i); boss(o); const d = o.p.inv.caps; use(o, 'h4_loot'); assert.equal(o.p.inv.caps - d, PAY4.again, 'повтор на той же неделе');
});
test('в одиночку: та же дорога', () => { const o = start(['Вася'], find(['steam', 'lock'], [], ['melee'])); go(o); for (let i = 0; i < 4; i++) solve(o, i); boss(o); });
test('правила недели: пустой шкаф, радиация, двойная охрана, рукопашка', () => {
  let o = start(['Вася'], find([], ['noammo'])); use(o, 'h4_supply'); assert.ok(!o.f.h4_supplied); assert.match(String(o.denied.at(-1)), /Пусто/);
  o = start(['Вася'], find([], [], ['noammo'])); const a = o.p.inv.ammo10 ?? 0; use(o, 'h4_supply'); assert.equal((o.p.inv.ammo10 ?? 0) - a, 48); assert.ok(o.f.h4_supplied);
  o = start(['Вася'], find([], ['storm'])); go(o); const rad = o.p.rads; run(o, 5); assert.ok(o.p.rads > rad + 3, 'буря');
  const men = (m: Mod4[], no: Mod4[]) => { const w = find(['guard'], m, no), q = start(['Вася', 'Маша'], w); go(q); const i = layout4(w).rooms.indexOf('guard'); for (let k = 0; k < i; k++) solve(q, k); enter(q, i); return alive(q, 'h4_men'); };
  assert.equal(men(['double'], ['melee']).length, 2 * men([], ['double', 'melee']).length);
  o = start(['Вася'], find([], ['melee'])); o.r.give(o.p, { pistol10: 1, ammo10: 20 }, ''); o.r.fixWeapon(o.p); assert.ok(o.p.weapon); go(o); run(o, 0.2); assert.ok(!o.p.weapon, 'ствол убран'); o.r.switchWeapon(o.p.id, 'pistol10'); assert.ok(!o.p.weapon, 'не достать'); assert.ok(men(['melee'], []).every((e: any) => !e.def.gun));
});
test('пар: не успели — ожог и отсчёт снова', () => { const w = find(['steam']), o = start(['Вася', 'Маша'], w); go(o); const i = layout4(w).rooms.indexOf('steam'); for (let k = 0; k < i; k++) solve(o, k); enter(o, i); kill(o, 'h4_men'); use(o, 'h4_valve0'); assert.ok(o.f.h4_v0); const h = o.p.hp; run(o, DUTY4.steamT); assert.ok(!o.f.h4_v0); assert.ok(o.p.hp < h); });
test('ушли — прогон закрыт; перезапуск посреди дела никого не запирает; падение снимает надбавку', () => {
  const w = find(['guard'], [], ['melee']); let o = start(['Вася', 'Маша'], w); go(o); solve(o, 0); for (const p of o.ps) use(o, 'h4_up', p); assert.ok(!in18(o.p.s.x)); run(o, 21); assert.ok(!o.f.h4_go && !o.f.h4_d1); assert.equal(step(o), 'down');
  o = start(['Вася'], w); go(o); solve(o, 0); enter(o, 1); const M = o.r.mission.towns.h4; (o.r.mission.towns as any).h4 = new (M as any).constructor(o.r.mission, o.r); run(o, 0.7); assert.ok(part4(o.p.s.x) < 0, 'в приёмной'); assert.ok(!o.f.h4_go);
  assert.equal(pay4(100, true, false), PAY4.base + PAY4.gold[1]); assert.equal(pay4(800, false, false), PAY4.base + PAY4.clean);
});
test('таблица хранит восемь лучших, цель подсказывает дверь лаборатории', () => { let s = ''; for (let i = 0; i < 12; i++) s = addBest(s, { sec: 900 - i * 10, who: `А|${i};`, week: 1 }); const b = readBest(s); assert.equal(b.length, 8); assert.equal(b[0].sec, 790); assert.deepEqual(h4Goal({ h4_met: true }, 1)!.at[0], LAB4.stand); assert.ok(FILES4.length === 6 && KEEP.x1 < 5050 && PS.Ok !== undefined && stripOn(0, 0)); });
