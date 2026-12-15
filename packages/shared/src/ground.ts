// Высота земли на поверхности: сетка 1 м, одна для сервера, предсказания и картинки (треугольники те же). Без зависимостей:
// сетку заполняет terrain.ts; пока не заполнена (и в убежище) — пол на y = 0. См. docs/systems/wasteland.md
export const GROUND = { x0: 0, z0: 0, nx: 0, nz: 0, h: new Float32Array(0), /** 0 — асфальт, 255 — целина */ rough: new Uint8Array(0), max: 0 };

/** Высота земли. Диагональ клетки — от (x+1, z) к (x, z+1), как у полигонов в Wasteland.tsx */
export function terrainAt(x: number, z: number): number {
  const G = GROUND, fx = x - G.x0, fz = z - G.z0; if (!(fx >= 0 && fz >= 0 && fx < G.nx - 1 && fz < G.nz - 1)) return 0;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * G.nx + i, b = G.h[k + 1], c = G.h[k + G.nx];
  if (u + v <= 1) { const a = G.h[k]; return a + u * (b - a) + v * (c - a); }
  const d = G.h[k + G.nx + 1]; return d + (1 - u) * (c - d) + (1 - v) * (b - d);
}
/** Насколько грунт тормозит: 0 — асфальт, 1 — целина */
export function roughAt(x: number, z: number): number {
  const G = GROUND, i = Math.round(x - G.x0), j = Math.round(z - G.z0); return i >= 0 && j >= 0 && i < G.nx && j < G.nz ? G.rough[j * G.nx + i] / 255 : 0;
}
/** Наклон земли: подъём на метр вдоль x и z */
export const slopeAt = (x: number, z: number): [number, number] => [(terrainAt(x + 0.6, z) - terrainAt(x - 0.6, z)) / 1.2, (terrainAt(x, z + 0.6) - terrainAt(x, z - 0.6)) / 1.2];

/** Расстояние по лучу до земли (Infinity — не достал). Вне поверхности земля — плоскость y = 0 */
export function rayTerrain(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, far: number): number {
  const G = GROUND, flat = d.y < 0 ? Math.max(0, o.y) / -d.y : Infinity;
  if (!G.nx || o.x < G.x0 || o.x > G.x0 + G.nx) return flat;
  let t = 0, prev = 0;
  for (let n = 0; n < 400 && t < far; n++) {
    const y = o.y + d.y * t; if (d.y >= 0 && y > G.max) return Infinity;
    const gap = y - terrainAt(o.x + d.x * t, o.z + d.z * t);
    if (gap <= 0) { if (!t) return 0; let a = prev, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (o.y + d.y * m > terrainAt(o.x + d.x * m, o.z + d.z * m)) a = m; else b = m; } return b; }
    prev = t; t += Math.max(0.25, gap * 0.7);
  }
  return Infinity;
}
