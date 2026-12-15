import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY_ACTIONS, defaultBinds, cleanBinds, rebind, remapTable, remapCode, keyLabel } from './keymap.ts';

test('клавиши: по умолчанию ничего не переводится', () => {
  const t = remapTable(defaultBinds());
  assert.equal(t.size, 0);
  assert.equal(remapCode(t, 'KeyE'), 'KeyE');
  assert.equal(remapCode(t, 'KeyL'), 'KeyL');
  assert.equal(new Set(KEY_ACTIONS.map(a => a.code)).size, KEY_ACTIONS.length, 'у действий по умолчанию нет повторов');
});

test('клавиши: занятая клавиша меняется местами, переехавшая перестаёт работать', () => {
  // пинок на E: «действие» уходит на F
  let r = rebind(defaultBinds(), 'kick', 'KeyE');
  assert.equal(r.swapped, 'use');
  assert.equal(r.binds.kick, 'KeyE'); assert.equal(r.binds.use, 'KeyF');
  let t = remapTable(r.binds);
  assert.equal(remapCode(t, 'KeyE'), 'KeyF', 'нажали E — игра видит пинок');
  assert.equal(remapCode(t, 'KeyF'), 'KeyE', 'нажали F — игра видит действие');
  // граната на свободную J: G больше ничего не делает
  r = rebind(defaultBinds(), 'nade', 'KeyL');
  assert.equal(r.swapped, null);
  t = remapTable(r.binds);
  assert.equal(remapCode(t, 'KeyL'), 'KeyG');
  assert.equal(remapCode(t, 'KeyG'), '');
  assert.equal(remapCode(t, 'KeyW'), 'KeyW');
});

test('клавиши: Esc и цифры не отдаются, испорченные настройки чинятся', () => {
  assert.equal(rebind(defaultBinds(), 'use', 'Escape').binds.use, 'KeyE');
  assert.equal(rebind(defaultBinds(), 'use', 'Digit3').binds.use, 'KeyE');
  assert.deepEqual(cleanBinds(null), defaultBinds());
  assert.deepEqual(cleanBinds({ use: 'KeyF', kick: 'KeyF' }), defaultBinds(), 'две функции на одной клавише — сброс');
  const b = cleanBinds({ use: 'KeyF' }); assert.equal(b.use, 'KeyF'); assert.equal(b.kick, 'KeyE', 'новое действие не сбрасывает выбор игрока, а берёт свободную клавишу');
  assert.equal(new Set(Object.values(b)).size, KEY_ACTIONS.length);
  assert.equal(cleanBinds({ use: 'KeyL', bogus: 'KeyK' }).use, 'KeyL');
  assert.equal(cleanBinds({ use: 42 }).use, 'KeyE');
});

test('клавиши: подписи', () => {
  assert.equal(keyLabel('KeyE'), 'E'); assert.equal(keyLabel('Digit4'), '4'); assert.equal(keyLabel('Space'), 'Пробел');
  assert.equal(keyLabel('ShiftLeft'), 'Shift'); assert.equal(keyLabel('Numpad5'), 'Num 5'); assert.equal(keyLabel(''), '—');
});
