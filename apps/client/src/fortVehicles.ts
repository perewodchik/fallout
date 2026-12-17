// Военная техника форта: броневик и грузовик. Корпус — профили, вытянутые по ширине, со снятыми гранями, а не коробки.
// Строится в своих осях: +z — вперёд, +x — влево, y — вверх; At ставит на место с поворотом.
import * as THREE from 'three';
import type { Build, Mat, V3 } from './Vault';

const H = Math.PI / 2;
/** Build в повёрнутых осях: всё, что добавлено, встаёт на место машины */
class At {
  private q: THREE.Quaternion;
  constructor(private b: Build, private x: number, private z: number, yaw: number, private y = 0) { this.q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); }
  add(m: Mat, g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) {
    const v = new THREE.Vector3(...p).applyQuaternion(this.q), e = new THREE.Euler().setFromQuaternion(this.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ'))), 'YXZ');
    this.b.add(m, g, [v.x + this.x, v.y + this.y, v.z + this.z], [e.x, e.y, e.z]); return this;
  }
  box(m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, r?: V3) { return this.add(m, new THREE.BoxGeometry(w, h, d), [x, y, z], r); }
  cyl(m: Mat, x: number, y: number, z: number, r: number, h: number, rot?: V3, r2 = r, seg = 18) { return this.add(m, new THREE.CylinderGeometry(r2, r, h, seg), [x, y, z], rot); }
  torus(m: Mat, x: number, y: number, z: number, r: number, t: number, rot?: V3, arc = Math.PI * 2) { return this.add(m, new THREE.TorusGeometry(r, t, 10, 26, arc), [x, y, z], rot); }
  /** Профиль сбоку [вперёд, вверх], вытянутый на ширину w вокруг x; bevel — снятая кромка */
  side(m: Mat, pts: [number, number][], w: number, bevel = 0.05, x = 0) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(-H); return this.add(m, g, [x, 0, 0]);   // x профиля → +z, вытяжка → x
  }
  /** Профиль спереди [вбок, вверх], вытянутый вдоль машины от z0 до z1 */
  front(m: Mat, pts: [number, number][], z0: number, z1: number, bevel = 0.03) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: z1 - z0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    return this.add(m, g, [0, 0, z0 + bevel]);
  }
}
/** Колесо с грунтозацепами, диском, ступицей и болтами; s — с какой стороны машины */
function wheel(a: At, x: number, y: number, z: number, r: number, w: number, s: number) {
  a.cyl('black', x, y, z, r * 0.9, w, [0, 0, H], r * 0.9, 26); for (const k of [-1, 1]) a.torus('black', x + k * w * 0.3, y, z, r * 0.84, r * 0.16, [0, H, 0]);
  for (let i = 0; i < 18; i++) { const t = i / 18 * Math.PI * 2; for (const k of [-1, 1]) a.box('black', x + k * w * 0.24, y + Math.cos(t + k * 0.09) * r * 0.97, z + Math.sin(t + k * 0.09) * r * 0.97, w * 0.46, r * 0.09, r * 0.17, [t + k * 0.09, k * 0.35, 0]); }
  const o = x + s * w * 0.5;
  a.cyl('dark', o, y, z, r * 0.6, 0.05, [0, 0, H], r * 0.6, 22).torus('steel', o + s * 0.02, y, z, r * 0.56, 0.03, [0, H, 0]).cyl('green', o + s * 0.04, y, z, r * 0.44, 0.06, [0, 0, H], r * 0.44, 20).cyl('steel', o + s * 0.1, y, z, r * 0.17, 0.12, [0, 0, H], r * 0.14);
  for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; a.cyl('steel', o + s * 0.08, y + Math.cos(t) * r * 0.32, z + Math.sin(t) * r * 0.32, 0.022, 0.05, [0, 0, H], 0.022, 6); }
}
/** Крыло над колесом: дуга листа */
function fender(a: At, m: Mat, x: number, y: number, z: number, r: number, w: number, from = 0.15, to = Math.PI - 0.15) {
  const s = new THREE.Shape(); s.absarc(0, 0, r + 0.05, from, to, false); s.absarc(0, 0, r, to, from, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -w / 2); g.rotateY(-H); a.add(m, g, [x, y, z]);
}
const headlight = (a: At, x: number, y: number, z: number, r = 0.13) => {
  a.cyl('dark', x, y, z - 0.05, r * 1.15, 0.16, [H, 0, 0]).cyl('lamp', x, y, z + 0.04, r * 0.95, 0.03, [H, 0, 0]).torus('steel', x, y, z + 0.06, r, 0.016); for (const k of [-0.4, 0.4]) a.box('steel', x + k * r, y, z + 0.1, 0.012, r * 2, 0.012);
};

/** Восьмиколёсный броневик с башней, 7,2 × 2,9 м. parts — в ангаре на козлах, без двух колёс */
export function makeApc(b: Build, x: number, z: number, yaw: number, o: { parts?: boolean } = {}) {
  const a = new At(b, x, z, yaw), G: Mat = 'green';
  a.side('dark', [[-3.3, 0.55], [2.5, 0.55], [3.2, 0.95], [3.2, 1.15], [-3.45, 1.15]], 1.7, 0.04);                             // днище-лодка
  a.side(G, [[-3.5, 1.02], [3.35, 1.02], [3.62, 1.22], [3.3, 1.42], [1.95, 1.72], [-3.3, 1.72], [-3.62, 1.35]], 2.5, 0.07);     // пояс корпуса
  a.front(G, [[-1.2, 1.66], [1.2, 1.66], [0.88, 2.12], [-0.88, 2.12]], -3.2, 1.25, 0.05);                                       // рубка со скошенными бортами
  a.side(G, [[1.1, 1.66], [2.05, 1.7], [1.2, 2.12], [1.1, 2.12]], 1.8, 0.04);                                                    // лобовой лист
  for (const s of [-1, 1]) {
    a.box('black', s * 0.45, 1.95, 1.72, 0.52, 0.16, 0.05, [-0.46, 0, 0]).box('steel', s * 0.45, 2.05, 1.63, 0.66, 0.05, 0.2, [-0.46, 0, 0]); headlight(a, s * 0.95, 1.5, 3.24, 0.14);
    a.box('rust', s * 0.72, 0.98, 3.5, 0.12, 0.22, 0.2).torus('steel', s * 0.72, 0.92, 3.64, 0.1, 0.03);
    for (const [i, wz] of [-2.5, -0.95, 0.75, 2.3].entries()) {
      fender(a, G, s * 1.22, 0.62, wz, 0.72, 0.5); a.cyl('steel', s * 0.95, 0.6, wz, 0.1, 0.5, [0, 0, H]);
      if (o.parts && s > 0 && i > 1) a.cyl('rust', s * 1.22, 0.6, wz, 0.2, 0.08, [0, 0, H]).box('yellow', s * 0.85, 0.24, wz, 0.4, 0.48, 0.4); else wheel(a, s * 1.22, 0.6, wz, 0.6, 0.42, s);
    }
    a.box(G, s * 1.235, 1.4, -0.1, 0.05, 0.56, 0.95).box('steel', s * 1.27, 1.42, 0.25, 0.04, 0.05, 0.16).cyl('steel', s * 1.27, 1.2, -0.56, 0.035, 0.14).cyl('steel', s * 1.27, 1.56, -0.56, 0.035, 0.14);   // бортовая дверь
    a.box(G, s * 1.12, 1.9, -2.1, 0.34, 0.3, 1.3).box('steel', s * 1.3, 1.9, -2.1, 0.02, 0.05, 1.1).box('crateBox', s * 1.06, 1.88, -0.95, 0.3, 0.26, 0.6);   // ящики ЗИП
    for (let i = 0; i < 3; i++) a.cyl('black', s * 1.22, 1.62, -0.8 + i * 0.5, 0.05, 0.06, [0, 0, H]);
    a.cyl('steel', s * 1.22, 1.78, -2.9, 0.07, 0.9, [H, 0, 0]).cyl('black', s * 1.22, 1.78, -3.42, 0.055, 0.18, [H, 0, 0]).torus('rust', s * 1.29, 1.12, 1.5, 0.16, 0.02, [0, H, 0]);   // выхлоп, трос
  }
  a.box('steel', 0, 1.24, 3.62, 1.5, 0.08, 0.06).side('steel', [[3.3, 1.45], [3.78, 1.62], [3.8, 1.68], [3.3, 1.5]], 2.1, 0.01);   // волноотражатель
  a.box('dark', 0, 1.45, -3.6, 1.2, 0.62, 0.04).box('steel', 0, 1.45, -3.63, 0.04, 0.6, 0.03).box('red', -1, 1.5, -3.6, 0.16, 0.1, 0.04).box('red', 1, 1.5, -3.6, 0.16, 0.1, 0.04);
  // башня: погон, гранёный колпак, пушка, пулемёт, люки, дымовые мортирки
  const T = -0.55;
  a.cyl('dark', 0, 2.17, T, 0.84, 0.12, undefined, 0.84, 28).cyl(G, 0, 2.42, T, 0.88, 0.42, [0, H / 4, 0], 0.62, 8).cyl(G, 0.18, 2.7, T - 0.15, 0.3, 0.16, undefined, 0.27).cyl('steel', 0.18, 2.79, T - 0.15, 0.25, 0.03).box('dark', -0.28, 2.69, T + 0.1, 0.22, 0.16, 0.24).box('cold', -0.28, 2.7, T + 0.225, 0.16, 0.08, 0.02);
  a.box(G, 0, 2.43, T + 0.78, 0.56, 0.34, 0.34).cyl('dark', 0, 2.45, T + 1.5, 0.085, 1.2, [H, 0, 0], 0.07).cyl('steel', 0, 2.45, T + 2.5, 0.05, 1.5, [H, 0, 0], 0.045).cyl('dark', 0, 2.45, T + 3.2, 0.08, 0.26, [H, 0, 0]).cyl('steel', 0.2, 2.4, T + 1.35, 0.025, 0.8, [H, 0, 0]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) a.cyl('dark', s * 0.78, 2.45 + i * 0.02, T - 0.1 + i * 0.16, 0.05, 0.26, [0.7, 0, -s * 0.7]);
  a.cyl('steel', -0.55, 3.4, T - 0.6, 0.012, 1.8, [0.06, 0, 0]).cyl('dark', -0.55, 2.56, T - 0.6, 0.04, 0.16); for (const [lx, lz] of [[-0.45, 0.6], [0.45, 0.6], [0, -2.1]]) a.cyl(G, lx, 2.16, lz, 0.27, 0.07).torus('steel', lx, 2.2, lz, 0.2, 0.015, [H, 0, 0]);
  a.cyl('burlap', 0, 2.3, -2.95, 0.15, 1.5, [0, 0, H]); for (const s of [-0.5, 0.5]) a.torus('dark', s, 2.3, -2.95, 0.155, 0.015, [0, H, 0]);   // скатка брезента
  for (const s of [-1, 1]) a.box('yellow', s * 1.262, 1.5, -1.75, 0.01, 0.3, 0.9);
}
/** Трёхосный армейский грузовик с тентом, 7,8 × 2,5 м */
export function makeTruck(b: Build, x: number, z: number, yaw: number) {
  const a = new At(b, x, z, yaw), G: Mat = 'green';
  for (const s of [-1, 1]) a.box('dark', s * 0.42, 0.88, -0.3, 0.12, 0.22, 7.1); for (const q of [-3.2, -1.6, 0.2, 1.8]) a.box('dark', 0, 0.86, q, 0.8, 0.14, 0.12);
  a.side(G, [[1.95, 0.98], [3.55, 0.98], [3.62, 1.12], [3.6, 1.62], [3.4, 1.76], [1.95, 1.9]], 1.34, 0.09);       // капот
  for (let i = 0; i < 7; i++) a.box('dark', -0.45 + i * 0.15, 1.34, 3.69, 0.07, 0.5, 0.05); a.box('steel', 0, 0.92, 3.86, 2.3, 0.2, 0.12).box('steel', 0, 1.06, 3.86, 0.5, 0.08, 0.1);
  a.side(G, [[0.55, 0.95], [2.05, 0.95], [2.05, 1.86], [1.72, 2.62], [0.68, 2.68], [0.55, 2.6]], 2.1, 0.07);          // кабина
  a.box('black', 0, 2.24, 1.98, 1.84, 0.62, 0.03, [-0.41, 0, 0]).box(G, 0, 2.24, 1.995, 0.07, 0.66, 0.05, [-0.41, 0, 0]);
  a.side(G, [[1.72, 2.6], [2.06, 2.54], [2.06, 2.58], [1.72, 2.7]], 2.1, 0.01);                                        // козырёк
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) a.box('dark', s * 0.685, 1.5 - i * 0.07, 2.7, 0.02, 0.025, 0.8);   // жабры капота
    a.box('black', s * 1.055, 2.2, 1.17, 0.02, 0.5, 0.86).box('dark', s * 1.06, 1.45, 1.17, 0.015, 0.95, 0.02).box('steel', s * 1.08, 1.72, 0.82, 0.04, 0.05, 0.18).box('steel', s * 1.14, 0.72, 1.2, 0.34, 0.06, 0.6).box('dark', s * 1.34, 2.12, 1.86, 0.05, 0.4, 0.22).cyl('steel', s * 1.2, 2.2, 1.86, 0.015, 0.4, [0, 0, H]);
    headlight(a, s * 0.92, 1.36, 3.5, 0.15); fender(a, G, s * 0.98, 0.62, 2.8, 0.74, 0.56, 0, Math.PI * 0.95); wheel(a, s * 0.98, 0.58, 2.8, 0.58, 0.4, s); a.cyl('amber', s * 1.1, 1.52, 3.2, 0.05, 0.05, [H, 0, 0]);
    for (const q of [-1.55, -2.95]) { wheel(a, s * 1.0, 0.58, q, 0.58, 0.42, s); a.box('dark', s * 0.6, 0.66, q, 0.3, 0.1, 1); } a.box('black', s, 0.62, -3.72, 0.46, 0.5, 0.03);
    a.cyl(G, s * 1.0, 0.82, -0.35, 0.27, 0.9, [H, 0, 0], 0.27, 20).cyl('steel', s * 1.0, 1.1, -0.1, 0.05, 0.05); for (const q of [-0.7, 0]) a.torus('steel', s * 1.0, 0.82, q, 0.28, 0.015);
    for (let i = 0; i < 3; i++) a.box('wood', s * 1.2, 1.42 + i * 0.22, -1.7, 0.05, 0.2, 4.1); for (let i = 0; i < 5; i++) a.box('dark', s * 1.235, 1.62, -3.6 + i * 0.95, 0.03, 0.72, 0.07); a.box('red', s * 0.95, 1.16, -3.8, 0.16, 0.1, 0.04);
  }
  a.box('wood', 0, 1.26, -1.7, 2.4, 0.1, 4.1); for (let i = 0; i < 3; i++) for (const q of [0.36, -3.74]) a.box('wood', 0, 1.42 + i * 0.22, q, 2.4, 0.2, 0.05); a.box('steel', 0, 1.18, -3.8, 2.4, 0.06, 0.05);
  // тент на дугах: провисает между ними
  const arch = (w: number, h: number): [number, number][] => [[-w, 1.96], [-w, 2.45], [-w * 0.94, 2.72], [-w * 0.72, h - 0.08], [-w * 0.35, h], [w * 0.35, h], [w * 0.72, h - 0.08], [w * 0.94, 2.72], [w, 2.45], [w, 1.96]];
  for (let i = 0; i < 4; i++) { const q0 = -3.72 + i * 1.02; a.front('burlap', arch(1.2, 2.96), q0, q0 + 0.14, 0.015).front('burlap', arch(1.16, 2.9), q0 + 0.1, q0 + 1.06, 0.01); }
  a.front('burlap', arch(1.2, 2.96), 0.26, 0.4, 0.015).front('black', arch(0.98, 2.74), -3.76, -3.71, 0.001);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) a.cyl('dark', s * 1.225, 1.98, -3.5 + i * 0.52, 0.012, 0.22);
}
