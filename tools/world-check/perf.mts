// Кто съедает кадр: строим сцену клиента без браузера, ставим игрока в точку и считаем, что рисуется в круге тумана
// (как cull.ts: дальше fog.far и мельче пары пикселей — не рисуется). Треугольники и вызовы отрисовки — по компонентам (файл:строка).
// Запуск: npm run check:perf [-- --at x,z] [--top N]. Направление взгляда не учитывается: это верхняя оценка, кадр — примерно её треть.
import './env.mjs';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

// путь с диска, а не URL.pathname: на Windows тот давал «/C:/…», и vite не находил ни корень, ни пакеты
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)).replace(/\\/g, '/');
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const TOP = Number(arg('--top') ?? 25), FOG_OUT = 520, SMALL = Number(arg('--small') ?? 0.12);
const SPOTS: [string, number, number, number?][] = arg('--at') ? [['точка', ...arg('--at')!.split(',').map(Number)] as [string, number, number]]
  : [['Убежище, коридор', 0, 16.7, 48], ['Солнечные Холмы', 461, 96], ['Сухой Ключ', 330, 554], ['Гора Мусора', 1330, 60], ['Врата «Прогресса»', 1446, 350], ['Медногорск', 960, 40], ['Плато', 2400, 0]];

// модели и текстуры отдаём с диска (в браузере их отдаёт vite): иначе в счёт не попадут дома, мебель и люди
const PUB = here('../../apps/client/public');
globalThis.fetch = (async (input: any) => {
  const u = new URL(typeof input === 'string' ? input : input.url, 'http://localhost'), f = PUB + decodeURIComponent(u.pathname);
  return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 });
}) as typeof fetch;
const vite = await createServer({
  root: here('../../apps/client/'), configFile: false, logLevel: 'silent',
  server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom',
  ssr: { noExternal: ['@db/shared', /^@react-three\//], resolve: { conditions: ['module', 'import'] } },
  resolve: { alias: [{ find: 'detect-gpu', replacement: here('./stub-detect-gpu.mjs') }, { find: 'react/jsx-dev-runtime', replacement: here('./jsx-src.mjs') }, { find: /^@react-three\/drei$/, replacement: here('./drei-shim.mjs') }] },
  esbuild: { jsx: 'automatic', jsxDev: true }, plugins: [],
});
const out = console.log; console.error = console.warn = console.log = () => {};
const R = await vite.ssrLoadModule('@react-three/test-renderer');
const React = await import('react');
const THREE = await import('three');
const { Level } = await vite.ssrLoadModule('/src/Level.tsx');
const { Plateau } = await vite.ssrLoadModule('/src/Plateau.tsx');
const { net } = await vite.ssrLoadModule('/src/net.ts');
const shared = await vite.ssrLoadModule('@db/shared');
// --geo: что внутри сборок Build — по типу фигуры и её параметрам (сколько треугольников даёт каждая)
const GEO = process.argv.includes('--geo'), tally = new Map<string, { n: number; tris: number }>();
if (GEO) { const { Build } = await vite.ssrLoadModule('/src/Vault.tsx'), { adaptSegments } = await vite.ssrLoadModule('/src/geoDetail.ts'), add0 = Build.prototype.add;
  Build.prototype.add = function (mat: string, g0: any, ...rest: any[]) {
    const p = g0.parameters, pr = p ? Object.entries(p).filter(([, v]) => typeof v === 'number' && Number.isInteger(v) && (v as number) > 2).map(([k, v]) => `${k}=${v}`).join(',') : '';
    const rad = p ? (p.radius ?? Math.max(p.radiusTop ?? 0, p.radiusBottom ?? 0)) : 0, bucket = rad ? ` r${rad < 0.1 ? '<0.1' : rad < 0.3 ? '<0.3' : rad < 1 ? '<1' : '≥1'}` : '';
    const g = adaptSegments(g0), t = (g.index ? g.index.count : g.attributes.position.count) / 3;   // уже после упрощения: сколько реально уходит в сборку
    const k = `${g0.type}${pr ? ' ' + pr : ''}${bucket}`, e = tally.get(k) ?? { n: 0, tris: 0 }; e.n++; e.tris += t; tally.set(k, e); return add0.call(this, mat, g, ...rest); }; }
const r = await R.default.create(React.createElement(Level));
net.me.x = 2400; net.me.z = 0;
const rp = await R.default.create(React.createElement(Plateau));
await R.default.act(async () => { await rp.advanceFrames(2, 0.016); });
// дать догрузиться моделям (GLTF приходят асинхронно)
for (let i = 0; i < 20; i++) await R.default.act(async () => { await new Promise(res => setTimeout(res, 150)); await r.advanceFrames(1, 0.016); });

// общие сборщики (Static, кит плато) — не источник: показываем, кто их позвал
// строку Static ищем в самом файле: вписанный номер устарел после первой же правки, и вся статика мира слилась в одну строку отчёта
const staticAt = (() => { const L = readFileSync(here('../../apps/client/src/Vault.tsx'), 'utf8').split('\n'), i = L.findIndex(l => l.startsWith('export function Static')); return L.findIndex((l, k) => k > i && l.includes('<primitive')) + 1; })();
const LIB = { test: (q: string) => q === `Vault.tsx:${staticAt}` || /^PlateauKit\.tsx:\d+$/.test(q) };
const srcOf = (o: any) => { let lib = ''; for (let p = o; p; p = p.parent) if (p.__src) { if (LIB.test(p.__src)) { lib ||= p.__src; continue; } return lib ? `${p.__src} (через ${lib.replace(/:.*/, '')})` : p.__src; } return lib || '(без источника)'; };
const shown = (o: any) => { for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; };
const glows = (m: any) => [].concat(m).some((q: any) => q?.emissive && q.emissive.r + q.emissive.g + q.emissive.b > 0.2 && q.emissiveIntensity > 0.3);
const sph = new THREE.Sphere(), mtx = new THREE.Matrix4();
const lines: string[] = ['# Что рисуется в кадре', '', `Сцена клиента без браузера; в круге тумана (${FOG_OUT} м на поверхности, 48 м под землёй), мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: \`npm run check:perf\`.`, ''];
const fmt = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(2) + ' млн' : n >= 1e3 ? Math.round(n / 1e3) + ' тыс' : String(n);
for (const [name, x, z, fogAt] of SPOTS) {
  const FOG = fogAt ?? FOG_OUT;
  net.me.x = x; net.me.z = z; const y0 = shared.terrainAt(x, z) + 1.6;
  await R.default.act(async () => { await r.advanceFrames(1, 0.3); await rp.advanceFrames(1, 0.3); });   // 0.3 с — чтобы прошли раскладки по дальности (LOD остовов и т. п.)
  const by = new Map<string, { tris: number; draws: number; shadow: number; meshes: number; shTris?: number }>(); let tris = 0, draws = 0, shadow = 0, sh46 = 0, shTris = 0, shSmall = 0, shSmallTris = 0;
  for (const top of [r.scene.instance, rp.scene.instance]) { top.updateMatrixWorld(true); top.traverse((o: any) => {
    if (!o.isMesh || !o.geometry || !shown(o)) return;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (!mat || mat.visible === false) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere || !isFinite(g.boundingSphere.radius)) return;
    o.userData.trim?.(new THREE.Vector3(x, y0, z));
    const per = Math.min(g.index ? g.index.count : g.attributes.position?.count ?? 0, g.drawRange.count) / 3, glow = glows(o.material);
    const see = (mw: any) => { sph.copy(g.boundingSphere).applyMatrix4(mw); const d = Math.max(0, Math.hypot(sph.center.x - x, sph.center.y - y0, sph.center.z - z) - sph.radius), big = glow ? sph.radius * 4 : sph.radius;
      return d < FOG && !(d > 1 && big < d * (0.006 + 0.014 * Math.min(1, d / FOG) ** 2)); };
    let n = 0;
    if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mtx); if (see(mtx.premultiply(o.matrixWorld))) n++; } if (!n) return; }
    else if (!see(o.matrixWorld)) return; else n = 1;
    const groups = Array.isArray(o.material) ? Math.max(1, g.groups?.length ?? 0) : 1, t = per * n, s = srcOf(o), e = by.get(s) ?? { tris: 0, draws: 0, shadow: 0, meshes: 0 };
    // проход тени солнца (Game.tsx SunFollow): квадрат ±46 м вокруг игрока; мелочь (радиус < SMALL) считаем отдельно
    if (o.castShadow) { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); sph.copy(o.boundingSphere).applyMatrix4(o.matrixWorld); } else sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); const ws = o.isInstancedMesh ? 1 : sph.radius;
      if ((Math.abs(sph.center.x - x) < 46 + sph.radius && Math.abs(sph.center.z - z) < 46 + sph.radius)) { sh46 += groups; shTris += t; e.shTris = (e.shTris ?? 0) + t; if (!o.isInstancedMesh && !o.isSkinnedMesh && ws < SMALL) { shSmall += groups; shSmallTris += t; } } }
    e.tris += t; e.draws += groups; e.meshes++; if (o.castShadow) { e.shadow += groups; shadow += groups; } tris += t; draws += groups; by.set(s, e);
  }); }
  const rows = [...by.entries()];
  lines.push(`## ${name} (${x}, ${z})`, '', `Всего: **${fmt(tris)} треугольников**, **${draws} вызовов** отрисовки (+${shadow} в тени солнца, если тень у всех).`, '',
    `Проход тени солнца (±46 м): **${sh46} вызовов**, ${fmt(shTris)} треугольников; из них мелочь радиусом < ${SMALL} м — ${shSmall} вызовов, ${fmt(shSmallTris)} треуг.`, '',
    '| Компонент | Треугольники | Вызовы | Сеток |', '|---|---:|---:|---:|',
    ...rows.sort((a, b) => b[1].tris - a[1].tris).slice(0, TOP).map(([s, e]) => `| ${s} | ${fmt(e.tris)} | ${e.draws} | ${e.meshes} |`), '',
    'Больше всего треугольников в тени солнца:', '', '| Компонент | Треугольники в тени |', '|---|---:|',
    ...rows.filter(([, e]) => (e as any).shTris).sort((a, b) => (b[1] as any).shTris - (a[1] as any).shTris).slice(0, 10).map(([s, e]) => `| ${s} | ${fmt((e as any).shTris)} |`), '',
    'Больше всего вызовов:', '', '| Компонент | Вызовы | Треугольники |', '|---|---:|---:|',
    ...rows.sort((a, b) => b[1].draws - a[1].draws).slice(0, 12).map(([s, e]) => `| ${s} | ${e.draws} | ${fmt(e.tris)} |`), '');
  out(`${name}: ${fmt(tris)} треуг., ${draws} вызовов; тень ±46 м: ${sh46} вызовов, ${fmt(shTris)} треуг. (мелочь: ${shSmall}, ${fmt(shSmallTris)})`);
}
if (GEO) { out('Фигуры в сборках Build (весь мир):'); for (const [k, e] of [...tally].sort((a, b) => b[1].tris - a[1].tris).slice(0, 25)) out(`  ${k}: ${e.n} шт., ${fmt(e.tris)} треуг.`); }
mkdirSync(here('../../reports'), { recursive: true }); writeFileSync(here('../../reports/perf.md'), lines.join('\n'));
out('reports/perf.md');
process.exit(0);
