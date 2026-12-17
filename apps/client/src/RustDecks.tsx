// Ярусы Ржавого Брода: помосты, нос и корма, трапы, перила, рубка с балконом, терраса на крыше, кафетерий на мосту.
// Где ходят и обо что упираются — packages/shared/src/rustford.ts (DECKS, DECK_STAIRS, DECK_RAILS)
import * as THREE from 'three';
import { BARGES, DECKS, DECK_RAILS, DECK_STAIRS } from '@db/shared';
import { Build, type Mat } from './Vault';
import { Local, on } from './Points';

const H = Math.PI / 2;
const at = (b: Build, x: number, y: number, z: number, yaw = 0) => new Local(b, x, y, z, yaw);
/** Труба между двумя точками */
const tube = (b: Build, m: Mat, p: [number, number, number][], r = 0.03) => b.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(a => new THREE.Vector3(...a))), p.length * 6, r, 6), [0, 0, 0]);
/** Спасательный круг: белый с красным, на стене (yaw — куда лицом) */
const buoy = (b: Build, x: number, y: number, z: number, yaw: number) => { const o = at(b, x, y, z, yaw); o.ring('cream', 0, 0, 0.05, 0.3, 0.075); for (let i = 0; i < 4; i++) { const a = i * H + H / 2; o.box('red', Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.05, 0.17, 0.16, 0.165, [0, 0, a]); } };
/** Раструб вентиляции */
const cowl = (b: Build, x: number, y: number, z: number, yaw: number) => { const o = at(b, x, y, z, yaw); o.cyl('cream', 0, 0.5, 0, 0.17, 1).ball('cream', 0, 1.05, 0, 0.24).cyl('cream', 0, 1.1, 0.2, 0.2, 0.26, [H, 0, 0], 0.3).cyl('red', 0, 1.1, 0.335, 0.26, 0.01, [H, 0, 0]).cyl('rust', 0, 0.04, 0, 0.24, 0.08); };
const chest = (o: Local, m: Mat = 'wood') => { o.box(m, 0, 0.24, 0, 0.95, 0.44, 0.55).cyl(m, 0, 0.46, 0, 0.275, 0.95, [0, 0, H]); for (const x of [-0.34, 0.34]) o.box('dark', x, 0.25, 0.281, 0.06, 0.46, 0.015).ring('dark', x, 0.46, 0, 0.278, 0.012, [0, H, 0]); o.box('copper', 0, 0.42, 0.285, 0.12, 0.15, 0.03); };

/** Нос баржи в плане: от прямых бортов до форштевня */
function bowShape(w: number, l: number) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.quadraticCurveTo(-w / 2, l * 0.6, 0, l); s.quadraticCurveTo(w / 2, l * 0.6, w / 2, 0); s.closePath(); return s; }

export function decks(b: Build) {
  for (const d of DECKS) {
    const cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2, w = d.x1 - d.x0, l = d.z1 - d.z0; if (d.id === 'wheel') continue;
    if (d.id.endsWith('_bow')) {   // полубак во всю ширину носа
      const g = BARGES[d.id === 'west_bow' ? 0 : 1], bw = g.x1 - g.x0, bx = (g.x0 + g.x1) / 2;
      b.add(d.id === 'west_bow' ? 'red' : 'teal', new THREE.ExtrudeGeometry(bowShape(bw - 0.3, 8.85), { depth: d.y - 0.05, bevelEnabled: false, curveSegments: 12 }), [bx, 0, g.z0], [-H, 0, 0]);
      b.add('deck', new THREE.ExtrudeGeometry(bowShape(bw - 0.36, 8.8), { depth: 0.05, bevelEnabled: false, curveSegments: 12 }), [bx, d.y - 0.05, g.z0], [-H, 0, 0]);
      b.box('rust', bx, d.y - 0.03, g.z0 + 0.04, bw - 0.1, 0.12, 0.12); for (let x = g.x0 + 1.2; x < g.x1; x += 1.97) b.box('rust', x, d.y / 2, g.z0 + 0.03, 0.09, d.y, 0.07);
      for (const x of [bx - 8, bx + 8.4]) b.box('dark', x, 0.5, g.z0 + 0.03, 0.7, 0.8, 0.03).box('rust', x, 0.5, g.z0 + 0.05, 0.56, 0.66, 0.03).cyl('copper', x + 0.2, 0.5, g.z0 + 0.1, 0.03, 0.08, [H, 0, 0]);   // лючки в форпик
      for (const s of [-1, 1]) if (s < 0 || true) { const a = s < 0 ? g.x0 + 0.3 : d.x1, c = s < 0 ? d.x0 : g.x1 - 0.3; rail(b, a, g.z0, c, g.z0, d.y); }
      continue;
    }
    if (d.t) { b.box('wood', cx, d.y - d.t / 2, cz, w, d.t, l).box('rust', cx, d.y - d.t, cz, w + 0.06, 0.06, l + 0.06); for (let x = d.x0 + 0.3; x < d.x1; x += 0.3) b.box('dark', x, d.y + 0.001, cz, 0.012, 0.004, l); continue; }
    const m: Mat = d.id === 'west_hold' ? 'wood' : d.id.startsWith('west') ? 'red' : 'teal';
    b.box(m, cx, d.y / 2 - 0.03, cz, w - 0.06, d.y - 0.06, l - 0.06).box(d.id === 'west_hold' ? 'wood' : 'deck', cx, d.y - 0.03, cz, w, 0.06, l);
    for (let x = d.x0; x <= d.x1 + 0.01; x += w / Math.round(w / 1.6)) for (const z of [d.z0, d.z1]) b.box('rust', x, d.y / 2, z, 0.08, d.y, 0.1); for (const z of [d.z0, d.z1]) b.box('rust', cx, d.y - 0.04, z, w, 0.1, 0.1); for (const x of [d.x0, d.x1]) b.box('rust', x, d.y - 0.04, cz, 0.1, 0.1, l);
    if (d.id === 'west_hold') for (let x = d.x0 + 0.25; x < d.x1; x += 0.25) b.box('dark', x, d.y + 0.001, cz, 0.012, 0.004, l);
  }
  for (const s of DECK_STAIRS) {   // ступени на двух косоурах
    const X = s.axis === 'x', l = X ? s.x1 - s.x0 : s.z1 - s.z0, w = X ? s.z1 - s.z0 : s.x1 - s.x0, top = Math.max(s.a, s.b), n = Math.max(3, Math.round(top / 0.24)), k = Math.atan2(s.b - s.a, l), L = Math.hypot(l, top), cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = s.a + (s.b - s.a) * t; b.box('steel', X ? s.x0 + l * t : cx, y - 0.02, X ? cz : s.z0 + l * t, X ? l / n + 0.03 : w - 0.08, 0.05, X ? w - 0.08 : l / n + 0.03).box('yellow', X ? s.x0 + l * t + (s.b > s.a ? -1 : 1) * l / n / 2 : cx, y - 0.015, X ? cz : s.z0 + l * t + (s.b > s.a ? -1 : 1) * l / n / 2, X ? 0.03 : w - 0.1, 0.05, X ? w - 0.1 : 0.03); }
    for (const e of [-1, 1]) { const off = e * (w / 2 - 0.03), rot: [number, number, number] = X ? [0, 0, k] : [-k, 0, 0], px = X ? cx : cx + off, pz = X ? cz + off : cz;
      b.box('rust', px, top / 2 - 0.06, pz, X ? L : 0.06, 0.2, X ? 0.06 : L, rot).box('rail', px, top / 2 + 0.95, pz, X ? L : 0.05, 0.05, X ? 0.05 : L, rot); for (const t of [0.04, 0.5, 0.96]) b.box('rail', X ? s.x0 + l * t : px, s.a + (s.b - s.a) * t + 0.47, X ? pz : s.z0 + l * t, 0.045, 0.95, 0.045); }
  }
  for (const [x0, z0, x1, z1, y] of DECK_RAILS) if (y !== 1.1 || z0 !== -338) rail(b, x0, z0, x1, z1, y); else rail(b, x0, z0, x1, z1, y);
  wheelhouse(b); westCargo(b); eastCargo(b); names(b);
}
/** Леер: стойки, поручень, две нитки троса */
function rail(b: Build, x0: number, z0: number, x1: number, z1: number, y: number) {
  const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.4)), X = Math.abs(x1 - x0) > Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (l < 0.1) return;
  for (let i = 0; i <= n; i++) b.box('rail', x0 + (x1 - x0) * i / n, y + 0.5, z0 + (z1 - z0) * i / n, 0.05, 1, 0.05); b.box('rail', cx, y + 1, cz, X ? l : 0.06, 0.05, X ? 0.06 : l); for (const h of [0.35, 0.68]) b.box('steel', cx, y + h, cz, X ? l : 0.02, 0.02, X ? 0.02 : l);
}
/** Рубка «Речника»: нижняя каюта, балкон, ходовой мостик с окнами, труба, мачта с огнями, трап на балкон */
function wheelhouse(b: Build) {
  const r = on(b, 475, -335);
  r.box('cream', 0, 1.5, 0, 7, 3, 4).box('red', 0, 0.2, 0, 7.06, 0.4, 4.06).box('red', 0, 2.86, 0, 7.05, 0.1, 4.05).box('rust', 0, 3.04, 0, 8, 0.1, 5).box('wood', 0, 3.11, 0, 7.9, 0.04, 4.9);
  for (const x of [-3.2, -1, 1.2, 3.2]) for (const z of [-2.35, 2.35]) r.box('rust', x, 2.85, z * 0.94, 0.06, 0.3, 0.5, [z > 0 ? 0.7 : -0.7, 0, 0]);
  for (const x of [-2.4, 2.4]) r.cyl('black', x, 1.75, 2.01, 0.28, 0.03, [H, 0, 0]).ring('copper', x, 1.75, 2.02, 0.3, 0.045); r.box('wood', 0, 1, 2.02, 0.95, 2, 0.05).box('dark', 0, 2.04, 2.03, 1.1, 0.08, 0.08).cyl('copper', 0, 1.5, 2.05, 0.15, 0.02, [H, 0, 0]).ball('copper', 0.34, 1, 2.07, 0.04);
  r.box('cream', 0, 3.65, 0, 5, 1.05, 3.4).box('red', 0, 4.15, 0, 5.04, 0.07, 3.44).box('cream', 0, 5.52, 0, 5, 0.5, 3.4).box('rust', 0, 5.83, 0, 6, 0.12, 4.4).box('cream', 0, 5.74, 2.1, 6, 0.16, 0.06).box('cream', 0, 5.74, -2.1, 6, 0.16, 0.06);   // мостик
  for (const z of [-1.67, 1.67]) { for (let i = 0; i <= 4; i++) r.box('wood', -2.45 + i * 1.225, 4.72, z, 0.12, 1.15, 0.08); r.box('glass', 0, 4.72, z, 4.9, 1.1, 0.02); } for (const x of [-2.47, 2.47]) { for (const z of [-1.64, 0, 1.64]) r.box('wood', x, 4.72, z, 0.08, 1.15, 0.12); r.box('glass', x, 4.72, 0, 0.02, 1.1, 3.3); }
  r.box('wood', 0.6, 4.1, -0.9, 1.6, 0.3, 0.6).cyl('wood', 0, 4.75, -1.1, 0.05, 1.1).ring('wood', 0, 4.85, -1, 0.42, 0.035); for (let i = 0; i < 4; i++) r.box('wood', 0, 4.85, -1, 1.05, 0.03, 0.03, [0, 0, i * Math.PI / 4]); r.box('amber', 1, 4.28, -0.75, 0.3, 0.12, 0.06).box('dark', -1.6, 4.6, 1, 0.9, 1.4, 0.5);   // штурвал и пульт за стеклом
  r.cyl('red', -2.1, 7.1, -0.9, 0.5, 2.5, undefined, 0.46, 20).cyl('cream', -2.1, 7.5, -0.9, 0.485, 0.36, undefined, 0.48, 20).cyl('black', -2.1, 8.3, -0.9, 0.5, 0.5, undefined, 0.52, 20).cyl('black', -2.1, 8.56, -0.9, 0.4, 0.02).cyl('steel', -1.3, 6.6, -0.9, 0.05, 1.4).cyl('copper', -1.3, 7.35, -0.9, 0.08, 0.2, undefined, 0.12);
  r.cyl('steel', 1.6, 8.3, -0.4, 0.07, 5).box('steel', 1.6, 9.2, -0.4, 2.2, 0.05, 0.05).ball('amber', 1.6, 10.9, -0.4, 0.12).ball('red', 0.55, 9.3, -0.4, 0.08).ball('cold', 2.65, 9.3, -0.4, 0.08).box('tech', 1.6, 8.1, -0.2, 0.5, 0.35, 0.3).cyl('cold', 1.6, 8.1, -0.02, 0.13, 0.05, [H, 0, 0]);
  tube(b, 'black', [[476.6, 10.6, -335.4], [477.5, 6.6, -339], [478.4, 2.2, -346]], 0.014); tube(b, 'black', [[476.6, 10.6, -335.4], [477, 6, -328], [477.2, 4, -321]], 0.014);
  for (let i = 1; i < 12; i++) { const k = i / 12; b.add((['red', 'yellow', 'cream', 'blue', 'green'] as Mat[])[i % 5], new THREE.ConeGeometry(0.17, 0.34, 3), [476.6 + 1.8 * k, 10.35 - 8.4 * k - Math.sin(k * 3.14) * 0.2, -335.4 - 10.6 * k], [Math.PI, 0, 0]); }   // флажки к носу
  for (let y = 0.35; y < 4.2; y += 0.33) b.box('steel', 479.1, y, -336, 0.04, 0.045, 0.5); for (const s of [-0.27, 0.27]) { b.box('rail', 479.1, 2.1, -336 + s, 0.06, 4.2, 0.06); for (const y of [0.6, 2.4]) b.box('rail', 478.8, y, -336 + s, 0.6, 0.05, 0.05); }   // трап на балкон
  buoy(b, 473.9, 3.66, -333.28, 0); buoy(b, 478.54, 1.7, -334.2, H); cowl(b, 471.5, 3.13, -333.1, 0.6);
  chest(at(b, 478.4, 3.13, -333.05, 0)); const d = at(b, 476.2, 3.13, -333); d.box('wood', 0, 0.25, 0, 0.5, 0.5, 0.4).cyl('copper', 0, 0.62, 0, 0.1, 0.24).cyl('glass', 0, 0.62, 0, 0.105, 0.2);
}
/** Запад: лодка и столик на корме, помост с грузом под навесом, сети и ловушки, брашпиль, лебёдка */
function westCargo(b: Build) {
  const t = at(b, 470.5, 1.2, -292.7); for (const x of [-1.3, 1.3]) t.box('wood', x, 0.2, 0, 0.12, 0.4, 1.4);   // лодка на кильблоках, настоящие обводы
  const s = new THREE.Shape(); s.moveTo(-2.1, -0.55); s.lineTo(0.9, -0.72); s.quadraticCurveTo(1.9, -0.6, 2.3, 0); s.quadraticCurveTo(1.9, 0.6, 0.9, 0.72); s.lineTo(-2.1, 0.55); s.closePath();
  b.add('blue', new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.1, bevelSegments: 2 }).scale(0.94, 0.94, 1), [470.5, 1.62, -292.7], [-H, 0, 0]); b.add('wood', new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }).scale(0.9, 0.86, 1), [470.5, 2.15, -292.7], [-H, 0, 0]); b.add('cream', new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).scale(0.99, 1.02, 1), [470.5, 2.09, -292.7], [-H, 0, 0]);
  for (const x of [-1.2, 0.1, 1.2]) t.box('wood', x, 1.02, 0, 0.28, 0.05, 1.16); t.box('wood', 0, 1.09, 0.25, 3.2, 0.04, 0.07, [0, 0.08, 0]).box('wood', 0, 1.09, -0.2, 3.2, 0.04, 0.07, [0, -0.06, 0]);
  const c = at(b, 476.4, 1.2, -292.4); c.cyl('wood', 0, 0.72, 0, 0.44, 0.05, undefined, 0.44, 20).cyl('dark', 0, 0.36, 0, 0.05, 0.7).cyl('dark', 0, 0.02, 0, 0.26, 0.04).cyl('steel', 0, 1.5, 0, 0.025, 1.6).cyl('red', 0, 2.2, 0, 1.2, 0.36, undefined, 0.05, 8).cyl('cream', 0.15, 0.79, 0.1, 0.04, 0.09); for (const a of [0.6, 2.7, 4.6]) c.cyl('wood', Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85, 0.2, 0.44);   // столик под зонтом
  // помост: груз под брезентом, навес, бочки с водой
  const h = at(b, 469.4, 0.9, -319.6); h.box('wood', 0, 0.06, 0, 2.5, 0.12, 1.7).box('green', 0, 0.5, 0, 2.3, 0.78, 1.5).box('green', -0.1, 0.94, 0, 1.7, 0.16, 1.2); for (const x of [-0.7, 0.05, 0.8]) h.box('burlap', x, 0.52, 0, 0.04, 0.94, 1.56).box('burlap', x, 0.95 + (x < 0.7 ? 0.08 : -0.04), 0, 0.04, 0.02, 1.3);
  for (const [x, z] of [[467.2, -321.7], [473.3, -321.7], [467.2, -316.6], [473.3, -316.6]]) b.box('rust', x, 2.1, z, 0.09, 2.5, 0.09); b.box('roofR', 470.25, 3.4, -319.15, 7, 0.05, 6, [0.06, 0, 0]).box('rust', 470.25, 3.24, -321.7, 6.6, 0.08, 0.08).box('rust', 470.25, 3.34, -316.6, 6.6, 0.08, 0.08).sphere('lamp', 470.3, 3.12, -319.2, 0.08).cyl('black', 470.3, 3.25, -319.2, 0.01, 0.2);
  // ящики с сетью и ловушками вместо грядки
  const n = on(b, 478.6, -318.4); n.box('crateBox', -0.35, 0.3, 0, 0.85, 0.6, 1.1).box('burlap', -0.35, 0.64, 0, 0.75, 0.1, 1); for (let i = 0; i < 5; i++) n.ball(i % 2 ? 'orange' : 'cream', -0.6 + (i % 3) * 0.25, 0.73, -0.35 + i * 0.17, 0.08);
  for (const y of [0.22, 0.66]) { n.ring('steel', 0.45, y, 0.36, 0.2, 0.012).ring('steel', 0.45, y, -0.36, 0.2, 0.012).ring('steel', 0.45, y, 0, 0.2, 0.012); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; n.box('steel', 0.45 + Math.cos(a) * 0.2, y + Math.sin(a) * 0.2, 0, 0.012, 0.012, 0.74); } }
  winch(at(b, 477, 1.1, -340.6)); chest(at(b, 473, 1.1, -339.75, 0.12)); cowl(b, 482, 1.1, -339.4, Math.PI + 0.4); for (let i = 0; i < 4; i++) b.torus('burlap', 474.6, 1.18 + i * 0.12, -341, 0.36 - (i % 2) * 0.03, 0.065, [H, 0, 0]);
  buoy(b, 466.5, 0.75, -312, H); cowl(b, 467.3, 0, -328.5, H); cowl(b, 467.3, 0, -306.4, H);
  // выносная стрела с сетью у левого борта
  b.cyl('yellow', 467.2, 2.2, -308, 0.12, 4.4).box('yellow', 465.6, 4.2, -308, 4.4, 0.14, 0.14, [0, 0, -0.32]).cyl('steel', 463.7, 3.4, -308, 0.015, 2.8); for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; b.box('burlap', 463.7 + Math.cos(a) * 0.4, 1.5, -308 + Math.sin(a) * 0.4, 0.02, 1.2, 0.02, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); } b.torus('steel', 463.7, 2.05, -308, 0.68, 0.025, [H, 0, 0]);
}
/** Брашпиль: барабан на станинах, цепь в клюз */
function winch(o: Local) { for (const x of [-0.75, 0.75]) o.box('rust', x, 0.35, 0, 0.14, 0.7, 0.9); o.cyl('steel', 0, 0.55, 0, 0.1, 1.8, [0, 0, H]).cyl('rust', -0.3, 0.55, 0, 0.3, 0.5, [0, 0, H]).cyl('rust', 0.35, 0.55, 0, 0.3, 0.4, [0, 0, H]).cyl('yellow', 0.98, 0.55, 0, 0.26, 0.08, [0, 0, H]); for (let i = 0; i < 9; i++) o.ring('dark', -0.3, 0.2 - i * 0.02, -0.5 - i * 0.16, 0.07, 0.022, i % 2 ? [H, 0, 0] : [0, H, 0]); }
/** Восток: терраса на крыше Никитичны, груз на корме, брашпиль */
function eastCargo(b: Build) {
  const p = at(b, 518.6, 1.2, -292.6); p.box('crateBox', -0.6, 0.4, 0, 1.1, 0.8, 1.4).box('green', 0.6, 0.35, 0.1, 1.1, 0.7, 1.2).box('crateBox', 0.5, 0.88, 0, 0.8, 0.36, 0.9).box('dark', -0.6, 0.4, 0.71, 1.12, 0.06, 0.02).box('steel', 0.6, 0.5, 0.71, 0.14, 0.16, 0.03); for (let i = 0; i < 5; i++) b.torus('burlap', 523.6, 1.28 + i * 0.13, -292.4, 0.45 - (i % 2) * 0.03, 0.07, [H, 0, 0]);
  winch(at(b, 523, 1.1, -340.6)); cowl(b, 528, 1.1, -339.4, Math.PI - 0.4); cowl(b, 533, 0, -322.5, -H); buoy(b, 533.5, 0.75, -304, -H);
  // терраса: столик, шезлонг, тент, подзорная труба, ящик с рассадой
  for (const [x, z] of [[525.4, -317.1], [525.4, -311.15], [532.6, -317.1], [532.6, -309.8]]) b.box('rust', x, 1.45, z, 0.1, 2.9, 0.1);
  const t = at(b, 528.4, 2.95, -315); t.cyl('wood', 0, 0.72, 0, 0.45, 0.05, undefined, 0.45, 20).cyl('dark', 0, 0.36, 0, 0.05, 0.7).cyl('dark', 0, 0.02, 0, 0.26, 0.04).cyl('green', 0.1, 0.86, 0, 0.04, 0.22).cyl('glass', -0.15, 0.8, 0.1, 0.04, 0.12); for (const a of [0.3, 3.4]) t.cyl('wood', Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85, 0.2, 0.44);
  const d = at(b, 531.4, 2.95, -314, -H); d.box('wood', 0, 0.3, 0, 0.7, 0.05, 1.3).box('orange', 0, 0.34, 0.05, 0.6, 0.04, 1.2).box('orange', 0, 0.62, -0.78, 0.6, 0.04, 0.75, [0.95, 0, 0]); for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.5]) d.box('wood', x, 0.14, z, 0.05, 0.3, 0.05);
  const c = at(b, 531.6, 2.95, -316.5); c.box('crateBox', 0, 0.22, 0, 0.8, 0.44, 0.5).box('dark', 0, 0.3, 0.255, 0.3, 0.1, 0.01);
  const g = at(b, 526.1, 2.95, -316.4, -2.3); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.box('wood', Math.cos(a) * 0.2, 0.6, Math.sin(a) * 0.2, 0.04, 1.25, 0.04, [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]); } g.cyl('copper', 0, 1.28, 0.1, 0.055, 0.8, [H - 0.12, 0, 0], 0.075);
  for (let x = 525.5; x < 530; x += 0.7) b.box('crateBox', x, 3.07, -311.2, 0.6, 0.24, 0.28).box('soil', x, 3.19, -311.2, 0.54, 0.02, 0.22); for (let i = 0; i < 14; i++) b.cyl('leaf', 525.35 + i * 0.32, 3.34, -311.2 + (i % 2) * 0.08, 0.09, 0.32, undefined, 0.01, 5);
  for (const [x, z] of [[525.4, -317.1], [532.6, -317.1], [525.4, -312.6], [532.6, -312.6]]) b.box('wood', x, 4.1, z, 0.07, 2.3, 0.07); b.box('orange', 529, 5.2, -314.85, 7.5, 0.04, 4.8, [0.05, 0, 0]);
  chest(on(b, 526.6, -334.4, -H)); // сундук у контейнера-жилья
}
/** Имена на бортах и осадочные марки у носа */
function names(b: Build) { for (let i = 0; i < 2; i++) { const g = BARGES[i]; for (const x of [g.x0 - 0.04, g.x1 + 0.04]) for (let k = 0; k < 5; k++) b.box('cream', x, -0.5 + k * 0.22, g.z0 + 1.4, 0.02, 0.05, 0.22); } }

/** Кафетерий Чайницы Раи на мосту: открытая стойка к гостям, навес, витрина, самовар */
export function cafe(b: Build) {
  const c = on(b, 495, -321.5);
  c.box('wood', 0, 0.03, 0, 2.7, 0.06, 8.4).box('cream', -1.28, 1.55, 0, 0.14, 2.95, 8.4).box('teal', -1.2, 0.55, 0, 0.03, 1, 8.2); for (const z of [-4.12, 4.12]) c.box('cream', 0, 1.55, z, 2.6, 2.95, 0.14).box('teal', 0, 0.55, z, 2.62, 1, 0.17).box('rust', 0, 1.08, z, 2.64, 0.05, 0.19);
  for (const z of [-4.1, -0.9, 2.85, 4.1]) c.box('rust', 1.28, 1.5, z, 0.12, 3, 0.12); c.box('rust', 1.28, 2.95, 0, 0.14, 0.16, 8.4).box('roofR', -0.05, 3.2, 0, 3.1, 0.06, 8.9, [0, 0, 0.06]).box('wood', 0, 3.04, 0, 2.6, 0.04, 8.3);
  for (let i = 0; i < 11; i++) c.box(i % 2 ? 'cream' : 'red', 1.95, 2.72, -4 + i * 0.8, 1.4, 0.03, 0.8, [0, 0, -0.28]).box(i % 2 ? 'cream' : 'red', 2.62, 2.43, -4 + i * 0.8, 0.02, 0.2, 0.8);   // полосатый навес
  c.box('teal', 1.15, 0.5, -0.6, 0.5, 0.96, 6.85).box('wood', 1.2, 1.03, -0.6, 0.78, 0.06, 6.95).box('steel', 1.46, 0.16, -0.6, 0.05, 0.05, 6.6); for (let z = -3.7; z < 2.6; z += 0.72) c.box('cream', 1.41, 0.56, z, 0.02, 0.66, 0.56);
  c.box('glass', 1.2, 1.3, -3, 0.5, 0.46, 1.3).box('steel', 1.2, 1.54, -3, 0.54, 0.03, 1.34).box('wood', 1.2, 1.1, -3, 0.48, 0.04, 1.2); for (let i = 0; i < 6; i++) c.ball(i % 2 ? 'crust' : 'orange', 1.1 + (i % 2) * 0.18, 1.17, -3.45 + i * 0.18, 0.07);   // витрина с выпечкой
  c.cyl('copper', 1.15, 1.34, 1.9, 0.17, 0.46, undefined, 0.21).cyl('copper', 1.15, 1.62, 1.9, 0.2, 0.1, undefined, 0.08).cyl('copper', 1.15, 1.72, 1.9, 0.05, 0.12).box('copper', 1.42, 1.24, 1.9, 0.16, 0.04, 0.04).cyl('steel', 1.15, 1.08, 1.9, 0.24, 0.04); for (const z of [0.9, 1.15, 1.4]) c.cyl('cream', 1.25, 1.11, z, 0.045, 0.1);   // самовар
  for (const y of [1.45, 1.9, 2.35]) { c.box('wood', -1.06, y, -0.4, 0.3, 0.04, 6.6); for (let i = 0; i < 17; i++) if ((i * 7 + y * 20) % 5 > 1) c.cyl((['cream', 'green', 'copper', 'red', 'tech'] as Mat[])[(i + Math.round(y * 4)) % 5], -1.06, y + 0.12, -3.5 + i * 0.38, 0.06, 0.2); }
  c.box('tech', -0.9, 0.45, 2.6, 0.6, 0.9, 1.2).cyl('black', -0.9, 0.92, 2.35, 0.17, 0.03).cyl('black', -0.9, 0.92, 2.85, 0.17, 0.03).cyl('tech', -0.9, 1.04, 2.85, 0.14, 0.22).cyl('rust', -0.95, 2.2, 2.35, 0.08, 2.3); c.box('cream', -0.95, 0.9, -3.4, 0.6, 1.8, 0.8).box('steel', -0.63, 1.1, -3.1, 0.04, 0.3, 0.04);
  c.box('black', 1.36, 1.95, 3.45, 0.04, 1.1, 0.8).box('wood', 1.35, 1.95, 3.45, 0.03, 1.2, 0.9); for (let i = 0; i < 5; i++) c.box('cream', 1.385, 2.3 - i * 0.17, 3.4, 0.01, 0.035, 0.5 - (i % 2) * 0.14);   // меню мелом
  for (const z of [-2.6, -1.3, 0, 1.3]) c.cyl('steel', 2.05, 0.36, z, 0.04, 0.72).cyl('red', 2.05, 0.75, z, 0.19, 0.08).cyl('dark', 2.05, 0.02, z, 0.2, 0.04); for (const z of [-2.4, 0.6]) c.cyl('black', 0.4, 2.85, z, 0.01, 0.35).cyl('dark', 0.4, 2.62, z, 0.2, 0.14, undefined, 0.05).ball('lamp', 0.4, 2.55, z, 0.08);
  for (const z of [-325.6, -318.2]) { const t = on(b, 499.4, z); t.cyl('wood', 0, 0.73, 0, 0.45, 0.05, undefined, 0.45, 20).cyl('steel', 0, 0.36, 0, 0.04, 0.72).cyl('dark', 0, 0.02, 0, 0.26, 0.04).cyl('cream', 0.14, 0.8, 0.1, 0.045, 0.1).cyl('copper', -0.1, 0.8, -0.1, 0.07, 0.1); }
  // на месте кадки: ящики, бочонок, кнехт с канатом — палубный груз
  const g = on(b, 505.8, -317, 0.2); g.box('crateBox', -0.4, 0.4, -0.3, 1, 0.8, 1.1).box('green', 0.55, 0.3, -0.35, 0.8, 0.6, 1).box('crateBox', 0.5, 0.75, -0.4, 0.6, 0.3, 0.7).cyl('wood', 0.45, 0.42, 0.6, 0.3, 0.84).ring('dark', 0.45, 0.2, 0.6, 0.305, 0.02, [H, 0, 0]).ring('dark', 0.45, 0.64, 0.6, 0.305, 0.02, [H, 0, 0]).box('burlap', -0.4, 0.95, -0.3, 0.8, 0.28, 0.6, [0, 0.3, 0]); for (let i = 0; i < 4; i++) g.ring('burlap', -0.45, 0.07 + i * 0.11, 0.65, 0.32, 0.06, [H, 0, 0]);
}
