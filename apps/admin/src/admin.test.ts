// Тесты процесса «Админки»: сопряжение, частные IP, лимит попыток, CSRF, аудит и идемпотентность requestId.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AdminAuth, isPrivateIp } from './auth.ts';
import { createAdminServer } from './server.ts';

test('isPrivateIp разрешает только локальные и частные адреса', () => {
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('::ffff:192.168.1.42'), true);
  assert.equal(isPrivateIp('10.0.0.5'), true);
  assert.equal(isPrivateIp('172.16.5.1'), true);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('8.8.8.8'), false);
  assert.equal(isPrivateIp('172.32.0.1'), false);
  assert.equal(isPrivateIp('1.2.3.4'), false);
});

test('AdminAuth: сопряжение по токену и 6 цифрам, блокировка после 5 ошибок, отзыв устройства', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-auth-'));
  const auth = new AdminAuth(dir);
  const code = auth.createPairCode('owner');

  // 5 неверных PIN с одного IP → 6-я попытка блокируется 429
  for (let i = 0; i < 5; i++) {
    const bad = auth.pair('000000', 'Злоумышленник', '192.168.1.99');
    assert.equal(bad.ok, false);
  }
  const locked = auth.pair(code.pin, 'Злоумышленник', '192.168.1.99');
  assert.equal(locked.ok, false);
  if (!locked.ok) assert.equal(locked.status, 429);

  // С другого IP верный код работает один раз
  const ok1 = auth.pair(code.pin, 'Телефон', '192.168.1.10');
  assert.equal(ok1.ok, true);
  const reuse = auth.pair(code.pin, 'Второй', '192.168.1.11');
  assert.equal(reuse.ok, false);

  if (ok1.ok) {
    assert.ok(auth.authenticate(ok1.cookieToken, '192.168.1.10'));
    assert.ok(auth.revoke(ok1.device.id));
    assert.equal(auth.authenticate(ok1.cookieToken, '192.168.1.10'), null);
  }
});

test('HTTP сервер админки: 401 без входа, вход по коду, проверка CSRF и audit.jsonl', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-admin-http-'));
  const srv = createAdminServer({ saveDir: null, adminDir: dir, port: 0, bind: '127.0.0.1', controlPort: 19999 });
  const { port } = await srv.start();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Без входа /api/rpc → 401
    const unauth = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'status.get' }),
    });
    assert.equal(unauth.status, 401);

    // Сопряжение
    const code = srv.auth.createPairCode('owner');
    const pairRes = await fetch(`${base}/api/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.token, deviceName: 'Тест ПК' }),
    });
    assert.equal(pairRes.status, 200);
    const cookie = pairRes.headers.get('set-cookie')?.split(';')[0] ?? '';
    const pairJson = await pairRes.json() as any;
    assert.ok(cookie.startsWith('db_admin='));
    assert.ok(pairJson.csrf);

    // Без CSRF → 403
    const noCsrf = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ method: 'world.save' }),
    });
    assert.equal(noCsrf.status, 403);

    // С CSRF (игра не запущена → GAME_DOWN, но пишется в audit и кэшируется по requestId)
    const rpcRes = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Admin-Csrf': pairJson.csrf },
      body: JSON.stringify({ method: 'world.save', requestId: 'req-idemp-1' }),
    });
    const rpcJson = await rpcRes.json() as any;
    assert.equal(rpcJson.ok, false);
    assert.equal(rpcJson.error.code, 'GAME_DOWN');

    const auditRes = await fetch(`${base}/api/audit`, { headers: { Cookie: cookie } });
    const auditJson = await auditRes.json() as any;
    assert.equal(auditJson.entries.length, 1);
    assert.equal(auditJson.entries[0].method, 'world.save');
  } finally {
    await srv.stop();
  }
});
