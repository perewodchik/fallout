// Верхний пост «Серпантина» на плато (въезд в «Прогресс» только на машине, решение Р1 — docs/locations/progress-v2.md):
// будка ефрейтора у ворот Серпантина, служебный грузовик Выставки, который за 20 крышек отвозит пеших вниз, вывески.
// Нижний КПП в долине рисует ZavtraCity.tsx (makeKpp). Данные и столкновения — packages/shared/src/legends/expo.ts
import { useRef } from 'react';
import { EXPO_TOP, EXPO_TRUCK_CAPS } from '@db/shared';
import { Built, type Kit } from './PlateauKit';
import { CarShell } from './cars';
import { Sign } from './Surface';
import { PAL } from './style/palette';

/** Будка как внизу, только чище: наверху за постом следят. Окошко — на юг (+z), к улице; дверь — на восток */
function makeTop(k: Kit) {
  const [hx, hz] = EXPO_TOP.booth;
  k.box('concrete', hx, 0.15, hz, 2.5, 0.3, 2.3); k.box('stucCream', hx, 1.62, hz, 2.4, 2.6, 2.2);   // низ стены на 2 см выше цоколя: общая плоскость мерцала
  k.box('stucTeal', hx, 0.55, hz, 2.42, 0.5, 2.22); k.box('mustard', hx, 2.62, hz, 2.43, 0.16, 2.23);
  k.box('dark', hx, 2.98, hz, 2.9, 0.16, 2.7); k.box('gold', hx, 2.89, hz, 2.92, 0.03, 2.72);
  k.box('glass', hx, 1.85, hz + 1.115, 1.5, 0.8, 0.04); for (const dx of [-0.77, 0, 0.77]) k.box('steel', hx + dx, 1.85, hz + 1.12, 0.06, 0.86, 0.07);
  k.box('dark', hx, 1.38, hz + 1.25, 1.6, 0.05, 0.3);
  k.box('steel', hx + 1.215, 1.05, hz + 0.3, 0.04, 1.95, 0.85); k.box('gold', hx + 1.245, 1.0, hz + 0.6, 0.04, 0.04, 0.12);
  // цветочный ящик под окошком: наверху даже у будки охраны растут петунии
  k.box('planks', hx - 0.9, 0.95, hz + 1.28, 0.5, 0.25, 0.25); k.box('flowers', hx - 0.9, 1.08, hz + 1.28, 0.44, 0.04, 0.2);
}

export function ExpoTop() {
  const spin = useRef(0), [tx, tz] = EXPO_TOP.truck;
  return <group name="expo-top">
    <Built make={makeTop} />
    {/* служебный грузовик носом на восток: кузов с брезентом, в нём ездят пешие вниз */}
    <group position={[tx, 0, tz]} rotation-y={Math.PI / 2}><CarShell type="farmer" a={PAL.navy} b={PAL.cream} spin={spin} /></group>
    <Sign text="ВЕРХНИЙ ПОСТ" sub="выезд в долину · по Серпантину" pos={[EXPO_TOP.booth[0], 2.6, EXPO_TOP.booth[1] + 1.16]} w={2.3} color={PAL.cream} bg={PAL.navy} />
    <Sign text="СЛУЖЕБНЫЙ ТРАНСПОРТ" sub={`вниз, в долину · ${EXPO_TRUCK_CAPS} крышек с человека`} pos={[EXPO_TOP.booth[0] + 1.23, 2.4, EXPO_TOP.booth[1] - 0.55]} rot={Math.PI / 2} w={1.1} color={PAL.vaultYellow} bg={PAL.navy} />
  </group>;
}
