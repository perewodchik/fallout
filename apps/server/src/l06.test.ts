// L06 «Семенной Ковчег»: колодец Сухого Ключа, Бабка Зоя, разводка питания, батареи, подсолнухи Ксюши и рост по дням; продажа Синдикату.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';
import { L06_ARK, GARDEN_SPOTS } from '../../../packages/shared/src/legends/growth.ts';

function ark() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'), a = r.legends.p46.ark;
  const say = (m: any) => r.legends.on(p, m);
  const days = (n: number) => { r.worldDay += n; r.legends.step(r.worldDay, r.worldTime); };
  return { r, p, a, say, days };
}
/** Вниз, Зоя, разводка: лишнее выключить, залы по порядку */
function saveFridges(r: any, p: any, a: any, say: (m: any) => void) {
  say({ do: 'ark_descend' });
  say({ do: 'ark_calm_zoya' });
  assert.equal(a.state.zoyaCalm, false, 'без Красноречия и плёнки Зоя не верит');
  p.profile.up = { 'Красноречие': 20 };
  say({ do: 'ark_calm_zoya' }); assert.equal(a.state.zoyaCalm, true);
  say({ do: 'ark_start_power' });
  const pw = r.legends.power;
  assert.equal(pw.toggle(p, 'ark_hall_2'), false, 'порядок залов важен');
  for (const n of ['ark_old_heater', 'ark_floodlight', 'ark_hall_1', 'ark_hall_2', 'ark_hall_3', 'ark_hall_4']) pw.toggle(p, n);
  assert.equal(a.state.powerStabilized, true, 'холодильники спасены');
  assert.ok(r.legends.tapes.found.includes(L06_ARK.ksushaTapeId), 'плёнка Ксюши в коллекции');
  assert.equal(p.inv.ark_calendar, 1, 'Зоя отдала календарь — доказательство для «Витязя»');
}

test('L06: колодец, Зоя, питание, батареи, подсолнухи — Ковчег жив, клумба цветёт через дни', () => {
  const { r, p, a, say, days } = ark();
  p.inv.caps = 50;
  for (let i = 0; i < L06_ARK.wellCapsNeeded; i++) say({ do: 'ark_well_coin' });
  assert.equal(a.state.discovered, true); assert.equal(r.legends.get('ark_discovered'), true);
  saveFridges(r, p, a, say);
  say({ do: 'ark_fuel', method: 'batteries' });
  assert.equal(a.state.permanentPower, 'none', 'без батарей не выйдет');
  p.inv.elec = 3; say({ do: 'ark_fuel', method: 'batteries' });
  assert.equal(r.legends.get('ark_power_permanent'), 'batteries'); assert.equal(p.inv.elec ?? 0, 0);
  const spot = GARDEN_SPOTS[0];
  say({ do: 'ark_plant', spotId: spot.id, species: 'sunflower_ksusha' });
  assert.equal(r.legends.get('ark_alive'), true); assert.equal(r.legends.get('ark_choice'), 'keep_alive');
  say({ do: 'ark_water', plotId: a.state.plots[0].id });
  days(11);
  assert.equal(a.plotsView()[0].stage, 3, 'подсолнухи зацвели');
  say({ do: 'ark_choice', choice: 'tell_agafya' });
  assert.equal(r.legends.get('ark_agafya_kin'), true);
  say({ do: 'ark_choice', choice: 'sell_syndicate' });
  assert.equal(r.legends.get('ark_alive'), true, 'живой Ковчег уже не продать');
});

test('L06: семена проданы Синдикату — крышки, Ковчег мёртв, сажать нечего', () => {
  const { r, p, a, say } = ark();
  saveFridges(r, p, a, say);
  const caps = p.inv.caps ?? 0;
  say({ do: 'ark_choice', choice: 'sell_syndicate' });
  assert.equal((p.inv.caps ?? 0) - caps, L06_ARK.sellSyndicateCaps);
  assert.equal(r.legends.get('ark_alive'), false);
  say({ do: 'ark_plant', spotId: GARDEN_SPOTS[0].id, species: 'sunflower_ksusha' });
  assert.equal(a.state.plots.length, 0);
});
