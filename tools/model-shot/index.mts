// npm run shot — снимок модели или уголка мира без браузера (видеокарты в облаке нет): сцену клиента собирает
// @react-three/test-renderer, а рисует её этот файл сам, на процессоре — плоские грани с солнцем, z-буфер, сглаживание 2×.
// Текстур нет (загрузчики заглушены), видны форма, цвет материала и свечение: этого хватает, чтобы заметить кривую сборку,
// висящие детали и щели. Примеры:
//   npm run shot -- --enemy drone                         враг по типу, висит в воздухе как в игре
//   npm run shot -- --enemy sentry --views 4              четыре стороны
//   npm run shot -- --at 512,640 --r 20                   кусок мира вокруг точки (весь <Level/>, только то, что в радиусе)
//   npm run shot -- --at 512,640 --r 20 --plateau         то же на плато «Прогресса»
//   npm run shot -- --at 499,8 --r 6 --mount /src/Wasteland.tsx:Scenes   только один компонент: быстро
// Кадры — reports/shots/<имя>.png; --out задаёт имя.
import '../world-check/env.mjs';
import { createServer } from 'vite';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const arg = (k: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = (k: string) => process.argv.includes('--' + k);

const W = Number(arg('w') ?? 640), H = Number(arg('h') ?? 480), SS = 2;

/** PNG из RGB-байтов: заголовок, IDAT через zlib, без сторонних пакетов */
function png(w: number, h: number, rgb: Uint8Array) {
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b: Uint8Array) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (t: string, d: Uint8Array) => { const o = new Uint8Array(12 + d.length), v = new DataView(o.buffer); v.setUint32(0, d.length); o.set(Buffer.from(t), 4); o.set(d, 8); v.setUint32(8 + d.length, crc(o.subarray(4, 8 + d.length))); return o; };
  const ih = new Uint8Array(13), iv = new DataView(ih.buffer); iv.setUint32(0, w); iv.setUint32(4, h); ih[8] = 8; ih[9] = 2;
  const raw = new Uint8Array(h * (w * 3 + 1)); for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())]);
}

interface Tri { a: number[]; b: number[]; c: number[]; col: number[]; emi: number[] }

async function main() {
  const vite = await createServer({
    root: here('../../apps/client/'), configFile: false, logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom',
    ssr: { noExternal: ['@db/shared', /^@react-three\//], resolve: { conditions: ['module', 'import'] } },
    resolve: { alias: { 'detect-gpu': here('../world-check/stub-detect-gpu.mjs') } },
    esbuild: { jsx: 'automatic' }, plugins: [],
  });
  const log = console.log; console.error = console.warn = console.log = () => {};
  try {
    const R = (await vite.ssrLoadModule('@react-three/test-renderer')).default;
    const React = await import('react');
    const THREE = await import('three');
    const shared = await vite.ssrLoadModule('@db/shared');
    const { net } = await vite.ssrLoadModule('/src/net.ts');
    const enemy = arg('enemy'), at = arg('at')?.split(',').map(Number), rad = Number(arg('r') ?? 15);
    let root: any, cx = 0, cz = 0, name = arg('out');
    if (enemy) {
      const def = shared.ENEMIES[enemy]; if (!def) throw new Error('нет врага ' + enemy);
      const state = Number(arg('state') ?? 0);
      net.enemies.set(1, { id: 1, type: enemy, frames: [], view: { at: 0, x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', state, hp: 1, aim: false, rv: 0 } });
      const { Robot } = await vite.ssrLoadModule('/src/robots.tsx');
      const { Creature } = await vite.ssrLoadModule('/src/creatures.tsx');
      const r = await R.create(React.createElement(def.model ? Creature : Robot, { id: 1 }));
      await R.act(async () => { await r.advanceFrames(3, 0.016); });
      if (def.model) await new Promise(res => setTimeout(res, 1500));   // модель грузится не сразу
      root = r.scene.instance; name ??= `enemy-${enemy}${state ? '-s' + state : ''}`;
    } else if (at) {
      [cx, cz] = at; net.me.x = cx; net.me.z = cz;
      const mount = arg('mount');   // быстрее, чем весь мир: --mount /src/Wasteland.tsx:Scenes
      const parts = mount?.split(',') ?? [];
      const many = async () => { const els = []; for (const m of parts) { const [f, e] = m.split(':'); els.push(React.createElement((await vite.ssrLoadModule(f))[e], { key: m })); } return () => React.createElement(React.Fragment, null, ...els); };
      const tree = parts.length > 1 ? await many() : mount ? (await vite.ssrLoadModule(mount.split(':')[0]))[mount.split(':')[1]] : flag('plateau') ? (await vite.ssrLoadModule('/src/Plateau.tsx')).Plateau : (await vite.ssrLoadModule('/src/Level.tsx')).Level;
      const r = await R.create(React.createElement(tree));
      await R.act(async () => { await r.advanceFrames(2, 0.016); });
      root = r.scene.instance; name ??= `at-${cx}-${cz}`;
    } else throw new Error('нужно --enemy <тип> или --at x,z');
    root.updateMatrixWorld(true);

    // ——— треугольники в мировых координатах ———
    const tris: Tri[] = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], m = new THREE.Matrix4(), sph = new THREE.Sphere();
    const shown = (o: any) => { if (flag('all')) return true; for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; };   // --all: и спрятанное по расстоянию
    root.traverse((o: any) => {
      if (!o.isMesh || !o.geometry?.attributes?.position || !shown(o)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.visible === false || mat.colorWrite === false || (mat.transparent && mat.opacity < 0.3)) return;
      const col = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [0.7, 0.7, 0.7];
      const ei = mat.emissiveIntensity ?? 1, emi = mat.emissive ? [mat.emissive.r * ei, mat.emissive.g * ei, mat.emissive.b * ei] : mat.isMeshBasicMaterial ? col : [0, 0, 0];
      const g = o.geometry, pos = g.attributes.position, ix = g.index, n = ix ? ix.count : pos.count;
      const each = (mw: any) => {
        if (at) { if (!g.boundingSphere) g.computeBoundingSphere(); sph.copy(g.boundingSphere).applyMatrix4(mw); if (Math.hypot(sph.center.x - cx, sph.center.z - cz) > rad + sph.radius || sph.radius > rad * 6) return; }
        for (let t = 0; t + 2 < n; t += 3) {
          for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix ? ix.getX(t + k) : t + k).applyMatrix4(mw);
          if (at && v.every(p => Math.hypot(p.x - cx, p.z - cz) > rad * 1.15)) continue;
          tris.push({ a: v[0].toArray(), b: v[1].toArray(), c: v[2].toArray(), col, emi });
        }
      };
      if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); each(m.clone().premultiply(o.matrixWorld)); } else each(o.matrixWorld);
    });
    if (!tris.length) throw new Error('ничего не нарисовано');
    // земля под уголком мира: рельеф из общего кода, сеткой по 0.5 м (сама сетка земли в кадр не попадает — она больше рамки)
    if (at) { const T = shared.terrainAt as (x: number, z: number) => number, st = 0.5, sand = [0.72, 0.6, 0.43];
      for (let x = cx - rad; x < cx + rad; x += st) for (let z = cz - rad; z < cz + rad; z += st) {
        const a = [x, T(x, z), z], b = [x + st, T(x + st, z), z], c = [x, T(x, z + st), z + st], d = [x + st, T(x + st, z + st), z + st];
        tris.push({ a, b, c, col: sand, emi: [0, 0, 0] }, { a: b, b: d, c, col: sand, emi: [0, 0, 0] });
      } }
    // --below 4: разрез — убрать всё, что целиком выше 4 м (чтобы заглянуть в зал сверху)
    const below = arg('below'); if (below) { const yb = Number(below); for (let i = tris.length - 1; i >= 0; i--) if (Math.min(tris[i].a[1], tris[i].b[1], tris[i].c[1]) > yb) tris.splice(i, 1); }
    // ——— рамка сцены: куда смотреть и с какого расстояния ———
    const bb = new THREE.Box3(); for (const t of tris) for (const p of [t.a, t.b, t.c]) bb.expandByPoint(new THREE.Vector3(...p));
    if (at) { bb.min.x = Math.max(bb.min.x, cx - rad); bb.max.x = Math.min(bb.max.x, cx + rad); bb.min.z = Math.max(bb.min.z, cz - rad); bb.max.z = Math.min(bb.max.z, cz + rad); }
    const ctr = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3()), span = Math.max(size.x, size.y, size.z);
    const views = Number(arg('views') ?? 3), pitch = Number(arg('pitch') ?? 0.32), yaw0 = Number(arg('yaw') ?? 0.6);
    const sun = new THREE.Vector3(0.45, 0.8, 0.35).normalize(), SKY = [0.62, 0.66, 0.68];
    const fw = W * SS, fh = H * SS, cols = Math.min(views, 2), rows = Math.ceil(views / cols);
    const out = new Uint8Array(W * cols * H * rows * 3).fill(180);
    for (let vi = 0; vi < views; vi++) {
      const yaw = yaw0 + vi * (Math.PI * 2 / Math.max(views, 1)) * (views === 3 ? 0.75 : 1);
      const dist = span * (at ? 0.95 : 1.25) + 0.3, fov = 0.9;
      const eye = new THREE.Vector3(ctr.x + Math.sin(yaw) * Math.cos(pitch) * dist, ctr.y + Math.sin(pitch) * dist, ctr.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      // --eye x,y,z --look x,y,z: камера изнутри (залы); с --views N поворачивается вокруг глаза
      const E = arg('eye')?.split(',').map(Number), Lk = arg('look')?.split(',').map(Number); if (E) { eye.set(E[0], E[1], E[2]); const l = Lk ?? [ctr.x, E[1], ctr.z], a = Math.atan2(l[0] - E[0], l[2] - E[2]) + vi * Math.PI * 2 / Math.max(views, 1), r = Math.hypot(l[0] - E[0], l[2] - E[2]) || 1; ctr.set(E[0] + Math.sin(a) * r, l[1], E[2] + Math.cos(a) * r); }
      const cam = new THREE.PerspectiveCamera(fov * 180 / Math.PI * 0.8, fw / fh, 0.05, dist * 6); cam.position.copy(eye); cam.lookAt(ctr); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const zb = new Float32Array(fw * fh).fill(Infinity), cb = new Float32Array(fw * fh * 3);
      for (let i = 0; i < fw * fh; i++) { const sky = 1 - (Math.floor(i / fw) / fh) * 0.25; cb[i * 3] = SKY[0] * sky; cb[i * 3 + 1] = SKY[1] * sky; cb[i * 3 + 2] = SKY[2] * sky; }
      const p = new THREE.Vector3(), q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (const t of tris) {
        const A = t.a, B = t.b, C = t.c;
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
        let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const ln = Math.hypot(nx, ny, nz); if (ln < 1e-12) continue; nx /= ln; ny /= ln; nz /= ln;
        // две стороны: нормаль к камере
        if (nx * (eye.x - A[0]) + ny * (eye.y - A[1]) + nz * (eye.z - A[2]) < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const lam = Math.max(0, nx * sun.x + ny * sun.y + nz * sun.z), sh = 0.38 + 0.62 * lam + 0.08 * ny;
        const r = Math.min(1, t.col[0] * sh + t.emi[0]), g = Math.min(1, t.col[1] * sh + t.emi[1]), b = Math.min(1, t.col[2] * sh + t.emi[2]);
        let behind = false;
        [A, B, C].forEach((P, k) => { p.set(P[0], P[1], P[2]).applyMatrix4(vp); const w = p.z; if (w < -1 || w > 1) behind = true; q[k][0] = (p.x * 0.5 + 0.5) * fw; q[k][1] = (1 - (p.y * 0.5 + 0.5)) * fh; q[k][2] = w; });
        if (behind) continue;
        const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), x1 = Math.min(fw - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0])));
        const y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), y1 = Math.min(fh - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
        const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]); if (Math.abs(area) < 1e-9) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5;
          const w0 = ((q[1][0] - px) * (q[2][1] - py) - (q[2][0] - px) * (q[1][1] - py)) / area;
          const w1 = ((q[2][0] - px) * (q[0][1] - py) - (q[0][0] - px) * (q[2][1] - py)) / area, w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * q[0][2] + w1 * q[1][2] + w2 * q[2][2], i = y * fw + x;
          if (z >= zb[i]) continue; zb[i] = z; cb[i * 3] = r; cb[i * 3 + 1] = g; cb[i * 3 + 2] = b;
        }
      }
      // контур по скачку глубины — чтобы детали читались
      const lin = (z: number) => z === Infinity ? 1e9 : 1 / (1 - z + 1e-6);
      const ox = (vi % cols) * W, oy = Math.floor(vi / cols) * H, OW = W * cols;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let r = 0, g = 0, b = 0;
        for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
          const X = x * SS + sx, Y = y * SS + sy, i = Y * fw + X;
          let edge = 0; if (X + 1 < fw && Y + 1 < fh) { const a = lin(zb[i]), d = Math.max(Math.abs(a - lin(zb[i + 1])), Math.abs(a - lin(zb[i + fw]))); edge = d > a * 0.02 ? 0.45 : 0; }
          const k = (1 - edge); r += Math.sqrt(cb[i * 3]) * k; g += Math.sqrt(cb[i * 3 + 1]) * k; b += Math.sqrt(cb[i * 3 + 2]) * k;
        }
        const o = ((oy + y) * OW + ox + x) * 3, n = SS * SS;
        out[o] = Math.min(255, r / n * 255); out[o + 1] = Math.min(255, g / n * 255); out[o + 2] = Math.min(255, b / n * 255);
      }
    }
    mkdirSync(here('../../reports/shots'), { recursive: true });
    const file = here(`../../reports/shots/${name}.png`);
    writeFileSync(file, png(W * cols, H * rows, out));
    log(`${file}  (${tris.length} треугольников, рамка ${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} м)`);
  } finally { await vite.close(); }
}
main().catch(e => { console.log = console.info; process.stdout.write(String(e?.stack ?? e) + '\n'); process.exit(1); });
