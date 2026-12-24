// Коллизия камеры от 3-го и 1-го лица (баги #170, #171):
// 1. Считается КАЖДЫЙ кадр без лага через кадр.
// 2. Проверяет как физические коробки мира (WORLD.boxes + дверные перемычки CAM_HEADERS) с объёмным
//    отступом (Minkowski sweep радиусом near + запас), так и меши уровня пучком из 5 лучей (центр + углы near-plane).
// 3. Обязательная проверка прямой видимости «голова → камера»: если смещение за плечо заглянуло в открытую
//    дверь или за угол, камера не проваливается в соседнюю комнату сквозь стену.
// 4. Финальная проверка после ограничения по потолку (underSlab): сдвиг вниз от потолка не может вдавить камеру в балку или перемычку.
import { rayBox, type Box, type Region } from '@db/shared';

export interface Vec3 { x: number; y: number; z: number }

/** Дополнительные коробки, которые держат камеру (перемычки над дверными проёмами убежищ и т. п.) */
export const CAM_HEADERS: Box[] = [];
const headerKeys = new Set<string>();

/** Зарегистрировать перемычку или косяк для коллизии камеры (без дубликатов при перемонтировании React) */
export function registerCamHeader(b: Box) {
  const k = `${b.x.toFixed(2)}:${b.z.toFixed(2)}:${(b.y ?? 0).toFixed(2)}:${b.h.toFixed(2)}:${b.w.toFixed(2)}:${b.d.toFixed(2)}`;
  if (headerKeys.has(k)) return;
  headerKeys.add(k);
  CAM_HEADERS.push(b);
}

/** Очистить список перемычек (для модульных тестов) */
export function clearCamHeaders() {
  CAM_HEADERS.length = 0;
  headerKeys.clear();
}

/** Игнорируем невидимые границы карты и воду — они не стены для камеры */
const solidForCam = (b: Box) => b.kind !== 'bound' && b.kind !== 'water' && b.kind !== 'door';

/** Луч против коробки, расширенной на pad со всех сторон (объёмный sweep камеры) */
function rayBoxExpanded(o: Vec3, d: Vec3, b: Box, pad: number): number {
  const x0 = b.x - b.w / 2 - pad, x1 = b.x + b.w / 2 + pad;
  const y0 = (b.y ?? 0) - pad, y1 = b.h + pad;
  const z0 = b.z - b.d / 2 - pad, z1 = b.z + b.d / 2 + pad;
  let t0 = 0, t1 = Infinity;
  const O = [o.x, o.y, o.z], D = [d.x, d.y, d.z], lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-9) {
      if (O[i] < lo[i] || O[i] > hi[i]) return Infinity;
      continue;
    }
    let a = (lo[i] - O[i]) / D[i], c = (hi[i] - O[i]) / D[i];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 > t1) return Infinity;
  }
  return t0;
}

/** Внутри ли точка самой (нерасширенной) коробки */
export function pointInBox(p: Vec3, b: Box, pad = 0): boolean {
  return p.x >= b.x - b.w / 2 - pad && p.x <= b.x + b.w / 2 + pad
    && p.y >= (b.y ?? 0) - pad && p.y <= b.h + pad
    && p.z >= b.z - b.d / 2 - pad && p.z <= b.z + b.d / 2 + pad;
}

/** Минимальная свободная дистанция вдоль единичного луча (o, d) до коробок с объёмным запасом pad */
export function sweepBoxes(o: Vec3, d: Vec3, far: number, boxes: readonly Box[], pad: number): number {
  let best = far;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (!solidForCam(b)) continue;
    // грубый отсев по кругу вокруг отрезка
    const reach = far + pad + Math.max(b.w, b.d) * 0.5 + 1;
    if (Math.abs(b.x - o.x) > reach || Math.abs(b.z - o.z) > reach) continue;
    const raw = rayBox(o, d, b);
    if (raw < best + pad) best = Math.min(best, Math.max(0, raw - pad));
    const ex = rayBoxExpanded(o, d, b, pad);
    if (ex >= best) continue;
    if (ex > 0) {
      best = ex;
      continue;
    }
    // ex === 0: начало луча внутри расширенной коробки (голова игрока рядом со стеной)
    if (pointInBox(o, b, 0)) {
      best = 0;
      continue;
    }
    // вектор от ближайшей точки на коробке к o — нормаль «от стены»
    const cx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, o.x));
    const cy = Math.max(b.y ?? 0, Math.min(b.h, o.y));
    const cz = Math.max(b.z - b.d / 2, Math.min(b.z + b.d / 2, o.z));
    const nx = o.x - cx, ny = o.y - cy, nz = o.z - cz;
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-5) {
      const away = (d.x * nx + d.y * ny + d.z * nz) / nl;
      // луч направлен в стену или почти параллельно ей вплотную → не пускаем камеру скрести near-plane по стене
      if (away < 0.25) best = Math.min(best, Math.max(0, raw - pad));
    }
  }
  return best;
}

/** Отобрать перемычки CAM_HEADERS рядом с точкой (x, z) */
export function nearHeaders(x: number, z: number, r = 10): Box[] {
  const out: Box[] = [];
  for (let i = 0; i < CAM_HEADERS.length; i++) {
    const b = CAM_HEADERS[i];
    if (Math.abs(b.x - x) <= r + b.w / 2 && Math.abs(b.z - z) <= r + b.d / 2) out.push(b);
  }
  return out;
}

/** Остановить луч (o, d) на границе чужого закрытого помещения (чтобы камера и плечо не заглядывали в комнату сквозь открытую дверь, #171) */
export function sweepRegions(head: Vec3, o: Vec3, d: Vec3, far: number, regions: readonly (Region & { open?: boolean })[], pad = 0.52): number {
  let best = far;
  for (let i = 0; i < regions.length; i++) {
    const r = regions[i];
    if (r.open) continue;
    if (head.x < r.x0 - far - 6 || head.x > r.x1 + far + 6 || head.z < r.z0 - far - 6 || head.z > r.z1 + far + 6) continue;
    // игрок сам внутри этой комнаты — камера там разрешена
    if (head.x > r.x0 - 0.15 && head.x < r.x1 + 0.15 && head.z > r.z0 - 0.15 && head.z < r.z1 + 0.15) continue;
    const x0 = r.x0 - pad, x1 = r.x1 + pad, z0 = r.z0 - pad, z1 = r.z1 + pad;
    let t0 = 0, t1 = best;
    const check = (oo: number, dd: number, lo: number, hi: number): boolean => {
      if (Math.abs(dd) < 1e-9) return oo >= lo && oo <= hi;
      let a = (lo - oo) / dd, c = (hi - oo) / dd;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      return t0 <= t1;
    };
    if (!check(o.x, d.x, x0, x1) || !check(o.z, d.z, z0, z1)) continue;
    if (t0 > 0 && t0 < best) { best = t0; continue; }
    if (t0 === 0) {
      // начало луча уже в буфере у самого проёма: блокируем только движение внутрь чужого помещения
      const cx = Math.max(r.x0, Math.min(r.x1, o.x)), cz = Math.max(r.z0, Math.min(r.z1, o.z));
      const nx = o.x - cx, nz = o.z - cz, nl = Math.hypot(nx, nz);
      if (nl < 1e-5 || (d.x * nx + d.z * nz) / nl < 0.2) best = 0;
    }
  }
  return best;
}

export interface CameraRayInput {
  head: Vec3;
  right: Vec3;
  up: Vec3;
  back: Vec3;
  wantSide: number;
  wantBack: number;
  boxes: readonly Box[];
  /** Закрытые помещения (REGIONS), в которые камере нельзя заглядывать извне через дверь */
  regions?: readonly (Region & { open?: boolean })[];
  /** Опциональная проверка луча по мешам сцены (возвращает свободную дистанцию ≤ far) */
  rayMesh?: (origin: Vec3, dir: Vec3, far: number) => number;
  /** Минимальный безопасный отступ от поверхности (>= near-clip камеры) */
  margin?: number;
}

export interface CameraRayResult {
  side: number;
  dist: number;
  pivot: Vec3;
  pos: Vec3;
}

const addScaled = (a: Vec3, b: Vec3, s: number): Vec3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });

/**
 * Расчёт безопасной позиции камеры от 3-го лица:
 * - объёмная проверка плеча (head → pivot)
 * - 5-лучевая + объёмная проверка назад (pivot → pos)
 * - обязательная проверка прямой видимости (head → pos): если плечо заглянуло в дверь/за угол, прижимаем плечо и пересчитываем
 */
export function resolveThirdPersonCamera(inp: CameraRayInput): CameraRayResult {
  const { head, right, up, back, wantSide, wantBack, boxes, regions, rayMesh } = inp;
  const margin = inp.margin ?? 0.24;
  const whisker = 0.17;   // полуширина пучка лучей по осям right/up для мешей (покрывает near-plane)

  const castSingle = (o: Vec3, d: Vec3, far: number, pad: number): number => {
    let dist = sweepBoxes(o, d, far, boxes, pad);
    if (regions && dist > 0) dist = Math.min(dist, sweepRegions(head, o, d, dist, regions));
    if (rayMesh && dist > 0) dist = Math.min(dist, rayMesh(o, d, dist));
    return dist;
  };

  const castBundle = (o: Vec3, d: Vec3, far: number): number => {
    let dist = castSingle(o, d, far, margin);
    if (!rayMesh || dist <= 0.02) return dist;
    // 4 угловых луча near-plane по мешам (для скал, машин, нестандартной геометрии без коробок)
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const off: Vec3 = {
          x: o.x + right.x * sx * whisker + up.x * sy * (whisker * 0.78),
          y: o.y + right.y * sx * whisker + up.y * sy * (whisker * 0.78),
          z: o.z + right.z * sx * whisker + up.z * sy * (whisker * 0.78),
        };
        // сначала убедимся, что сама угловая точка не за стеной от центра
        const dirOff = { x: off.x - o.x, y: off.y - o.y, z: off.z - o.z };
        const lenOff = Math.hypot(dirOff.x, dirOff.y, dirOff.z);
        if (lenOff > 1e-5) {
          const nd = { x: dirOff.x / lenOff, y: dirOff.y / lenOff, z: dirOff.z / lenOff };
          const clear = sweepBoxes(o, nd, lenOff, boxes, 0.04);
          if (clear < lenOff - 1e-3) continue;
        }
        dist = Math.min(dist, rayMesh(off, d, dist));
      }
    }
    return dist;
  };

  // 1. Смещение плеча: 3 луча по высоте + объёмная коробка
  let side = 0;
  if (Math.abs(wantSide) > 1e-4) {
    const sgn = Math.sign(wantSide);
    const sDir: Vec3 = { x: right.x * sgn, y: right.y * sgn, z: right.z * sgn };
    const sAbs = Math.abs(wantSide);
    let sFree = castSingle(head, sDir, sAbs, margin);
    if (rayMesh && sFree > 0) {
      for (const sy of [-0.12, 0.12]) {
        const o2 = addScaled(head, up, sy);
        sFree = Math.min(sFree, rayMesh(o2, sDir, sFree));
      }
    }
    side = sFree * sgn;
  }

  let pivot = addScaled(head, right, side);
  let dist = castBundle(pivot, back, wantBack);
  let pos = addScaled(pivot, back, dist);

  // 2. Критическая проверка «голова → камера» (#171):
  // если плечо высунулось в дверной проём или за угол, между головой и камерой окажется стена/косяк.
  const checkHeadLos = (target: Vec3): number => {
    const dx = target.x - head.x, dy = target.y - head.y, dz = target.z - head.z;
    const L = Math.hypot(dx, dy, dz);
    if (L < 1e-4) return 1;
    const d: Vec3 = { x: dx / L, y: dy / L, z: dz / L };
    const free = castSingle(head, d, L, margin * 0.85);
    return free / L;
  };

  const los = checkHeadLos(pos);
  if (los < 0.995) {
    // плечо увело камеру за стену или в дверной проём — убираем плечо к голове и пересчитываем прямо из головы
    const clampedSide = side * Math.max(0, los - 0.15);
    const pivot2 = addScaled(head, right, clampedSide);
    const dist2 = castBundle(pivot2, back, wantBack);
    const pos2 = addScaled(pivot2, back, dist2);
    if (checkHeadLos(pos2) >= 0.99) {
      side = clampedSide;
      pivot = pivot2;
      dist = dist2;
      pos = pos2;
    } else {
      // даже с уменьшенным плечом стена перекрывает — берём строго из головы
      side = 0;
      pivot = { ...head };
      dist = castBundle(pivot, back, wantBack);
      pos = addScaled(pivot, back, dist);
    }
  }

  return { side, dist, pivot, pos };
}

/**
 * Финальная страховка после ограничения по потолку (underSlab):
 * гарантирует, что точка камеры не оказалась внутри/вплотную к коробке и видна из головы.
 */
export function clampCameraSafe(pos: Vec3, head: Vec3, boxes: readonly Box[], pad = 0.21): Vec3 {
  const dx = pos.x - head.x, dy = pos.y - head.y, dz = pos.z - head.z;
  const L = Math.hypot(dx, dy, dz);
  if (L < 1e-4) return { ...pos };
  const d: Vec3 = { x: dx / L, y: dy / L, z: dz / L };
  const free = sweepBoxes(head, d, L, boxes, pad);
  if (free < L - 1e-4) {
    return { x: head.x + d.x * free, y: head.y + d.y * free, z: head.z + d.z * free };
  }
  return { ...pos };
}

/**
 * Камера не уходит под землю. Взгляд вверх опускал её за спиной игрока ниже поверхности: в машине камера дальше (6–9 м) и ниже, чем пешком,
 * и смотрела на мир снизу. Поднимаем до pad над землёй, а не придвигаем: придвинутая вплотную камера въезжала в кузов.
 * Если между игроком и камерой встал склон — ставим перед склоном.
 */
export function keepAboveGround(pos: Vec3, pivot: Vec3, ground: (x: number, z: number) => number, ray: (o: Vec3, d: Vec3, far: number) => number, pad = 0.3) {
  if (pivot.y < ground(pivot.x, pivot.z) + pad) return;   // сам игрок ниже земли (подвал, яма под настилом) — там её сетка не указ
  pos.y = Math.max(pos.y, ground(pos.x, pos.z) + pad);
  const dx = pos.x - pivot.x, dy = pos.y - pivot.y, dz = pos.z - pivot.z, L = Math.hypot(dx, dy, dz); if (L < 1e-3) return;
  const hit = ray(pivot, { x: dx / L, y: dy / L, z: dz / L }, L); if (hit >= L) return;
  const k = Math.max(0.2, hit - pad) / L; pos.x = pivot.x + dx * k; pos.z = pivot.z + dz * k; pos.y = Math.max(pivot.y + dy * k, ground(pos.x, pos.z) + pad);
}
