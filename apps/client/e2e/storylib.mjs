// Общее для сюжетных прогонов вдвоём (final.mjs, city.mjs): дойти до точки, нажать E, поговорить, отбиться, проверить цель, журнал и награду у ОБОИХ.
// Действия задания — только клавишами. Отладка: перенос между местами, часы и начальное состояние мира (seed).
// Дошёл не ногами, а переносом внутри одного места — это находка: копится в notes и печатается в конце.
import { appendFileSync } from 'node:fs';
import { player, VASYA, MASHA, until, shot, tap, hold, finish as end, errors, pages, shots } from './bots.mjs';
export { until, shot, tap, hold, errors };
export const t0 = Date.now(), notes = [];
export const log = (...a) => { const s = `[${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}] ${a.join(' ')}`; console.log(s); if (shots) appendFileSync(`${shots}/log.txt`, s + '\n'); };
export const note = t => { notes.push(t); log('!', t); };
export const wait = ms => new Promise(r => setTimeout(r, ms));
export const dbg = (p, m) => p.evaluate(m => window.__net.room.send('dbg', m), m);
export const who = p => pages.indexOf(p) === 0 ? 'Вася' : 'Маша';

/** Два игрока в одном мире. seed: флаги сюжета и мира, с которыми отряд пришёл сюда из прошлых глав; вещи — каждому и одному */
export async function duo({ flags = [], world = {}, give = {}, first = {}, time = 12 * 60, level = 12 } = {}) {
  const a = await player(VASYA), b = await player(MASHA); await until(a, () => window.__net.roster.size === 2, 60000); await until(a, () => !!window.__hud && !!window.__shared, 20000); await until(b, () => !!window.__hud && !!window.__shared, 20000);
  await dbg(a, { time, flags, worldFlags: world }); for (const p of [a, b]) await dbg(p, { level, give: { rifle: 1, ammo10: 60, ammo556: 300, stim: 4, caps: 200, ...give } }); if (Object.keys(first).length) await dbg(a, { give: first });
  // очки за уровни вложены, как вложил бы игрок: тем же сообщением, что шлёт браслет
  await wait(1500); for (const [p, list] of [[a, { Красноречие: 30, Взлом: 30, Наука: 50 }], [b, { 'Лёгкое оружие': 30, Ремонт: 30, Проворство: 30 }]]) for (const [skill, n] of Object.entries(list)) await p.evaluate(m => window.__net.room.send('prog', m), { k: 'skill', skill, n });
  await wait(300); for (const p of [a, b]) await p.evaluate(() => window.__net.room.send('weapon', { id: 'rifle' }));
  await wait(500); for (const p of [a, b]) p.on('crash', () => errors.push(`${who(p)}: вкладка упала`)); return [a, b];
}
export const flag = (p, f) => p.evaluate(f => !!(window.__net.quest.flags[f] || window.__net.legends.flags[f]), f);
export const world = (p, f) => p.evaluate(f => window.__net.legends.flags[f], f);
export const flagIs = (p, f, ms = 15000) => until(p, f => !!(window.__net.quest.flags[f] || window.__net.legends.flags[f]), ms, f).catch(() => { throw new Error(`${who(p)}: нет флага ${f}`); });
export const inv = (p, id) => p.evaluate(id => window.__net.inv.items[id] ?? 0, id);
const me = p => p.evaluate(() => ({ x: +window.__net.me.x.toFixed(1), z: +window.__net.me.z.toFixed(1), y: +window.__net.me.y.toFixed(1) }));

/** Цель у обоих: та же и на экране. ids — начало имени цели (hub_ убираем) */
export async function goal(id, ps = pages, ms = 12000) {
  for (const p of ps) {
    await until(p, id => window.__hud.goal().id.replace('hub_', '') === id, ms, id).catch(async () => { errors.push(`${who(p)}: ждали цель ${id}, а стоит ${await p.evaluate(() => { const g = window.__hud.goal(); return `${g.id} «${g.goal}»`; })}`); });
    const g = await p.evaluate(() => ({ at: window.__hud.goal().at?.length ?? 0, dom: document.querySelector('.objective span')?.textContent ?? '', goal: window.__hud.goal().goal }));
    if (!g.dom) errors.push(`${who(p)}: цели «${id}» нет на экране`);
  }
  log('цель', id, '—', await ps[0].evaluate(() => window.__hud.goal().goal));
}
/** Перенос: только между местами. back — встать не в точку, а рядом */
export async function tp(p, x, z, y) { await dbg(p, { at: y ? [x, z, y] : [x, z] }); await until(p, ([x, z]) => Math.hypot(window.__net.me.x - x, window.__net.me.z - z) < 3, 10000, [x, z]).catch(() => { throw new Error(`${who(p)}: перенос в ${x}, ${z} не сработал`); }); await wait(350); }

/** Дойти ногами: путь ищется A* по сетке 0,5 м теми же стенами, что держат тело. Возвращает, сколько метров не дошёл */
const walkTo = (p, x, z, near, ms) => p.evaluate(([tx, tz, near, ms]) => new Promise(done => {
  const n = window.__net, k = window.__keys, S = window.__shared, R = 0.35, C = 0.5, t0 = Date.now(), bs = S.WORLD.boxes;
  const pit = (x, z) => x > 4515 && x < 4700 && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => S.void12(x + a, z + b));
  const free = (x, z, r = R) => { if (pit(x, z)) return false; const q = { x, z, y: S.floorAt(x, z) }; S.pushOut(q, bs, r); return Math.abs(q.x - x) + Math.abs(q.z - z) < 0.04; };
  const plan = () => {
    const ox = n.me.x, oz = n.me.z, memo = new Map(), g = new Map([['0,0', 0]]), prev = new Map(), open = [[Math.hypot(tx - ox, tz - oz), 0, 0]], shut = new Set(); let best = [0, 0], bd = 1e9, c = 0;
    const ok = (i, j) => { const q = `${i},${j}`; let v = memo.get(q); if (v === undefined) { v = !i && !j || free(ox + i * C, oz + j * C); memo.set(q, v); } return v; };
    while (open.length && c++ < 14000) {
      let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [, i, j] = open.splice(m, 1)[0], q = `${i},${j}`; if (shut.has(q)) continue; shut.add(q);
      const d = Math.hypot(ox + i * C - tx, oz + j * C - tz); if (d < bd) { bd = d; best = [i, j]; } if (d <= Math.max(near * 0.7, 0.36)) break;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { if (!ok(i + a, j + b) || a && b && (!ok(i + a, j) || !ok(i, j + b))) continue; const w = `${i + a},${j + b}`, v = g.get(q) + Math.hypot(a, b); if (v < (g.get(w) ?? 1e9)) { g.set(w, v); prev.set(w, q); open.push([v + Math.hypot(ox + (i + a) * C - tx, oz + (j + b) * C - tz) / C, i + a, j + b]); } }
    }
    const out = []; for (let q = best.join(','); q && q !== '0,0'; q = prev.get(q)) { const [i, j] = q.split(',').map(Number); out.push([ox + i * C, oz + j * C]); } return out.reverse();
  };
  let path = plan(), i = 0, lx = n.me.x, lz = n.me.z, still = 0, tries = 0;
  const stop = () => { clearInterval(iv); k.release('KeyW'); k.release('ShiftLeft'); setTimeout(() => done(Math.hypot(tx - n.me.x, tz - n.me.z)), 250); };
  const iv = setInterval(() => {
    const left = Math.hypot(tx - n.me.x, tz - n.me.z); if (left < near && i >= path.length - 1 || left < 0.35 || Date.now() - t0 > ms) { stop(); return; }
    while (i < path.length && Math.hypot(path[i][0] - n.me.x, path[i][1] - n.me.z) < 0.4) i++;
    if (i >= path.length) { if (left < near || tries++ > 3) { stop(); return; } path = plan(); i = 0; if (!path.length) { stop(); return; } }
    const [x, z] = path[Math.min(i, path.length - 1)]; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = -0.15; k.press('KeyW'); if (left > 6 && !window.__slow) k.press('ShiftLeft'); else k.release('ShiftLeft');
    still = Math.hypot(n.me.x - lx, n.me.z - lz) < 0.02 ? still + 1 : 0; lx = n.me.x; lz = n.me.z; if (still > 25) { still = 0; if (tries++ > 5) { stop(); return; } path = plan(); i = 0; }
  }, 40);
}), [x, z, near, ms]);
/** Прийти к точке: далеко — перенос на подход, дальше ногами. Не дошёл ногами — перенос и запись в находки */
export async function go(p, x, z, { near = 0.5, ms = 40000, name = '', from, reach } = {}) {
  const s = await me(p), far = Math.hypot(s.x - x, s.z - z) > 90 || await p.evaluate(([x, X]) => window.__shared.levelAt(x) !== window.__shared.levelAt(X) || window.__shared.hallAt(x)?.id !== window.__shared.hallAt(X)?.id, [x, s.x]);
  if (far) { const [ax, az] = from ?? await p.evaluate(([x, z]) => { const S = window.__shared, ok = (x, z) => { const q = { x, z, y: S.floorAt(x, z) }; S.pushOut(q, S.WORLD.boxes, 0.35); return Math.abs(q.x - x) + Math.abs(q.z - z) < 0.04; }; for (const r of [2.5, 3.5, 1.5, 5, 1, 0]) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a * 0.393) * r, Z = z + Math.sin(a * 0.393) * r; if (ok(X, Z)) return [X, Z]; } return [x, z]; }, [x, z]); await tp(p, ax, az); }
  const left = await walkTo(p, x, z, near, ms); if (left <= near + 0.3) return true; if (reach) { const m = await me(p); if (Math.hypot(m.x - reach[0], m.z - reach[1]) < reach[2] - 0.05) return true; }   // за прилавком: руки достают, хоть вплотную и не встать
  note(`${who(p)}: ногами не дошёл до ${name || `${x}, ${z}`}: осталось ${left.toFixed(1)} м, стоит ${JSON.stringify(await me(p))}`); await tp(p, x, z); return false;
}
const pointOf = (p, id) => p.evaluate(id => { const S = window.__shared, it = S.INTERACT.find(i => i.id === id); if (!it) return null; const s = S.spotOf(it), ok = (x, z) => { const q = { x, z, y: S.floorAt(x, z) }; S.pushOut(q, S.WORLD.boxes, 0.35); return Math.abs(q.x - x) + Math.abs(q.z - z) < 0.04; };
  let at = s.stand ?? null; if (!at) for (const r of [it.npc ? 1.1 : 0, 0.4, 0.8, 1.1, 1.4, it.r - 0.25]) { if (r >= it.r || at) continue; let b = 1e9; for (let a = 0; a < 16; a++) { const x = it.x + Math.cos(a * 0.393) * r, z = it.z + Math.sin(a * 0.393) * r, d = Math.hypot(x - window.__net.me.x, z - window.__net.me.z); if (ok(x, z) && d < b) { b = d; at = [x, z]; } if (!r) break; } }
  return { id, name: it.name, x: it.x, z: it.z, y: it.y ?? 0, r: it.r, hold: it.hold, npc: it.npc ?? '', to: !!it.to, face: s.face ?? null, at }; }, id);
/** Подойти к точке задания и увидеть под рукой именно её подсказку */
export async function near(p, id, o = {}, tries = 4) {
  const it = await pointOf(p, id); if (!it) throw new Error(`нет точки ${id}`); if (!it.at) { note(`${id}: рядом с точкой негде встать`); it.at = [it.x, it.z]; }
  if (it.y > 1) await tp(p, it.at[0], it.at[1], it.y); else await go(p, it.at[0], it.at[1], { near: 0.35, name: id, reach: [it.x, it.z, it.r], ...o });
  for (let i = 0; i < 25; i++) {
    const got = await p.evaluate(([x, z]) => { const n = window.__net, l = window.__keys.look; l.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); l.pitch = -0.25; return window.__hud.near(); }, it.face && !it.npc ? it.face : [it.x, it.z]);
    if (got === id && i > 1) return it; await wait(200);
  }
  const now = await pointOf(p, id); if (tries > 1 && it.npc && now && Math.hypot(now.x - it.x, now.z - it.z) > 0.8) return near(p, id, o, tries - 1);   // житель ушёл по своим делам: догоняем
  if (o.quiet) return null; throw new Error(`${who(p)}: у точки ${id} нет подсказки; под рукой «${await p.evaluate(() => window.__hud.near())}», стоит ${JSON.stringify(await me(p))}, точка ${it.x.toFixed(1)}, ${it.z.toFixed(1)} r ${it.r}`);
}
/** Нажать (удержать) E у точки. want — флаг, который должен встать */
export async function use(p, id, want, o = {}) {
  const it = await near(p, id, o); await hold(p, 'KeyE');
  if (it.hold > 0) await until(p, () => window.__net.vitals.use > 0, 2500).catch(() => {});
  if (it.hold > 0) await until(p, () => window.__net.vitals.use === 0, it.hold * 1000 + 4000).catch(() => {}); else await wait(150);
  await hold(p, 'KeyE', false); if (want) await flagIs(p, want, o.ms ?? 6000).catch(async e => { throw new Error(`${e.message} после ${id}; экран: ${await screen(p)}`); }); await wait(250); log(who(p), 'E', id);
}
export const screen = p => p.evaluate(() => [...document.querySelectorAll('.flash,.prompt,.subs div,.dialog .opts button')].map(x => x.textContent).join(' | ').slice(0, 400));
/** Ствол в кобуру: с оружием в руках люди разговаривают хуже, а то и не разговаривают */
export const holster = p => p.evaluate(() => { if (window.__net.vitals.armed) { window.__keys.press('KeyX'); window.__keys.release('KeyX'); return true; } }).then(x => x && wait(700));
/** Поговорить: подойти, E, реплики цифрами до «До свидания» */
export async function talk(p, id, picks = [], o = {}) {
  if (!o.here) await near(p, id, o); /* here — уже стоит у точки: гребень плотины, куда поиск пути не водит */ await holster(p); await tap(p, 'KeyE'); await until(p, () => !!window.__net.dlg.node && window.__net.dlg.speaker === window.__net.id, 6000).catch(async () => { throw new Error(`${who(p)}: ${id} не говорит; экран: ${await screen(p)}`); });
  if (o.shot) { await wait(1200); await shot(p, o.shot); }
  await answer(p, picks, id); log(who(p), 'разговор', id, picks.join(' → ')); await wait(300);
}
export async function answer(p, picks, id = '') {
  for (const t of picks) {
    await until(p, t => [...document.querySelectorAll('.dialog .opts button')].some(b => b.textContent.includes(t)), 6000, t).catch(async () => { throw new Error(`${who(p)}: ${id}: нет реплики «${t}»; экран: ${await screen(p)}`); });
    const [i, was] = await p.evaluate(t => [[...document.querySelectorAll('.dialog .opts button')].findIndex(b => b.textContent.includes(t)), window.__net.dlg.node], t); await tap(p, `Digit${i + 1}`);
    await until(p, w => window.__net.dlg.node !== w, 4000, was).catch(() => { throw new Error(`${who(p)}: ${id}: «${t}» не выбирается`); }); await wait(250);
  }
  await bye(p, id);
}
export async function bye(p, id = '') {
  if (!await p.evaluate(() => !!window.__net.dlg.node && window.__net.dlg.speaker === window.__net.id)) return;
  if (await p.evaluate(() => !!window.__shared.DIALOGS[window.__net.dlg.npc]?.[window.__net.dlg.node]?.end)) await tap(p, 'Digit1'); else { note(`${id}: разговор брошен на узле ${await p.evaluate(() => window.__net.dlg.node)}`); await p.keyboard.press('Escape'); }
  await until(p, () => !window.__net.dlg.node || window.__net.dlg.speaker !== window.__net.id, 5000).catch(() => { throw new Error(`${who(p)}: ${id}: разговор не закрылся`); });
}
/** Бой до stop() (проверяется в странице): к ближайшему врагу по прямой видимости стреляет, иначе идёт к нему. types — кого считать врагом */
export const fight = (p, stop, { ms = 120000, types = null, arg = null } = {}) => p.evaluate(([src, ms, types, arg]) => new Promise((done, fail) => {
  const n = window.__net, k = window.__keys, S = window.__shared, bs = S.WORLD.boxes, t0 = Date.now(), over = eval(src); let hp0 = -1, dry = 0, tick = 0, path = [], at = 0;
  const free = (x, z, r = 0.35) => { if (x > 4515 && x < 4700 && [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => S.void12(x + a, z + b))) return false; const q = { x, z, y: S.floorAt(x, z) }; S.pushOut(q, bs, r); return Math.abs(q.x - x) + Math.abs(q.z - z) < 0.04; };
  const clear = (x, z, X, Z) => { const d = Math.hypot(X - x, Z - z), m = Math.ceil(d / 0.3); for (let i = 1; i < m; i++) { const a = x + (X - x) * i / m, c = z + (Z - z) * i / m; if (bs.some(b => !b.slab && b.h > 1.3 && (b.y ?? 0) < 1.2 && b.kind !== 'water' && b.kind !== 'bound' && Math.abs(a - b.x) < b.w / 2 && Math.abs(c - b.z) < b.d / 2)) return false; } return true; };
  const plan = (tx, tz) => { const C = 0.6, ox = n.me.x, oz = n.me.z, prev = new Map([['0,0', '']]), q = [[0, 0]]; let best = '0,0', bd = 1e9; for (let c = 0; c < q.length && c < 6000; c++) { const [i, j] = q[c], d = Math.hypot(ox + i * C - tx, oz + j * C - tz); if (d < bd) { bd = d; best = `${i},${j}`; } if (d < 1) break; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = `${i + a},${j + b}`; if (prev.has(w) || !free(ox + (i + a) * C, oz + (j + b) * C)) continue; prev.set(w, `${i},${j}`); q.push([i + a, j + b]); } } const o = []; for (let w = best; w && w !== '0,0'; w = prev.get(w)) { const [i, j] = w.split(',').map(Number); o.push([ox + i * C, oz + j * C]); } return o.reverse(); };
  const end = () => { clearInterval(iv); k.mouse.fire = false; k.mouse.aim = false; k.release('KeyW'); k.release('ShiftLeft'); };
  const iv = setInterval(() => {
    if (over(arg)) { end(); done(Math.round((Date.now() - t0) / 1000)); return; }
    const foes = [...n.enemies.values()].filter(e => e.view.state !== 3 && !e.view.aim && (!types || types.includes(e.type)) && Math.hypot(e.view.x - n.me.x, e.view.z - n.me.z) < 70);
    if (Date.now() - t0 > ms) { end(); fail(new Error(`бой не кончился за ${ms / 1000} с: живы ${JSON.stringify(foes.map(e => [e.type, +e.view.x.toFixed(1), +e.view.z.toFixed(1), e.view.hp]))}, я ${n.me.x.toFixed(1)}, ${n.me.z.toFixed(1)}, патронов ${n.vitals.ammo}`)); return; }
    tick++; k.mouse.fire = false; if (n.vitals.state !== 0) return; if (!n.vitals.armed && tick % 20 === 1) { k.press('KeyX'); k.release('KeyX'); }
    const f = foes.map(e => [e, Math.hypot(e.view.x - n.me.x, e.view.z - n.me.z), clear(n.me.x, n.me.z, e.view.x, e.view.z)]).sort((a, b) => (b[2] - a[2]) || a[1] - b[1])[0]; if (!f) { k.release('KeyW'); return; } const e = f[0], d = f[1]; let see = f[2]; const hpAll = foes.reduce((q, w) => q + w.view.hp, 0); if (hpAll !== hp0 || !see) { hp0 = hpAll; dry = 0; } else if (++dry > 90) { see = false; if (dry > 125) dry = 0; }   // стреляет в угол: 4 с без попаданий — подойти ближе
    if (!see || d > 24) { if (at++ % 25 === 0 || !path.length) path = plan(e.view.x, e.view.z); while (path.length && Math.hypot(path[0][0] - n.me.x, path[0][1] - n.me.z) < 0.5) path.shift(); if (path.length) { k.look.yaw = Math.atan2(-(path[0][0] - n.me.x), -(path[0][1] - n.me.z)); k.press('KeyW'); } if (!see) { k.mouse.aim = false; return; } } else k.release('KeyW');
    const cam = window.__cam.position, h = { drone: 2.8, sentry: 0.7, turret: 0.8, loader: 0.9 }[e.type] ?? 1.1;   /* середина тела: fly + h/2 из ENEMIES */ k.look.yaw = Math.atan2(-(e.view.x - cam.x), -(e.view.z - cam.z)); k.look.pitch = Math.atan2(S.floorAt(e.view.x, e.view.z) + h - cam.y, Math.hypot(e.view.x - cam.x, e.view.z - cam.z)); k.mouse.aim = true;
    if (n.vitals.ammo <= 0) { if (!n.vitals.reloading && tick % 10 === 0) { k.press('KeyR'); k.release('KeyR'); } return; } if (['rifle', 'smg'].includes(n.vitals.weapon)) k.mouse.fire = true; else if (tick % 3 === 0) { k.mouse.fire = true; k.mouse.clicks++; }
  }, 50);
}), [`(${stop.toString()})`, ms, types, arg]);
/** Оба дерутся, пока у первого не встанет флаг */
export async function battle(ps, f, o = {}) { const s = f => !!(window.__net.quest.flags[f] || window.__net.legends.flags[f]); const r = await Promise.all(ps.map(p => fight(p, s, { ...o, arg: f }))); log('бой', f, `${r[0]} с`); for (const p of ps) await flagIs(p, f); }
/** Сколько чего у каждого — и проверка, что награда пришла каждому */
export async function reward(ps, want, act) {
  const ids = Object.keys(want), was = await Promise.all(ps.map(p => Promise.all(ids.map(i => inv(p, i))))); await act(); await wait(900);
  for (let k = 0; k < ps.length; k++) for (let i = 0; i < ids.length; i++) { const d = await inv(ps[k], ids[i]) - was[k][i]; if (d !== want[ids[i]]) errors.push(`${who(ps[k])}: награда ${ids[i]} ${d}, ждали ${want[ids[i]]}`); } log('награда каждому', JSON.stringify(want));
}
/** Награда каждому без заранее известного числа: опыт обоим, и у обоих поровну денег, если платят всем (even) */
export async function paid(ps, act, { even = true } = {}) {
  const ids = ['caps', 'zavtra_chip'], get = p => p.evaluate(ids => ({ xp: window.__net.self?.xp ?? 0, ...Object.fromEntries(ids.map(i => [i, window.__net.inv.items[i] ?? 0])) }), ids), was = await Promise.all(ps.map(get)); await act(); await wait(1200);
  const now = await Promise.all(ps.map(get)), d = now.map((n, i) => Object.fromEntries(Object.keys(n).map(k => [k, n[k] - was[i][k]]))); log('получили', d.map((x, i) => `${who(ps[i])} ${JSON.stringify(x)}`).join('; '));
  d.forEach((x, i) => { if (!(x.xp > 0)) errors.push(`${who(ps[i])}: за дело нет опыта`); }); if (even) for (const k of ids) if (d.some(x => x[k] !== d[0][k])) errors.push(`награда разная: ${k} ${d.map(x => x[k]).join(' и ')}`);
}
/** Журнал у каждого: дело есть (и закрыто, если done) */
export async function journal(ps, id, done) { for (const p of ps) { const q = await p.evaluate(id => { const q = window.__quests().find(q => q.id === id); return q && { step: q.step, goal: q.goal, done: !!q.done, at: q.at.length }; }, id); if (!q) errors.push(`${who(p)}: в журнале нет дела ${id}`); else if (done !== undefined && q.done !== done) errors.push(`${who(p)}: дело ${id} ${q.done ? 'закрыто' : 'открыто'}, шаг ${q.step} «${q.goal}»`); } }
export const each = (ps, f) => Promise.all(ps.map(f));
/** Обернуть прогон: ошибка — состояние обоих и кадры */
export async function run(title, f) {
  try { await f(); log(title, 'пройдено'); } catch (e) {
    log('СБОЙ', String(e?.stack || e).split('\n').slice(0, 4).join(' ')); errors.push(e.message);
    for (const p of pages) { log(who(p), JSON.stringify(await p.evaluate(() => { const n = window.__net; return { x: +n.me.x.toFixed(1), z: +n.me.z.toFixed(1), y: +n.me.y.toFixed(1), цель: window.__hud?.goal().id, под_рукой: window.__hud?.near(), узел: n.dlg.node, экран: [...document.querySelectorAll('.flash,.prompt,.subs div')].map(x => x.textContent).join(' | ').slice(0, 300) }; }).catch(() => null))); await shot(p, `sboy-${who(p)}`).catch(() => {}); }
  }
  if (notes.length) console.log(`Находок: ${notes.length}\n` + notes.join('\n')); if (shots) for (const e of errors) appendFileSync(`${shots}/log.txt`, `ОШИБКА ${e}\n`); await end(title);
}
