// Шоу «Счастливый билет»: билет Пыля, проверка штрихкода, все раунды эфира до призов и возврат студии в ожидание.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, S, SHOW_SCHEDULE } from '@db/shared';

function studio() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.worldTime = 21 * 60;
  const p = r.players.get('A'), sh = r.legends.show;
  return { r, p, sh, say: (m: any) => sh.on(p, m) };
}

test('Шоу: поддельный билет ведущий распознаёт и выгоняет', () => {
  const { p, sh, say } = studio();
  p.inv.lucky_ticket = 0; p.inv.lucky_ticket_fake = 1;
  say({ do: 'join' });
  assert.equal(sh.phase, 'idle'); assert.equal(p.inv.lucky_ticket_fake ?? 0, 0, 'подделку забрали');
});

test('Шоу: настоящий билет — эфир проходит все раунды, участник получает значок, студия снова ждёт', () => {
  const { r, p, sh, say } = studio();
  p.inv.caps = 500; p.inv.lucky_ticket = 1;
  say({ do: 'join' });
  assert.equal(sh.phase, 'lobby'); assert.equal(p.inv.lucky_ticket ?? 0, 0, 'билет сдан');
  say({ do: 'start_now' });
  const seen = new Set<string>([sh.phase]);
  for (let i = 0; i < 20000 && sh.phase !== 'prizes'; i++) {
    if (sh.phase === 'r1') say({ do: 'r1_answer', choice: i % 3 });
    if (sh.phase === 'r2') { say({ do: 'r2_move' }); say({ do: 'r2_deliver' }); }
    if (sh.phase === 'r3') say({ do: 'r3_spin', holdSec: 1.5 });
    if (sh.phase === 'final_pick') say({ do: 'r4_pick', door: 1 });
    if (sh.phase === 'final_switch') say({ do: 'r4_decide', switchDoor: true });
    sh.update(0.25); seen.add(sh.phase);
  }
  assert.equal(sh.phase, 'prizes', `дошли до призов, фазы: ${[...seen].join(' → ')}`);
  for (const ph of ['r1', 'r2', 'r3']) assert.ok(seen.has(ph), `раунд ${ph} был`);
  assert.equal(p.inv.show_badge, 1, 'значок участника');
  say({ do: 'finish_prizes' });
  assert.equal(sh.phase, 'idle');
  assert.ok(sh.participants.length === 0, 'список участников очищен');
  void r; void SHOW_SCHEDULE;
});

test('Шоу: в тихий час Сестры Мирры запись закрыта', () => {
  const { r, p, sh, say } = studio();
  r.worldTime = 12 * 60;
  p.inv.lucky_ticket = 1;
  say({ do: 'join' });
  assert.equal(sh.phase, 'idle'); assert.equal(p.inv.lucky_ticket, 1, 'билет остался у игрока');
});
