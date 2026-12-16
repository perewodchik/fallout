// Лампы уровней. Число точечных источников на сцене постоянное: three собирает шейдеры под количество ламп, и если оно меняется при
// переходе между уровнями, все материалы пересобираются — игра замирала на несколько секунд. Поэтому лампы одни и те же, а при смене
// уровня они переезжают и меняют цвет; сверх того считаются только ближайшие (budget). Прогрев (Warmup) собирает шейдеры и загружает текстуры всех уровней заранее.
import { useEffect, useMemo, useRef } from 'react';
import { extend, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { levelAt, V156, V189 } from '@db/shared';
import { net } from './net';
import { combatUI } from './combat';

/** x, y, z, сила, дальность, цвет, спад, имя — именованными управляют компоненты (ядро «Опекуна», реактор) */
type L = [number, number, number, number, number, string, number?, string?];
const WARM = '#ffe8c4', LAMP = '#ffd9a0';
const LEVELS: Record<number, L[]> = {
  1: [[-10, 5.4, -5, 24, 18, '#fff0d8', 1.5], [10, 5.4, -5, 24, 18, '#fff0d8', 1.5], [-10, 5.4, 5, 24, 18, '#fff0d8', 1.5], [10, 5.4, 5, 24, 18, '#fff0d8', 1.5], [0, 5.6, -1, 26, 15, '#fff3dc', 1.5], [0, 4.5, -8.6, 12, 10, '#ffb000'],
    [-11, 3.2, 15.4, 12, 12, '#cfe0ff'], [0, 3.2, 15.4, 9, 9, '#dfe9ff'], [11, 3.2, 15.4, 12, 12, LAMP], [0, 4, -24, 22, 18, '#fff0d0', 1.4]],   // последняя — дневной свет из пещеры
  2: [...[143, 152, 161, 171, 179].map((x): L => [x, 3.1, 0, 8, 10, WARM, 1.5]), [149, 3, 6, 7, 10, LAMP], [158, 3, 6, 7, 10, LAMP], [168.5, 3, 6, 9, 9, '#e6f4ff'], [155, 3.1, -7, 10, 12, WARM], [165.5, 3.1, -7.5, 9, 11, WARM], [183.4, 2.3, 0, 4, 5, '#fff0d0']],
  3: [[72.5, 3.5, 9.5, 11, 12, '#cfe9ff', 1.5], [81.5, 3.5, 9.5, 10, 11, '#cfe9ff', 1.5], [88.5, 3.3, 10, 7, 10, LAMP], [99, 3.3, 10, 7, 10, LAMP], [106.2, 4.6, 10, 8, 7, '#fff0d0'], [77.6, 2.2, 8.8, 9, 11, '#58d8ff', 1.5, 'core'], [94, 2.6, 29.5, 34, 18, '#58d4ff', 1.5, 'reactor'], [94, 3.5, 14.5, 8, 8, '#e6f4ff', 1.6], [85.5, 6.6, 22, 30, 17, '#fff0d8', 1.5], [102.5, 6.6, 22, 30, 17, '#fff0d8', 1.5], [85.5, 6.6, 37, 30, 17, '#fff0d8', 1.5], [102.5, 6.6, 37, 30, 17, '#fff0d8', 1.5]],
  4: [...([[477, -100], [476, -127], [471.5, -112], [524.5, -100], [525, -128], [529, -114]] as const).map(([x, z]): L => [x, 2.1, z, 7, 8, '#ffcf8a', 1.5]),   // каюты Ржавого Брода
    ...([[607.5, 219.5], [607.5, 226.5], [607.5, 233.5], [607.5, 241], [632.5, 219], [632.5, 226.5], [632.5, 231.6], [632.5, 241]] as const).map(([x, z]): L => [x, 2.7, z, 8, 10, '#ffe2b0', 1.5]), ...[219, 227, 233, 241].map((z): L => [620, 3.4, z, 11, 13, '#ffe2b0', 1.5]),   // школа-интернат
    [355, 2.5, 260.6, 11, 11, '#ffd9a0', 1.5, 'volna1'], [337, 2.3, 262.6, 11, 8, '#ffc070', 1.5, 'volna2'],   // студия «Волны» и её генераторная
    [345.5, 3.9, 557.6, 16, 14, '#ffc880', 1.5], [319, 3.9, 548.2, 16, 14, '#ffc880', 1.5], [335, 2.4, 564, 8, 9, '#ffd9a0', 1.6],   // Сухой Ключ
    [1310, 3.9, 67, 18, 15, '#ffc880', 1.5], [1330, 3.9, 67, 18, 15, '#ffc880', 1.5], [1350, 3.9, 67, 16, 14, '#ffc880', 1.5], [1300, 3, 34, 12, 14, '#ffb060', 1.5], [1305, 3.9, 55, 14, 13, '#ffc880', 1.5],   // Гора Мусора
    [740, 3.9, -2, 16, 14, '#ffc880', 1.5], [760.6, 3.9, -2, 16, 14, '#ffc880', 1.5], [750, 3, -37, 12, 13, '#ffd9a0', 1.5], [750, 1.2, 5, 10, 10, '#ff9a50', 1.6],   // «Изделие»
    [858, 3.4, 743, 9, 12, '#9fe6ff', 1.5],   // купол лагеря «Утро»
    [500, 2.8, -137, 14, 12, '#ffbe70', 1.6], [500, 2.8, -143, 10, 10, '#ffbe70', 1.6],
    [460, 1.3, 104.4, 16, 12, '#ff9a40', 1.6], [499.4, 1.6, 90.2, 8, 8, '#ff9a40', 1.6], [450, 2.2, 109.6, 14, 9, '#ff9a70', 1.5], [449.2, 1.9, 113.2, 6, 6, '#ff8a5c', 1.6], [460, 2.4, 85.6, 8, 8, '#ffd9a0', 1.6]],
};
/** Убежище 156 — по ярусу (6 + ярус / 10): тёплые лампы, зелёный эфир в рубке, сиреневые фитолампы сада, бирюзовый реактор */
LEVELS[6.1] = [[1520, 3.6, 0, 4, 9, '#ffb36a'], [1534, 3.6, 0, 4, 9, '#ffb36a'], [1546.5, 3.8, 0, 9, 10, '#b8ffb0', 1.5], [1558, 3.8, -1, 10, 11, LAMP, 1.5], [1558, 3.8, 8, 7, 9, '#a8ffc0', 1.5],
  [1571, 5.6, -6, 16, 15, WARM, 1.5], [1585, 5.6, -6, 16, 15, WARM, 1.5], [1571, 5.6, 6, 16, 15, WARM, 1.5], [1585, 5.6, 6, 16, 15, WARM, 1.5], [1578, 5.9, 0, 14, 14, '#ffe2b8', 1.5], [1598, 3.8, 0, 10, 11, LAMP, 1.5], [1609, 3.6, 0, 7, 8, '#ff9a50', 1.5]];
LEVELS[6.2] = [...[1630, 1643, 1656, 1669, 1682, 1695].map((x): L => [x, 3.8, 0, 9, 11, WARM, 1.5]), [1632, 3.8, -5.5, 8, 9, LAMP, 1.5], [1632, 3.8, 5.5, 8, 9, '#e6f4ff', 1.5], [1666, 3.6, 5.5, 10, 10, '#e09aff', 1.5], [1686, 3.8, 5.5, 8, 10, '#ffb070', 1.5], [1696, 3.8, 5.5, 7, 9, LAMP, 1.5], [1696, 3.8, -5.5, 7, 9, '#e6f4ff', 1.5]];
LEVELS[6.3] = [[1720, 3.8, 0, 8, 11, '#e6f4ff', 1.5], [1735, 3.8, 0, 8, 11, '#e6f4ff', 1.5], [1750, 3.8, 0, 6, 10, '#ffb36a', 1.5], [1726, 4.5, -7.5, 16, 14, '#4fe0d0', 1.5], [1740, 3.8, -5.5, 8, 10, '#cfe9ff', 1.5], [1724, 3.8, 5.5, 8, 10, LAMP, 1.5], [1736, 3.8, 5.5, 7, 9, WARM, 1.5], [1748, 3.6, 5.5, 5, 8, '#ff9a50', 1.5]];
// Убежище 189: гостиница (тёплые лампы), Зал Жребия (зелёный свет Автомата), бетон (холодный, реактор едва светит)
LEVELS[7.1] = [[1766, 3.6, -48, 6, 9, '#ffb36a', 1.5], [1776, 3.8, -48, 8, 9, '#e6f4ff', 1.5], [1790, 4, -50, 10, 12, WARM, 1.5], [1802, 4, -46, 10, 12, WARM, 1.5], [1787, 3.6, -60, 4, 6, LAMP, 1.5],
  [1816, 3.8, -48, 9, 11, '#ffb070', 1.5], [1828, 3.6, -48, 6, 9, LAMP, 1.5], [1844, 3.6, -48, 6, 9, LAMP, 1.5], [1828, 3.4, -53, 5, 7, WARM, 1.5], [1845, 3.4, -53, 5, 7, WARM, 1.5], [1836, 3.4, -43, 5, 7, WARM, 1.5]];
LEVELS[7.2] = [[1766, 3.6, 0, 5, 9, '#ffb36a', 1.5], [1780, 4.2, 2, 10, 13, WARM, 1.5], [1796, 4.2, 2, 10, 13, WARM, 1.5], [1788, 3.2, -11, 12, 9, '#7dffb0', 1.5, 'automat'],
  [1814, 3.8, 0, 7, 11, LAMP, 1.5], [1832, 3.8, 0, 7, 11, LAMP, 1.5], [1850, 3.8, 0, 7, 11, LAMP, 1.5], [1870, 3.8, 0, 7, 11, LAMP, 1.5], [1820, 3.6, -7, 6, 8, WARM, 1.5], [1856, 3.6, -7, 6, 8, '#e6f4ff', 1.5], [1814, 3.6, 10, 7, 9, '#ffb070', 1.5], [1836, 3.6, 12, 6, 10, WARM, 1.5]];
LEVELS[7.3] = [[1820, 3, 37, 4, 9, '#9fb4c8', 1.5], [1838, 3, 37, 4, 9, '#9fb4c8', 1.5], [1860, 3.4, 37, 5, 9, '#cfe9ff', 1.5], [1858, 2.6, 50, 18, 16, '#58d4ff', 1.5, 'reactor189'], [1882, 3.4, 49, 6, 8, LAMP, 1.5]];
// Убежище 163: зал капсул (мигает при сбое — Flicker), приёмная, пульт, служебные комнаты; сон — только лампы в домах, остальное делает солнце
LEVELS[8] = [[2836, 5, -5, 20, 17, '#e8f2ff', 1.5, 'h163a'], [2856, 5, -5, 20, 17, '#e8f2ff', 1.5, 'h163b'], [2836, 5, 6, 20, 17, '#e8f2ff', 1.5, 'h163c'], [2856, 5, 6, 20, 17, '#e8f2ff', 1.5, 'h163d'], [2806, 3.4, 0, 6, 9, WARM, 1.5], [2818, 3.6, 0, 12, 12, WARM, 1.5],
  [2873, 3.8, -2, 10, 11, '#bfe8ff', 1.5], [2884, 2.6, 0, 7, 8, '#ff5a40', 1.5], [2861, 2.4, 21, 12, 10, '#ffb84a', 1.5], [2832, 3.6, 21.5, 8, 10, '#cfe9ff', 1.5], [2848, 3.6, 20, 8, 11, '#e6f4ff', 1.5], [2832, 3.6, -20, 7, 11, LAMP, 1.5], [2853, 3.6, -20, 8, 12, LAMP, 1.5]];
LEVELS[9] = [[3050, 3, -10, 12, 13, WARM, 1.5], [3033, 3.2, 27, 10, 11, WARM, 1.5], [3027, 2.8, 12, 6, 9, WARM, 1.5], [3027, 2.8, -1, 6, 9, WARM, 1.5], [3073, 2.8, 12, 6, 9, WARM, 1.5], [3073, 2.8, -1, 6, 9, WARM, 1.5], [3026, 2.8, -16, 6, 9, WARM, 1.5], [3073, 2.8, -16, 7, 9, '#eef6ff', 1.5]];
/** Под открытым небом: пустошь и лагерь во сне */
export const outdoors = (x: number) => { const l = levelAt(x); return l === 4 || l === 9; };
/** В тире лампы реакторного зала переезжают сюда: оттуда зал не виден, а лишние источники стоят кадров */
LEVELS[3.5] = [...LEVELS[3].slice(0, 8), [90.5, 3.6, 5.4, 13, 11, WARM, 1.5], [97.5, 3.6, 5.4, 13, 11, WARM, 1.5], [91, 3.6, -5, 16, 13, '#e6f4ff', 1.5], [97, 3.6, -5, 16, 13, '#e6f4ff', 1.5]];
/** Сколько точечных ламп считает шейдер: каждая лишняя стоит ~3 мс на кадр (M2, 720p), а видно от силы пять-шесть. На поверхности — мало, под землёй — все лампы уровня */
const OUT_LAMPS = 8, IN_LAMPS = Math.max(...Object.entries(LEVELS).map(([k, l]) => k === '4' ? 0 : l.length)) + 2;
/** Каждая точечная лампа сцены записывается сюда сама; перед кадром включены только ближайшие, всегда одно и то же число */
const lamps = new Set<THREE.PointLight>();
class Lamp extends THREE.PointLight { constructor(...a: ConstructorParameters<typeof THREE.PointLight>) { super(...a); lamps.add(this); } dispose() { lamps.delete(this); super.dispose(); } }
/** <pointLight> игровых компонентов — это Lamp. Вызывать внутри Canvas: он при монтировании регистрирует обычные классы three */
export const useLamps = () => { useMemo(() => extend({ PointLight: Lamp }), []); };
export const lamp = (...a: ConstructorParameters<typeof THREE.PointLight>): THREE.PointLight => new Lamp(...a);
const spare = Array.from({ length: IN_LAMPS }, () => new THREE.PointLight('#000', 0, 1, 2));
const ranked: { l: THREE.PointLight; k: number }[] = [], at3 = new THREE.Vector3();
function budget(scene: THREE.Scene, max: number) {
  ranked.length = 0;
  for (const l of lamps) {
    let o: THREE.Object3D | null = l.parent, shown = true; while (o && o !== scene) { shown &&= o.visible; o = o.parent; } if (!o) continue;   // не на этой сцене (редактор) или снята
    if (shown && l.intensity > 0.01) { at3.setFromMatrixPosition(l.matrixWorld); ranked.push({ l, k: l.intensity / (4 + (at3.x - net.me.x) ** 2 + (at3.z - net.me.z) ** 2) * (l.visible ? 1.25 : 1) }); } l.visible = false;
  }
  ranked.sort((a, b) => b.k - a.k); const n = Math.min(max, ranked.length); for (let i = 0; i < n; i++) ranked[i].l.visible = true; spare.forEach((s, i) => { s.visible = i < max - n; });
}
const N = Math.max(...Object.values(LEVELS).map(l => l.length));
const pool = Array.from({ length: N }, () => lamp('#fff', 0, 1, 2));
const named = new Map<string, THREE.PointLight>();
/** Именованная лампа, если её уровень сейчас освещён */
export const lampOf = (id: string) => named.get(id);

export function LevelLights() {
  const lv = useRef(0);
  useFrame(() => {
    const at = levelAt(net.me.x), l = at === 3 && net.me.z < 8.5 && net.me.x > 86.5 ? 3.5 : at === 6 ? 6 + V156.tier(net.me.x) / 10 : at === 7 ? 7 + V189.tier(net.me.z) / 10 : at; if (l === lv.current) return; lv.current = l; named.clear();
    pool.forEach((p, i) => { const s = LEVELS[l]?.[i]; if (!s) { p.intensity = 0; return; } p.position.set(s[0], s[1], s[2]); p.intensity = s[3]; p.distance = s[4]; p.color.set(s[5]); p.decay = s[6] ?? 2; if (s[7]) named.set(s[7], p); });
  });
  return <>{pool.map((p, i) => <primitive key={i} object={p} />)}{spare.map((p, i) => <primitive key={`s${i}`} object={p} />)}</>;
}

/** Первый вход: дождаться моделей, собрать ВСЕ шейдеры разом (драйвер делает это параллельно), и только потом рисовать. Если начать рисовать
 * раньше, видеокарта собирает их по одному и каждый держит кадр 0,2 с — вход занимал 15 с. Потом — по чуть-чуть текстуры остальных уровней. */
export function Warmup() {
  const { gl, scene, camera } = useThree();
  const queue = useMemo(() => ({ tex: [] as THREE.Texture[], seen: new Set<THREE.Texture>() }), []);
  const st = useRef({ phase: 0, t: 0, idle: 0, ok: 0 }), run = () => {
    scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(x)) if (v instanceof THREE.Texture && v.image && !queue.seen.has(v) && !(v as any).isRenderTargetTexture) { queue.seen.add(v); queue.tex.push(v); } });
    // заодно — шейдеры под другое число ламп: иначе выход на поверхность замер бы на их сборке
    const out = outdoors(net.me.x); if (!combatUI.loading) { budget(scene, out ? IN_LAMPS : OUT_LAMPS); void gl.compileAsync(scene, camera).catch(() => {}); }
    budget(scene, out ? OUT_LAMPS : IN_LAMPS); return gl.compileAsync(scene, camera).catch(() => {});
  };
  useEffect(() => { gl.debug.checkShaderErrors = import.meta.env.DEV; const ts = [9000, 18000].map(t => setTimeout(run, t)); return () => ts.forEach(clearTimeout); }, [gl, scene, camera, queue]);   // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    const s = st.current; if (!combatUI.loading) return; s.t += dt;
    if (s.phase === 0) {   // модели ещё едут?
      s.idle = loading.n === 0 ? s.idle + dt : 0;
      if ((s.t > 0.6 && s.idle > 0.35) || s.t > 8) { s.phase = 1; const go = () => { if (s.phase === 1) { s.phase = 2; s.t = 0; } }; void run().then(go); setTimeout(go, 12000); }
    } else if (s.phase === 2) {
      s.ok = dt < 0.06 ? s.ok + 1 : 0; if (s.ok > 8 || s.t > 6) { combatUI.loading = false; (window as any).__ready = true; }
    }
  });
  // рисуем сами (приоритет 1 выключает автоматическую отрисовку): до готовности шейдеров — экран загрузки
  useFrame(() => { if (!combatUI.loading || st.current.phase === 2) { budget(scene, outdoors(net.me.x) ? OUT_LAMPS : IN_LAMPS); gl.render(scene, camera); } }, 1);
  useFrame(() => { if (combatUI.loading && st.current.phase < 2) return; const t = queue.tex.pop(); if (t) try { gl.initTexture(t); } catch { /* текстура ещё не готова — загрузится при показе */ } });
  return null;
}
/** Сколько файлов сейчас грузится */
const loading = { n: 0 };
{ const m = THREE.DefaultLoadingManager, s = m.itemStart.bind(m), e = m.itemEnd.bind(m); m.itemStart = u => { loading.n++; s(u); }; m.itemEnd = u => { loading.n = Math.max(0, loading.n - 1); e(u); }; }
