// Биплан ДОСААФ — своя модель: фюзеляж по сечениям, крылья с профилем, звезда мотора, лопасти. Подходящей CC0-модели биплана не нашлось.
// Оба разбирают на запчасти: у первого нижнее крыло снято и лежит рядом, у второго ободрана обшивка хвоста и конца крыла.
import * as THREE from 'three';
import type { Build, Mat, V3 } from './Vault';

type Sec = [z: number, y: number, rx: number, ry: number];
const HULL: Sec[] = [[2.9, 1.65, 0.8, 0.84], [2.2, 1.7, 0.84, 0.95], [1.2, 1.76, 0.85, 1.02], [0, 1.78, 0.8, 0.98], [-1.2, 1.8, 0.66, 0.82], [-2.2, 1.84, 0.52, 0.64], [-3.4, 1.9, 0.35, 0.46], [-4.6, 1.97, 0.18, 0.3], [-5.1, 2, 0.05, 0.16]];
const COWL: Sec[] = [[4.05, 1.62, 0.66, 0.66], [3.98, 1.62, 0.76, 0.76], [3.75, 1.62, 0.83, 0.83], [3.2, 1.63, 0.85, 0.86], [2.95, 1.64, 0.83, 0.85]];
const CABIN: Sec[] = [[2.35, 2.45, 0.42, 0.05], [2, 2.5, 0.52, 0.4], [1.5, 2.52, 0.55, 0.52], [0.8, 2.52, 0.52, 0.5], [0.1, 2.5, 0.4, 0.3], [-0.5, 2.46, 0.2, 0.08]];
/** Обшивка по сечениям: чуть прямоугольнее эллипса */
function loft(secs: Sec[], seg = 24) {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [], pw = (v: number) => Math.sign(v) * Math.abs(v) ** 0.86;
  for (const [z, y, rx, ry] of secs) for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + i / seg * Math.PI * 2; pos.push(pw(Math.cos(a)) * rx, y + pw(Math.sin(a)) * ry, z); uv.push(i / seg * Math.PI * (rx + ry) / 2, z / 2); }
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < seg; i++) { const a = s * (seg + 1) + i, b = a + seg + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; for (let s = 0; s < secs.length; s++) { const a = s * (seg + 1), b = a + seg, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }   // шов снизу гладкий
  return g;
}
/** Профиль крыла (хорда c, толщина t), вытянутый вдоль x на len от нуля; носок в +z */
function wing(c: number, t: number, len: number) {
  const top: THREE.Vector2[] = [], low: THREE.Vector2[] = []; for (let i = 0; i <= 10; i++) { const u = i / 10, h = 2.6 * t * (Math.sqrt(u) * 0.6 - u * 0.6 + 0.24 * u * (1 - u)); top.push(new THREE.Vector2(-(c / 2 - u * c), h + 0.012)); if (i) low.push(new THREE.Vector2(-(c / 2 - u * c), -h * 0.3 - 0.012)); }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...top, ...low.reverse()]), { depth: len, bevelEnabled: false }); g.rotateY(Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2); return g;
}
const HP = Math.PI / 2;
export function biplane(b: Build, x: number, y: number, z: number, yaw: number, kind: number) {
  const tilt = new THREE.Matrix4().makeTranslation(0, 0, 2).multiply(new THREE.Matrix4().makeRotationX(-0.135)).multiply(new THREE.Matrix4().makeTranslation(0, 0, -2));   // стоит на хвостовом колесе
  const put = (m: Mat, g: THREE.BufferGeometry, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(1, 1, 1)).premultiply(tilt)); b.add(m, plain(q), [x, y, z], [0, yaw, 0]); };
  const plain = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]); return o; };
  const rod = (m: Mat, a: V3, c: V3, r: number) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...c).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const mid = A.addScaledVector(d, 0.5); put(m, g, [mid.x, mid.y, mid.z]); };
  const ring = (m: Mat, [sz, sy, rx, ry]: Sec, t: number) => { const g = new THREE.TorusGeometry(1, t / rx, 6, 24); g.scale(rx, ry, rx); put(m, g, [0, sy, sz]); };
  const body: Mat = kind ? 'tech' : 'green', trim: Mat = 'red';   // гладкие листы: 'orange' и 'teal' под открытым небом становятся профлистом
  // фюзеляж; у второго хвост ободран до шпангоутов и стрингеров
  if (kind) { put(body, loft(HULL.slice(0, 5))); put(body, loft(HULL.slice(6))); for (const s of HULL.slice(4, 7)) ring('steel', s, 0.025); ring('steel', [-1.7, 1.82, 0.59, 0.73], 0.02); ring('steel', [-2.8, 1.87, 0.435, 0.55], 0.02);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, at = (s: Sec): V3 => [Math.cos(a) * s[2] * 0.98, s[1] + Math.sin(a) * s[3] * 0.98, s[0]]; rod('steel', at(HULL[4]), at(HULL[6]), 0.014); } }
  else put(body, loft(HULL));
  put(trim, loft(COWL)); ring('steel', COWL[0], 0.03); put('dark', new THREE.CylinderGeometry(0.72, 0.72, 0.05, 24), [0, 1.62, 3.9], [HP, 0, 0]);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put('steel', new THREE.CylinderGeometry(0.085, 0.1, 0.3, 10), [Math.sin(a) * 0.42, 1.62 + Math.cos(a) * 0.42, 3.98], [0, 0, -a]); }
  put('steel', new THREE.CylinderGeometry(0.14, 0.2, 0.36, 16), [0, 1.62, 4.12], [HP, 0, 0]); put(trim, new THREE.SphereGeometry(0.13, 16, 10), [0, 1.62, 4.32]);
  // винт: у первого цел, у второго одной лопасти нет
  const sh = new THREE.Shape(); sh.moveTo(-0.05, 0.08); sh.bezierCurveTo(-0.17, 0.5, -0.15, 1.1, -0.06, 1.42); sh.quadraticCurveTo(0, 1.48, 0.06, 1.42); sh.bezierCurveTo(0.1, 1, 0.1, 0.5, 0.05, 0.08);
  for (let i = 0; i < 4; i++) if (!(kind && i === 1)) { const g = new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: false, curveSegments: 8 }); g.rotateY(0.35); put('steel', g, [0, 1.62, 4.26], [0, 0, i * HP + 0.4]); }
  // фонарь кабины с переплётом
  put('black', loft(CABIN)); for (const s of CABIN.slice(1, 5)) ring(body, s, 0.028); rod(body, [0, 2.9, 2], [0, 3.04, 1.5], 0.025); rod(body, [0, 3.04, 1.5], [0, 3.02, 0.8], 0.025);
  // дверь и заплаты на борту
  put(trim, new THREE.BoxGeometry(0.02, 1, 0.7), [0.83, 1.75, 0.4]); put('rust', new THREE.BoxGeometry(0.02, 0.45, 0.6), [-0.84, 1.6, 1.2]);
  // верхнее крыло: одно на оба борта; у второго левый конец — голые нервюры
  const bare = kind ? 2 : 0, y2 = 3.25, z0 = 1.5; put(trim, wing(1.7, 0.2, 11 - bare), [-5.5 + bare, y2, z0]);
  if (bare) { for (let i = 0; i < 5; i++) put('wood', wing(1.66, 0.19, 0.03), [-5.5 + i * 0.45, y2, z0]); rod('wood', [-5.5, y2 + 0.05, z0 + 0.45], [-3.5, y2 + 0.05, z0 + 0.45], 0.03); rod('wood', [-5.5, y2 + 0.03, z0 - 0.4], [-3.5, y2 + 0.03, z0 - 0.4], 0.03); }
  for (const s of [-1, 1]) for (const dz of [0.45, -0.4]) rod('steel', [s * 0.45, 2.6, z0 + dz], [s * 0.7, y2, z0 + dz], 0.03);
  // нижние крылья, стойки и расчалки; у первого правое снято и лежит на земле
  for (const s of [-1, 1]) { const off = !kind && s > 0, L = off ? 0.5 : 3.7, y1 = 1.05; put(body, wing(1.4, 0.17, L), [s > 0 ? 0.7 : -0.7 - L, y1, z0]);
    if (off) { rod('steel', [0.8, 1.3, z0], [3.6, y2, z0], 0.03); continue; }
    for (const dz of [0.4, -0.35]) rod('steel', [s * 3.6, y1, z0 + dz], [s * 3.9, y2, z0 + dz], 0.035); rod('steel', [s * 3.6, y1 + 0.05, z0], [s * 0.8, y2, z0], 0.012); rod('steel', [s * 0.85, y1 + 0.1, z0], [s * 3.9, y2, z0], 0.012); }
  // шасси
  for (const s of [-1, 1]) { put('black', new THREE.TorusGeometry(0.3, 0.12, 10, 24), [s * 1.15, 0.42, 2], [0, HP, 0]); put('steel', new THREE.CylinderGeometry(0.2, 0.2, 0.12, 16), [s * 1.15, 0.42, 2], [0, 0, HP]); rod('steel', [s * 1.1, 0.42, 2], [s * 0.55, 1.05, 2.4], 0.045); rod('steel', [s * 1.1, 0.42, 2], [s * 0.6, 1.0, 1.4], 0.035); }
  rod('steel', [0, 1.75, -4.4], [0, 1.02, -4.6], 0.035); put('black', new THREE.TorusGeometry(0.1, 0.05, 8, 16), [0, 1.02, -4.65], [0, HP, 0]);
  // хвост: стабилизатор с подкосами, киль с рулём
  put(body, wing(1.05, 0.1, 3.8), [-1.9, 2.05, -4.45]); for (const s of [-1, 1]) rod('steel', [s * 0.15, 1.75, -4.4], [s * 1.2, 2.05, -4.45], 0.02);
  const fin = new THREE.Shape(); fin.moveTo(-3.7, 2.2); fin.quadraticCurveTo(-4.1, 3.5, -4.75, 3.65); fin.quadraticCurveTo(-5.35, 3.65, -5.4, 3); fin.lineTo(-5.3, 1.95); fin.lineTo(-4.6, 2);
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.07, bevelEnabled: false }); fg.rotateY(-HP); put(trim, fg, [0.035, 0, 0]);
  if (!kind) { const g = plain(wing(1.4, 0.17, 3.7)); b.add(body, g, [x + 2.1, y + 0.06, z - 1.6], [0, 0.25, 0]); }
}
