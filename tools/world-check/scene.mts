// Часть Б проверки мира: строим сцену клиента без браузера и сверяем то, что видно, с тем, во что упираешься.
// Запуск: npm run check:world (вызывается из tools/world-check/index.mts).
import './env.mjs';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';

export interface Part { kind: 'mesh'; /** какой компонент нарисовал: файл:строка */ src: string; /** в каких зонах видна (бит на зону, см. zoneOf) */ zones: number; min: [number, number, number]; max: [number, number, number]; color: string; geo: string; path: string; /** висит намеренно (userData.hangs) */ hangs?: boolean; /** текстура pbr() на сетке с UV 0..1: во сколько раз узор крупнее задуманного (см. projectMeters) */ stretch?: number; /** кусок слитой сетки Build: только подпись для «насквозь», сама деталь — of */ of?: number; /** материал со сдвигом глубины (polygonOffset): рисуется поверх соседней грани и не мерцает */ offset?: boolean }
/** Срез стены на высоте пояса: отрезок [x0, z0, x1, z1], номер детали и высота среза. */
export type Slice = [number, number, number, number, number, number];
export interface SceneDump { parts: Part[]; slices: Slice[]; shared: any; /** где стоят жители с коробкой тела (userData.resident): их модели проверка не режет */ people: [number, number][]; zoneOf: (x: number) => number; /** земля с обрывами и склонами за краем сетки */ groundAt: (x: number, z: number) => number }

// путь с диска, а не URL.pathname: на Windows тот давал «/C:/…», и vite не находил ни корень, ни пакеты
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)).replace(/\\/g, '/');

/** Собирает сцену &lt;Level/> и возвращает рамки (AABB) всех видимых сеток в мировых координатах. */
export async function dumpScene(): Promise<SceneDump> {
  // модели (.glb) и текстуры отдаём с диска, как vite в браузере: иначе мебель, остовы и дома из моделей в проверку не попадают
  if (process.env.WC_MODELS !== '0') {
    const PUB = here('../../apps/client/public');
    globalThis.fetch = (async (input: any) => {
      const u = new URL(typeof input === 'string' ? input : input.url, 'http://localhost'), f = PUB + decodeURIComponent(u.pathname);
      return existsSync(f) ? new Response(readFileSync(f)) : new Response(null, { status: 404 });
    }) as typeof fetch;
  }
  const vite = await createServer({
    root: here('../../apps/client/'), configFile: false, logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom',
    ssr: { noExternal: ['@db/shared', /^@react-three\//], resolve: { conditions: ['module', 'import'] } },
    resolve: { alias: [{ find: 'detect-gpu', replacement: here('./stub-detect-gpu.mjs') }, { find: 'react/jsx-dev-runtime', replacement: here('./jsx-src.mjs') }, { find: /^@react-three\/drei$/, replacement: here('./drei-shim.mjs') }] },
    esbuild: { jsx: 'automatic', jsxDev: true }, plugins: [],
  });
  const quiet = console.error, quietW = console.warn, quietL = console.log;
  console.error = console.warn = console.log = () => {};
  try {
    const R = await vite.ssrLoadModule('@react-three/test-renderer');
    const React = await import('react');
    const THREE = await import('three');
    const { Level } = await vite.ssrLoadModule('/src/Level.tsx');
    const shared = await vite.ssrLoadModule('@db/shared');
    const { net } = await vite.ssrLoadModule('/src/net.ts');
    const { EXTRA_GROUND } = await vite.ssrLoadModule('/src/extraGround.ts');
    const r = await R.default.create(React.createElement(Level));
    const root = r.scene.instance;
    // Что спрятано самой разметкой (а не тем, где стоит игрок), запоминаем до первого кадра.
    const hiddenByJsx = new Set<any>(); root.traverse((o: any) => { if (o.visible === false) hiddenByJsx.add(o); });
    // Плато «Прогресса» строится лениво, когда игрок подходит: собираем его отдельно, «стоя на плато».
    const { Plateau } = await vite.ssrLoadModule('/src/Plateau.tsx');
    net.me.x = 2400; net.me.z = 0;
    const rp = await R.default.create(React.createElement(Plateau));
    await R.default.act(async () => { await rp.advanceFrames(1, 0.016); });
    await R.default.act(async () => { await rp.advanceFrames(1, 0.016); });
    // Входы убежищ и лагерь «Утро» монтируются, только пока игрок наверху: собираем их отдельно, «стоя в долине»
    const { VaultsSurface3D } = await vite.ssrLoadModule('/src/VaultsExtra.tsx');
    net.me.x = 500; net.me.z = 0;
    const rv = await R.default.create(React.createElement(VaultsSurface3D));
    net.me.x = 2400;
    // дать догрузиться моделям (GLTF приходят асинхронно); кадры не крутим, чтобы двери и подвижное стояли как в разметке
    // ждём, пока загрузки не кончатся и не перестанут появляться новые (загруженная модель монтирует следующие); не дольше 40 с.
    // Раньше было ровно 15 с: модель вербовщика на плато то успевала, то нет, и его коробка то была «невидимой стеной», то нет
    if (process.env.WC_MODELS !== '0') {
      const { gltfLoading } = await vite.ssrLoadModule('/src/char/character.ts');
      for (let i = 0, calm = 0; i < 160 && calm < 6; i++) { await R.default.act(async () => { await new Promise(res => setTimeout(res, 250)); }); calm = i >= 8 && gltfLoading() === 0 ? calm + 1 : 0; }
      if (gltfLoading()) console.warn(`проверка мира: не догрузилось файлов — ${gltfLoading()}`);
    }
    const roots = [root, rp.scene.instance, rv.scene.instance];
    // модели расставлены лесенкой детализации (LodInstances), а ступени выбирает кадр по месту игрока: ставим все копии на ближнюю ступень
    for (const top of roots) top.traverse((o: any) => { for (const l of o.userData?.lods ?? []) for (const im of l.meshes[0] ?? []) { l.m.forEach((mx: any, i: number) => im.setMatrixAt(i, mx)); im.count = l.m.length; im.visible = true; hiddenByJsx.delete(im); } });
    for (const x of roots) x.updateMatrixWorld(true);
    const parts: Part[] = [], objs: any[] = [];
    const box = new THREE.Box3(), m = new THREE.Matrix4(), I = new THREE.Matrix4();
    const slices: Slice[] = [];
    const terrainAt = shared.terrainAt as (x: number, z: number) => number;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    /** Режем крутые треугольники плоскостью «земля + 0.9 м»: так получаем, где у сетки стоят стены. */
    const slice = (g: any, mw: any, idx: number | ((v: number) => number)) => {
      const pos = g.attributes.position, ix = g.index; if (!pos) return;
      const n = ix ? ix.count : pos.count;
      for (let t = 0; t + 2 < n; t += 3) {
        const i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t + 1) : t + 1, i2 = ix ? ix.getX(t + 2) : t + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(mw); vb.fromBufferAttribute(pos, i1).applyMatrix4(mw); vc.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        const ux = vb.x - va.x, uy = vb.y - va.y, uz = vb.z - va.z, wx = vc.x - va.x, wy = vc.y - va.y, wz = vc.z - va.z;
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, len = Math.hypot(nx, ny, nz);
        if (len < 1e-9 || Math.abs(ny) / len > 0.5) continue;
        // сама земля (склоны, обрывы) — не стена: все три вершины лежат на рельефе
        if (Math.abs(va.y - terrainAt(va.x, va.z)) < 0.25 && Math.abs(vb.y - terrainAt(vb.x, vb.z)) < 0.25 && Math.abs(vc.y - terrainAt(vc.x, vc.z)) < 0.25) continue;
        const cx = (va.x + vb.x + vc.x) / 3, cz = (va.z + vb.z + vc.z) / 3, y = terrainAt(cx, cz) + 0.9;
        const P = [va, vb, vc], pts: number[] = [];
        for (let k = 0; k < 3; k++) { const a = P[k], b = P[(k + 1) % 3]; if ((a.y - y) * (b.y - y) < 0) { const f = (y - a.y) / (b.y - a.y); pts.push(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f); } }
        const n = typeof idx === 'number' ? idx : idx(i0); if (n < 0) continue;
        if (pts.length === 4 && Math.hypot(pts[2] - pts[0], pts[3] - pts[1]) > 0.05) slices.push([pts[0], pts[1], pts[2], pts[3], n, y]);
      }
    };
    const srcOf = (o: any) => { for (let p = o; p; p = p.parent) if (p.__src) return p.__src; return ''; };
    const pathOf = (o: any) => { const n: string[] = []; for (let p = o; p && n.length < 6; p = p.parent) if (p.name) n.push(p.name); return n.reverse().join('/'); };
    /** Сквозь это ходят намеренно (рябь края сна, лучи, голограммы, трава): в коде — userData.passable = true на сетке или группе */
    const passable = (o: any) => { for (let p = o; p; p = p.parent) if (p.userData?.passable) return true; return false; };
    /** Висит намеренно (бельё на верёвке, гирлянды, вывески на тросах): userData.hangs = true — проверка «висит» его не считает */
    const hangs = (o: any) => { for (let p = o; p; p = p.parent) if (p.userData?.hangs) return true; return false; };
    const hidden = (o: any) => { for (let p = o; p; p = p.parent) if (hiddenByJsx.has(p)) return true; return false; };
    for (const top of roots) top.traverse((o: any) => {
      if (!o.isMesh || o.isSkinnedMesh || hidden(o) || !o.geometry) return;   // скелетная сетка без анимации лежит в своих единицах, мерить её нечем
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.visible === false || (mat.transparent && mat.opacity < 0.35) || mat.colorWrite === false) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox || !isFinite(g.boundingBox.min.x)) return;
      const color = mat.color ? '#' + mat.color.getHexString() : '';
      /** UV в метрах (meterBox, meterCyl) уходят за 1 — такие сетки не растянуты */
      const uvMax = (q: any) => { const a = q.attributes.uv; if (!a) return 0; let m = 0; for (let i = 0; i < a.array.length; i++) m = Math.max(m, Math.abs(a.array[i])); return m; };
      // pbr() задаёт плитку в метрах (repeat = 1/tile), а у <boxGeometry>/<cylinderGeometry> UV 0..1 на всю грань:
      // без projectMeters узор растягивается во столько раз, сколько метров в грани (#068)
      const raw = /^(Box|Cylinder|Cone|Plane|Sphere|Circle|Torus)Geometry$/.test(g.type) && mat.map && mat.map.repeat.x < 0.99 && !String(mat.customProgramCacheKey?.() ?? '').includes(':meters') && uvMax(g) < 1.01;
      const span = (b: any) => { const d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; return g.type === 'Box' + 'Geometry' || g.type === 'PlaneGeometry' ? Math.max(...d) : Math.max(...d) * (g.type === 'TorusGeometry' ? 3.2 : 1.6); };
      const add = (mw: any, cut = true) => {
        box.copy(g.boundingBox).applyMatrix4(mw);
        if (!isFinite(box.min.x)) return;
        objs.push(o); parts.push({ kind: 'mesh', zones: 0, src: srcOf(o), min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z], color, geo: g.type, path: pathOf(o), ...(hangs(o) ? { hangs: true } : {}), ...(raw ? { stretch: span(box) } : {}), ...(mat.polygonOffset ? { offset: true } : {}) });
        if (cut && box.max.y - box.min.y > 0.8 && !passable(o) && !/(^|\/)land$/.test(pathOf(o))) slice(g, mw, parts.length - 1); // земля — не стена
      };
      if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (m.equals(I)) continue; add(m.premultiply(o.matrixWorld)); } }   // единичная матрица — копию ещё не расставили (ставят в useFrame), в игре её нет
      else if (o.userData?.pieces) {
        // слитый меш сборщика (PlateauKit): каждый кусок — своя деталь, стенки режем по кускам
        const pc = o.userData.pieces as Float32Array, st = o.userData.starts as Int32Array, bx = o.userData.boxy as Uint8Array | undefined, where = o.userData.where as string[] | undefined, build = !!o.userData.build, kind = `Kit:${mat.name || color}`;
        // Build (Vault.tsx) помнит строки кусков только для подписи: висит и невидимую стену меряем по слитой сетке, как без подписей
        const whole = build ? parts.length : -1; if (build) add(o.matrixWorld, false);
        const first = parts.length;
        for (let i = 0; i < st.length; i++) {
          box.min.set(pc[i * 6], pc[i * 6 + 1], pc[i * 6 + 2]); box.max.set(pc[i * 6 + 3], pc[i * 6 + 4], pc[i * 6 + 5]); box.applyMatrix4(o.matrixWorld);
          objs.push(o); parts.push({ kind: 'mesh', zones: 0, src: where?.[i] || srcOf(o), min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z], color, geo: build ? `~Build:${color}` : bx && !bx[i] ? `~${kind}` : kind, path: pathOf(o), ...(build ? { of: whole } : {}) });   // ~ — не коробка: рамка не грань, мерцание по ней не ищем
        }
        // мягкие куски Build (бельё, полог: Build.soft) — не стенки: тело их раздвигает
        const soft = o.userData.soft as Uint8Array | undefined;
        const at = (v: number) => { let a = 0, b = st.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (st[c] <= v) a = c; else b = c - 1; } return soft?.[a] ? -1 : first + a; };
        if (!passable(o)) slice(g, o.matrixWorld, at);
      }
      else add(o.matrixWorld);
    });
    // Зона — этаж мира (levelAt) плюс «на плато или нет»: игра прячет целые ветви сцены по тому, где стоит игрок.
    // Ставим игрока по разу в каждую зону, крутим кадр и запоминаем, какие детали видны.
    const zoneOf = (x: number) => shared.levelAt(x) * 2 + (shared.inPlateau(x) ? 1 : 0);
    const reps = new Map<number, [number, number]>();
    for (const p of [...shared.INTERACT, ...shared.NPCS]) if (!reps.has(zoneOf(p.x))) reps.set(zoneOf(p.x), [p.x, p.z]);
    // смотрим только верхние группы (уровень, плато): ниже прячут по расстоянию до игрока, это не про зону
    const shown = (o: any) => { const chain: any[] = []; for (let q = o; q; q = q.parent) chain.unshift(q); return chain.slice(0, 4).every(q => q.visible !== false); };
    for (const [z, [x, zz]] of reps) {
      net.me.x = x; net.me.z = zz;
      await R.default.act(async () => { await r.advanceFrames(1, 0.016); await rp.advanceFrames(1, 0.016); });
      objs.forEach((o, i) => { if (shown(o)) parts[i].zones |= 1 << z; });
    }
    const groundAt = (x: number, z: number) => EXTRA_GROUND.reduce((h: number, f: (x: number, z: number) => number) => Math.max(h, f(x, z)), shared.terrainAt(x, z));
    const people: [number, number][] = []; const v = new THREE.Vector3();
    for (const top of roots) top.traverse((o: any) => { if (o.userData?.resident) { o.getWorldPosition(v); people.push([v.x, v.z]); } });
    return { parts, slices, shared, zoneOf, groundAt, people };
  } finally {
    console.error = quiet; console.warn = quietW; console.log = quietL;
  }
}
