// Картинка не должна зависеть от поворота камеры (STYLE.md §4, журнал «Полосы на экране…»). Здесь — то, что ловится без видеокарты;
// настоящий замер на экране — npm run check:look.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import './style/fog.ts';

const SRC = fileURLToPath(new URL('.', import.meta.url));
const read = (f: string) => readFileSync(SRC + f, 'utf8');

describe('картинка не зависит от поворота камеры', () => {
  it('мягкие тени — без экранного шума three (версия three сменила шейдер → обновить style/shadow.ts)', () => {
    const s = THREE.ShaderChunk.shadowmap_pars_fragment;
    assert.ok(s.includes('smWx'), 'шатёр 5×5 из style/shadow.ts не встал в шейдер');
    const pcf = s.slice(s.indexOf('float getShadow( sampler2DShadow'), s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )'));
    assert.ok(!pcf.includes('gl_FragCoord'), 'тень солнца снова зависит от пикселя экрана');
  });
  it('туман — по расстоянию, а не по глубине кадра', () => {
    assert.match(THREE.ShaderChunk.fog_fragment, /smoothstep\( fogNear, fogFar, length\( vFogWorld - cameraPosition \) \)/);
  });
  it('шейдеры игры не читают координату пикселя', () => {
    const all = (readdirSync(SRC, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'));
    const bad = all.filter(f => read(f).split('\n').some(l => l.includes('gl_FragCoord') && !l.trimStart().startsWith('//')));
    assert.deepEqual(bad, []);
  });
  it('поверх мира нет полос кинескопа', () => assert.ok(!/\.hud::after\s*\{/.test(read('style.css'))));
});
