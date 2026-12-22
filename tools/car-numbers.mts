// Числа езды на ровном полигоне: разгон, тормоз, стена, ручник, тычок руля. Запуск: npx tsx tools/car-numbers.mts
import { CARS, GROUND, INPUT_DT, WILD_BOXES, addWild, carSpeed, carState, carStep, type Box, type CarType } from '../packages/shared/src/index.ts';
GROUND.nx = 0; addWild([]); void WILD_BOXES;
const K = 3.6, X = 440, Z = 40, go = { mx: 0, mz: -1, jump: false, sprint: false };
for (const t of Object.keys(CARS) as CarType[]) {
  const d = CARS[t], at = (v: number, yaw = 0) => { const s = carState(X, Z, yaw); s.vx = -Math.sin(yaw) * v; s.vz = -Math.cos(yaw) * v; return s; };
  const step = (s: any, i: any, bx: Box[] = []) => carStep(s, { ...go, ...i }, INPUT_DT, d, [], undefined, bx);
  let s = at(0), n = 0; while (carSpeed(s) < Math.min(60 / K, d.vmax * 0.9) && n < 1200) { s = step({ ...s, x: X, z: Z }, {}); n++; } const acc = n * INPUT_DT;
  s = at(d.vmax); let m = 0; while (carSpeed(s) > 0.1 && m < 100) { m += carSpeed(s) * INPUT_DT; s = step({ ...s, x: X, z: Z }, { mz: 1 }); }
  const wall = (deg: number) => { const a = deg * Math.PI / 180, bx = [{ x: X, z: Z - 6, w: 400, d: 1, h: 3 } as Box]; let s = at(d.vmax * 0.8, a), h = -1; for (let i = 0; i < 400; i++) { s = step(s, {}, bx); if (h < 0 && Math.abs(s.yaw - a) > 1e-4) h = i; if (h >= 0 && i - h > 60) break; } return Math.hypot(s.vx, s.vz) * K; };
  s = at(d.vmax * 0.8); for (let i = 0; i < 48; i++) s = step(s, { jump: true, mx: 1 }); const hb = Math.hypot(s.vx, s.vz) * K; let sl = 0; for (; sl < 120; sl++) { const vl = Math.abs(s.vx * Math.cos(s.yaw) - s.vz * Math.sin(s.yaw)); if (vl < 1.2) break; s = step(s, {}); }
  s = at(d.vmax); for (let i = 0; i < 60; i++) s = step(s, { mx: i < 9 ? 1 : 0 });
  console.log(`${t}: разгон ${acc.toFixed(1)} с; тормоз ${m.toFixed(0)} м; стена 45° ${wall(45).toFixed(0)}, 30° ${wall(30).toFixed(0)} км/ч; ручник ${(d.vmax * 0.8 * K).toFixed(0)}→${hb.toFixed(0)} км/ч, занос ${(sl * INPUT_DT).toFixed(2)} с; тычок ${Math.abs(s.yaw * 57.3).toFixed(1)}°`);
}
