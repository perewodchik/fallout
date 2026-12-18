// L05 «Последний патруль»: отзыв «Витязю», патруль с уводом людей, три доказательства из других заданий, решение; бой при трёх ошибках.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, ES, S, VITYAZ_ENCOUNTERS, VITYAZ_PASSWORDS, VITYAZ_PROOFS } from '@db/shared';

function patrol() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  const p = r.players.get('A'), m = r.legends.mednogorsk;
  return { r, p, m, say: (msg: any) => m.on(p, msg) };
}

test('L05: отзыв, патруль без жертв, доказательства, «Витязь» охраняет Изделие', () => {
  const { r, p, m, say } = patrol();
  say({ do: 'l05_decide', outcome: 'sold_order' });
  assert.equal(r.legends.get('vityaz_outcome') ?? null, null, 'продать броню, не дойдя до Изделия, нельзя');
  say({ do: 'l05_approach' }); say({ do: 'l05_pass', text: VITYAZ_PASSWORDS[0].accepted[0] });
  assert.equal(m.l05Stage, 'patrol');
  for (let i = 0; i < 40000 && m.l05Stage === 'patrol'; i++) {
    for (const e of VITYAZ_ENCOUNTERS) if (!m.l05Cleared.has(e.id)) say({ do: 'l05_clear_encounter', id: e.id });
    m.update(0.1);
  }
  assert.equal(m.l05Stage, 'izdelie', 'броня дошла');
  assert.equal(m.l05Innocents, 0);
  assert.equal(p.inv.mirra_testimony, 1, 'Мирра вышла к броне');
  say({ do: 'l05_show_proof', proofId: 'newspaper_2077' });
  assert.equal(m.l05Proofs.size, 0, 'газеты в рюкзаке нет — показать нечего');
  p.inv.newspaper_2077 = 1; p.inv.ark_calendar = 1;
  for (const pr of VITYAZ_PROOFS) say({ do: 'l05_show_proof', proofId: pr.id });
  assert.equal(m.l05Proofs.size, 3);
  say({ do: 'l05_decide', outcome: 'guard_izdelie' });
  assert.equal(r.legends.get('vityaz_outcome'), 'guard_izdelie'); assert.equal(r.legends.get('izdelie_guarded'), true);
  assert.equal(p.inv.maya_photo, 1);
});

test('L05: три неверных отзыва — бой; разбитая броня закрывает задание', () => {
  const { r, m, say } = patrol();
  say({ do: 'l05_approach' });
  for (let i = 0; i < 3; i++) say({ do: 'l05_pass', text: 'не помню' });
  assert.equal(m.l05Stage, 'hostile');
  const armor = r.enemies.find((e: any) => e.tag === 'l05_vityaz_hostile');
  assert.ok(armor, 'броня открыла огонь');
  armor.state = ES.Dead; armor.hp = 0; m.update(0.1);
  assert.equal(r.legends.get('vityaz_outcome'), 'destroyed');
});

test('L05: газета приходит с первым довоенным письмом', () => {
  const { r, p } = patrol();
  const mail = r.legends.p46.mail;
  mail.on(p, { do: 'mail_open' });
  const pw = mail.state.bag.find((b: any) => b.kind === 'prewar');
  const letter = r.legends.p46.mail.view('A').bagDetails.find((b: any) => b.entry.id === pw.id);
  p.s.x = letter.x; p.s.z = letter.z; mail.on(p, { do: 'mail_deliver', letterId: pw.id });
  assert.equal(p.inv.newspaper_2077, 1);
});
