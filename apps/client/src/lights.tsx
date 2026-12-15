// Лампы уровней. Число точечных источников на сцене постоянное: three собирает шейдеры под количество ламп, и если оно меняется при
// переходе между уровнями, все материалы пересобираются — игра замирала на несколько секунд. Поэтому лампы одни и те же, а при смене
// уровня они переезжают и меняют цвет. Прогрев (Warmup) собирает шейдеры и загружает текстуры всех уровней заранее.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { levelAt } from '@db/shared';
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
  4: [[500, 2.8, -137, 14, 12, '#ffbe70', 1.6], [500, 2.8, -143, 10, 10, '#ffbe70', 1.6],
    [460, 1.3, 104.4, 16, 12, '#ff9a40', 1.6], [499.4, 1.6, 90.2, 8, 8, '#ff9a40', 1.6], [450, 2.2, 109.6, 14, 9, '#ff9a70', 1.5], [449.2, 1.9, 113.2, 6, 6, '#ff8a5c', 1.6], [460, 2.4, 85.6, 8, 8, '#ffd9a0', 1.6]],
};
/** В тире лампы реакторного зала переезжают сюда: оттуда зал не виден, а лишние источники стоят кадров */
LEVELS[3.5] = [...LEVELS[3].slice(0, 8), [90.5, 3.6, 5.4, 13, 11, WARM, 1.5], [97.5, 3.6, 5.4, 13, 11, WARM, 1.5], [91, 3.6, -5, 16, 13, '#e6f4ff', 1.5], [97, 3.6, -5, 16, 13, '#e6f4ff', 1.5]];
const N = Math.max(...Object.values(LEVELS).map(l => l.length));
const pool = Array.from({ length: N }, () => new THREE.PointLight('#fff', 0, 1, 2));
const named = new Map<string, THREE.PointLight>();
/** Именованная лампа, если её уровень сейчас освещён */
export const lampOf = (id: string) => named.get(id);

export function LevelLights() {
  const lv = useRef(0);
  useFrame(() => {
    const at = levelAt(net.me.x), l = at === 3 && net.me.z < 8.5 && net.me.x > 86.5 ? 3.5 : at; if (l === lv.current) return; lv.current = l; named.clear();
    pool.forEach((p, i) => { const s = LEVELS[l]?.[i]; if (!s) { p.intensity = 0; return; } p.position.set(s[0], s[1], s[2]); p.intensity = s[3]; p.distance = s[4]; p.color.set(s[5]); p.decay = s[6] ?? 2; if (s[7]) named.set(s[7], p); });
  });
  return <>{pool.map((p, i) => <primitive key={i} object={p} />)}</>;
}

/** Первый вход: дождаться моделей, собрать ВСЕ шейдеры разом (драйвер делает это параллельно), и только потом рисовать. Если начать рисовать
 * раньше, видеокарта собирает их по одному и каждый держит кадр 0,2 с — вход занимал 15 с. Потом — по чуть-чуть текстуры остальных уровней. */
export function Warmup() {
  const { gl, scene, camera } = useThree();
  const queue = useMemo(() => ({ tex: [] as THREE.Texture[], seen: new Set<THREE.Texture>() }), []);
  const st = useRef({ phase: 0, t: 0, idle: 0, ok: 0 }), run = () => {
    scene.traverse(o => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(x)) if (v instanceof THREE.Texture && v.image && !queue.seen.has(v) && !(v as any).isRenderTargetTexture) { queue.seen.add(v); queue.tex.push(v); } });
    return gl.compileAsync(scene, camera).catch(() => {});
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
  useFrame(() => { if (!combatUI.loading || st.current.phase === 2) gl.render(scene, camera); }, 1);
  useFrame(() => { if (combatUI.loading && st.current.phase < 2) return; const t = queue.tex.pop(); if (t) try { gl.initTexture(t); } catch { /* текстура ещё не готова — загрузится при показе */ } });
  return null;
}
/** Сколько файлов сейчас грузится */
const loading = { n: 0 };
{ const m = THREE.DefaultLoadingManager, s = m.itemStart.bind(m), e = m.itemEnd.bind(m); m.itemStart = u => { loading.n++; s(u); }; m.itemEnd = u => { loading.n = Math.max(0, loading.n - 1); e(u); }; }
