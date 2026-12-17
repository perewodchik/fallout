import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createBug, ensureBugsFile, listBugs, toggleBug } from './Bugs.ts';

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('баг-трекер: создаёт BUGS.md с инструкцией, сохраняет скриншот и описание, переключает чекбокс', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-bugs-'));
  try {
    const file = ensureBugsFile(dir);
    const initial = readFileSync(file, 'utf8');
    assert.match(initial, /Инструкция для агента/);
    assert.match(initial, /обязательно удали/);

    const first = createBug({
      text: 'Ящик висит в воздухе\nу входа в зал',
      screenshot: TINY_PNG,
      meta: { screen: 'game', x: 12.34, y: 0, z: -5.67, weapon: 'pistol10' },
    }, dir);

    assert.equal(first.id, '001');
    assert.equal(first.fixed, false);
    assert.equal(first.hasReport, true);
    assert.equal(first.hasScreenshot, true);
    assert.ok(existsSync(join(dir, 'reports', 'bug-001.png')));
    assert.ok(existsSync(join(dir, 'reports', 'bug-001.md')));

    const reportText = readFileSync(join(dir, 'reports', 'bug-001.md'), 'utf8');
    assert.match(reportText, /# Баг #001/);
    assert.match(reportText, /Ящик висит в воздухе/);
    assert.match(reportText, /x=12\.34, y=0\.00, z=-5\.67/);
    assert.match(reportText, /!\[Скриншот бага #001\]\(bug-001\.png\)/);

    const list1 = listBugs(dir);
    assert.equal(list1.length, 1);
    assert.equal(list1[0].fixed, false);

    const toggled = toggleBug('001', true, dir);
    assert.equal(toggled?.fixed, true);
    const mdAfterToggle = readFileSync(file, 'utf8');
    assert.match(mdAfterToggle, /- \[x\] \*\*#001\*\*/);

    const second = createBug({ text: 'Второй баг без скриншота' }, dir);
    assert.equal(second.id, '002');
    assert.equal(second.hasScreenshot, false);
    assert.equal(second.screenshotCount, 0);

    const third = createBug({ text: 'Баг с двумя скринами', screenshots: [TINY_PNG, TINY_PNG] }, dir);
    assert.equal(third.id, '003');
    assert.equal(third.screenshotCount, 2);
    assert.ok(existsSync(join(dir, 'reports', 'bug-003.png')));
    assert.ok(existsSync(join(dir, 'reports', 'bug-003-2.png')));
    assert.equal(listBugs(dir).length, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
