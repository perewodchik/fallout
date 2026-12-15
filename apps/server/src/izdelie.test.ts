// Тесты M6.5 П1: Посёлок «Изделие», распорядок жителей, тихий час в полдень, запрет трогать бомбу, вечерний звон, покаяние.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import {
  DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, WORLD, INTERACT, IZDELIE,
  wantedFlag, placeAt, pathStep, shove, dwellerPosAt, DWELLERS, radResist,
} from '@db/shared';

function mkRoom() {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]);
  r.setSimulationInterval = () => {};
  r.setPatchRate = () => {};
  r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  r.onCreate();
  const join = (id: string, profile: any = DEFAULT_PROFILE) =>
    r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };

test('П1 Изделие: посёлок достижим по тропе, жители ходят по распорядку', () => {
  assert.equal(placeAt(IZDELIE.cx, IZDELIE.cz)?.id, 'izdelie');
  // Путь от восточной дороги через ворота-вагоны к бомбе и в бар «Последний звонок»
  for (const to of [[750, -13.5], [728, 4], [728, -18], [772, 4]] as [number, number][]) {
    let [x, z] = [610, 44], steps = 0;
    while (Math.hypot(x - to[0], z - to[1]) > 1.5 && steps++ < 1800) {
      const [wx, wz] = pathStep(x, z, to[0], to[1]);
      const d = Math.hypot(wx - x, wz - z) || 1, k = Math.min(1, 0.4 / d);
      const n = { x, z }; shove(n, (wx - x) * k, (wz - z) * k, WORLD.boxes, 0.35);
      x = n.x; z = n.z;
    }
    assert.ok(steps < 1800, `дошли до ${to}, застряли у ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  // Распорядок: Мирра днём в часовне, в 20:00 — у колокола; Лаптев вечером — у бара
  const mirra = DWELLERS.find(d => d.id === 'mirra')!;
  const laptev = DWELLERS.find(d => d.id === 'laptev')!;
  const mDay = dwellerPosAt(mirra, 10 * 60), mEve = dwellerPosAt(mirra, 20 * 60);
  assert.ok(Math.hypot(mEve.x - mDay.x, mEve.z - mDay.z) > 5, 'Мирра выходит к вечернему колоколу');
  const lDay = dwellerPosAt(laptev, 10 * 60), lEve = dwellerPosAt(laptev, 20 * 60);
  assert.ok(Math.hypot(lEve.x - lDay.x, lEve.z - lDay.z) > 20, 'Лаптев вечером переходит к бару');
});

test('П1 Изделие: выстрел во время «тихого часа» (сирена в полдень) даёт розыск', () => {
  const { r, join } = mkRoom(); join('A');
  const a = r.players.get('A');
  a.inv.pistol10 = 1; a.inv.ammo10 = 24; a.weapon = 'pistol10'; a.ammo = 12;
  put(a, 750, 2);
  assert.ok(!r.mission.flags[wantedFlag('izdelie')]);
  r.routine.startSiren(60);
  r.fire('A', { seq: 1, o: [750, 1.6, 2], d: [0, 0, -1], vt: r.now(), w: 'pistol10' });
  assert.ok(r.mission.flags[wantedFlag('izdelie')], 'выстрел под сирену в Изделии вызывает розыск');
});

test('П1 Изделие: прикосновение к бомбе без допуска (1-й раз предупреждение, 2-й — розыск) и покаяние у Мирры', () => {
  const { r, join } = mkRoom(); join('A');
  const m = r.mission, a = r.players.get('A');
  const bomb = INTERACT.find(i => i.id === 'bomb_izdelie')!;
  put(a, bomb.x, bomb.z);
  m.startUse(a, 'bomb_izdelie'); run(r, 2);
  assert.ok(!m.flags[wantedFlag('izdelie')], 'первое прикосновение — предупреждение');
  m.startUse(a, 'bomb_izdelie'); run(r, 2);
  assert.ok(m.flags[wantedFlag('izdelie')], 'второе прикосновение — розыск');

  // Покаяние у Сестры Мирры (40 крышек) снимает розыск
  a.inv.caps = 100;
  const mirraTalk = INTERACT.find(i => i.id === 'talk_mirra')!;
  put(a, mirraTalk.x, mirraTalk.z);
  m.startUse(a, 'talk_mirra'); run(r, 0.1);
  m.choose(a, 2); // «Мы оступились…»
  m.choose(a, 0); // «[Пожертвовать 40 крышек]»
  run(r, 5);
  assert.ok(!m.flags[wantedFlag('izdelie')], 'покаяние у Мирры сняло розыск');
  assert.equal(a.inv.caps, 60);
});

test('П1 Изделие: вечерний звон вдвоём в 20:00 даёт обоим Ленту Тишины (+10% защиты от радиации)', () => {
  const { r, join } = mkRoom(); join('A'); join('B');
  const m = r.mission, a = r.players.get('A'), b = r.players.get('B');
  const bell = INTERACT.find(i => i.id === 'iz_bell')!;
  r.setWorldTime(20 * 60, 1);
  put(a, bell.x, bell.z); put(b, bell.x + 0.5, bell.z);
  m.startUse(a, 'iz_bell'); m.startUse(b, 'iz_bell'); run(r, 2);
  assert.equal(a.inv.silence_ribbon, 1);
  assert.equal(b.inv.silence_ribbon, 1);
  assert.ok(radResist(a.profile, { ribbon: true }) > radResist(a.profile, { ribbon: false }));
});
