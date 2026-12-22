// Ретро-вагон монорельса «Стрела» 1950-х (#175, #180, #184): единая модель для нижней станции в долине (ZavtraCity.tsx)
// и верхней станции в Сто первом (SlumOverhaul.tsx). Только материалы PlateauKit, без голых #hex и без Z-fighting.
import * as THREE from 'three';
import type { Kit } from './PlateauKit';

/**
 * Собрать вагон «Стрела» длиной ~12,6 м вдоль оси X.
 * cx, cz — центр вагона в мировых координатах; yBase — верх бетонной балки;
 * doorSide — сторона перрона (+1 к +z, −1 к −z), куда выходят подножки и поручни посадки.
 */
export function makeMonorailCar(k: Kit, cx: number, yBase: number, cz: number, doorSide: 1 | -1 = 1) {
  const L = 11.2, W = 2.76, hw = W / 2;

  // 1. Ходовая юбка-обхват балки, тележки, амортизаторы
  k.box('dark', cx, yBase + 0.12, cz, L - 0.4, 0.88, 2.18);
  for (const tx of [-3.5, 3.5]) {
    k.box('steel', cx + tx, yBase + 0.18, cz, 2.1, 0.52, 2.34);
    for (const dx of [-0.65, 0.65]) for (const s of [-1, 1]) {
      k.cyl('dark', cx + tx + dx, yBase + 0.08, cz + s * 1.18, 0.16, 0.18, 0.16, 10, [Math.PI / 2, 0, 0]);
      k.box('rust', cx + tx + dx, yBase + 0.36, cz + s * 1.19, 0.24, 0.12, 0.08);
    }
  }
  // буферная рама под кузовом
  k.box('dark', cx, yBase + 0.58, cz, L + 0.3, 0.16, W + 0.04);

  // 2. Нижний пояс кузова (бирюзовая эмаль) + гофрированные хромированные полосы + золотой пояс-молдинг
  k.box('paintTeal', cx, yBase + 1.12, cz, L, 0.96, W);
  for (const s of [-1, 1]) {
    for (const dy of [0.76, 0.92, 1.08, 1.24]) {
      k.box('steel', cx, yBase + dy, cz + s * (hw + 0.025), L - 0.15, 0.035, 0.03);
    }
  }
  k.box('gold', cx, yBase + 1.54, cz, L + 0.06, 0.11, W + 0.07);

  // 3. Интерьер салона за окнами (тёмная сердцевина, кресла и поручни, чтобы сквозь стекло читалась глубина)
  k.box('black', cx, yBase + 2.08, cz, L - 0.5, 0.96, W - 0.36);
  for (let i = -4; i <= 4; i++) {
    if (Math.abs(i) === 2) continue;   // напротив дверей — проход
    for (const s of [-1, 1]) {
      k.box('canvasR', cx + i * 1.05, yBase + 1.78, cz + s * 0.85, 0.42, 0.38, 0.48);
    }
  }
  for (const px of [-3.6, -1.2, 1.2, 3.6]) {
    k.cyl('steel', cx + px, yBase + 2.1, cz, 0.025, 0.96, 0.025, 6);
  }

  // 4. Верхний пояс кузова (кремовая штукатурка/эмаль), простенки, отдельные окна с рамами и раздвижные двери
  // Верхний фриз над окнами
  k.box('stucCream', cx, yBase + 2.66, cz, L, 0.28, W);
  // Карниз-молдинг по верху борта
  k.box('steel', cx, yBase + 2.8, cz, L + 0.08, 0.06, W + 0.09);

  // Секции вдоль борта: x-центры окон (двери на ±2.55, между ними и по краям — окна)
  const doorXs = [-2.55, 2.55];
  const winXs = [-4.65, -3.72, -1.2, 0, 1.2, 3.72, 4.65];
  // Простенки между окнами и дверями
  const pillars = [-5.42, -4.18, -3.28, -1.82, -0.6, 0.6, 1.82, 3.28, 4.18, 5.42];
  for (const px of pillars) {
    const pw = Math.abs(px) > 5.3 ? 0.36 : 0.22;
    for (const s of [-1, 1]) {
      k.box('stucCream', cx + px, yBase + 2.08, cz + s * (hw - 0.07), pw, 0.96, 0.14);
    }
  }
  // Окна с хромированными рамами и верхней форточкой
  for (const wx of winXs) {
    const ww = Math.abs(wx) > 3.5 ? 0.68 : 0.96;
    for (const s of [-1, 1]) {
      const wz = cz + s * (hw - 0.01);
      k.box('glass', cx + wx, yBase + 2.06, wz, ww, 0.84, 0.03);
      // рама: верх, низ, бока, форточка
      k.box('steel', cx + wx, yBase + 2.49, wz + s * 0.02, ww + 0.08, 0.05, 0.05);
      k.box('steel', cx + wx, yBase + 1.63, wz + s * 0.02, ww + 0.08, 0.05, 0.05);
      k.box('steel', cx + wx, yBase + 2.28, wz + s * 0.025, ww, 0.035, 0.04);
      for (const sd of [-1, 1]) k.box('steel', cx + wx + sd * (ww / 2 + 0.02), yBase + 2.06, wz + s * 0.02, 0.05, 0.9, 0.05);
    }
  }

  // Двустворчатые двери на обеих сторонах (подножки и наружные поручни — со стороны перрона)
  for (const dx of doorXs) {
    for (const s of [-1, 1]) {
      const dz = cz + s * (hw - 0.02);
      // коробка двери
      k.box('dark', cx + dx, yBase + 1.56, dz, 1.24, 1.94, 0.05);
      // две створки (низ — эмаль, верх — окно в раме)
      for (const sd of [-1, 1]) {
        k.box('shutter', cx + dx + sd * 0.29, yBase + 1.12, dz + s * 0.02, 0.54, 0.86, 0.04);
        k.box('stucCream', cx + dx + sd * 0.29, yBase + 2.04, dz + s * 0.02, 0.54, 0.94, 0.04);
        k.box('glass', cx + dx + sd * 0.29, yBase + 2.04, dz + s * 0.045, 0.36, 0.64, 0.02);
        k.box('steel', cx + dx + sd * 0.29, yBase + 2.38, dz + s * 0.05, 0.4, 0.035, 0.03);
        k.box('steel', cx + dx + sd * 0.29, yBase + 1.7, dz + s * 0.05, 0.4, 0.035, 0.03);
      }
      // центральный резиновый уплотнитель и верхний козырёк двери
      k.box('black', cx + dx, yBase + 1.56, dz + s * 0.045, 0.05, 1.88, 0.03);
      k.box('gold', cx + dx, yBase + 2.54, dz + s * 0.05, 1.28, 0.06, 0.06);
      // со стороны платформы: жёлтый порог, подножка и два вертикальных поручня
      if (s === doorSide) {
        k.box('mustard', cx + dx, yBase + 0.62, cz + s * (hw + 0.08), 1.32, 0.06, 0.16);
        k.box('dark', cx + dx, yBase + 0.52, cz + s * (hw + 0.14), 1.36, 0.08, 0.24);
        for (const sd of [-1, 1]) {
          k.cyl('steel', cx + dx + sd * 0.68, yBase + 1.48, cz + s * (hw + 0.09), 0.022, 1.2, 0.022, 6);
          for (const py of [0.92, 2.04]) k.box('steel', cx + dx + sd * 0.68, yBase + py, cz + s * (hw + 0.04), 0.04, 0.04, 0.1);
        }
      }
    }
  }

  // Декоративная номерная пластина «СТРЕЛА» по центру борта
  k.box('dark', cx, yBase + 1.15, cz + doorSide * (hw + 0.045), 1.5, 0.34, 0.03);
  k.box('gold', cx, yBase + 1.15, cz + doorSide * (hw + 0.065), 1.38, 0.22, 0.015);

  // 5. Обтекаемые нос и хвост в ретро-стиле 50-х (оба торца)
  for (const end of [-1, 1]) {
    const ex = cx + end * (L / 2);
    // скруглённая торцевая секция (цилиндр-обтекатель + корпус)
    k.box('paintTeal', ex + end * 0.32, yBase + 1.12, cz, 0.64, 0.96, W - 0.16);
    k.cyl('paintTeal', ex + end * 0.55, yBase + 1.12, cz, 1.24, 0.96, 1.24, 14);
    k.box('stucCream', ex + end * 0.28, yBase + 2.18, cz, 0.56, 1.18, W - 0.24);
    k.cyl('stucCream', ex + end * 0.45, yBase + 2.18, cz, 1.16, 1.18, 1.16, 14);
    // золотой обруч-пояс вокруг обтекателя
    k.cyl('gold', ex + end * 0.55, yBase + 1.54, cz, 1.27, 0.11, 1.27, 14);
    // панорамное лобовое стекло кабины + центральный переплёт + козырёк
    k.box('dark', ex + end * 1.48, yBase + 2.08, cz, 0.16, 0.78, 1.72);
    k.box('glass', ex + end * 1.57, yBase + 2.08, cz, 0.05, 0.72, 1.64);
    k.box('steel', ex + end * 1.6, yBase + 2.08, cz, 0.05, 0.78, 0.06);
    k.box('steel', ex + end * 1.56, yBase + 2.52, cz, 0.28, 0.07, 1.82);
    // центральная круглая фара 50-х в хромированном ободке
    k.cyl('steel', ex + end * 1.74, yBase + 1.28, cz, 0.26, 0.18, 0.22, 14, [0, 0, Math.PI / 2]);
    k.cyl('lampN', ex + end * 1.84, yBase + 1.28, cz, 0.2, 0.04, 0.2, 14, [0, 0, Math.PI / 2]);
    // два красных габаритных огня по бокам
    for (const s of [-1, 1]) {
      k.cyl('steel', ex + end * 1.62, yBase + 1.04, cz + s * 0.72, 0.11, 0.14, 0.1, 10, [0, 0, Math.PI / 2]);
      k.cyl('redN', ex + end * 1.7, yBase + 1.04, cz + s * 0.72, 0.08, 0.04, 0.08, 10, [0, 0, Math.PI / 2]);
    }
    // решётка воздухозаборника под фарой (4 хромированные планки)
    k.box('dark', ex + end * 1.76, yBase + 0.86, cz, 0.08, 0.28, 0.92);
    for (const dy of [-0.09, -0.03, 0.03, 0.09]) {
      k.box('steel', ex + end * 1.81, yBase + 0.86 + dy, cz, 0.03, 0.025, 0.86);
    }
    // мощный буферный бампер
    k.box('steel', ex + end * 1.82, yBase + 0.62, cz, 0.22, 0.18, 1.86);
    k.box('dark', ex + end * 1.94, yBase + 0.62, cz, 0.06, 0.14, 1.4);
  }

  // 6. Крыша с обтекателем, вентиляционными грибками, блоком вентиляции и токоприёмником
  k.box('white', cx, yBase + 2.94, cz, L + 0.6, 0.22, W - 0.18);
  k.box('steel', cx, yBase + 3.09, cz, L - 0.4, 0.12, W - 0.65);
  // продольный короб вентиляции на крыше
  k.box('shutter', cx, yBase + 3.24, cz, 5.4, 0.22, 1.25);
  for (let gx = -2.1; gx <= 2.11; gx += 0.6) {
    k.box('dark', cx + gx, yBase + 3.24, cz + 0.64, 0.36, 0.12, 0.03);
    k.box('dark', cx + gx, yBase + 3.24, cz - 0.64, 0.36, 0.12, 0.03);
  }
  // 4 вентиляционных дефлектора-«грибка» на крыше
  for (const vx of [-4.4, -3.3, 3.3, 4.4]) {
    k.cyl('dark', cx + vx, yBase + 3.22, cz, 0.14, 0.16, 0.14, 10);
    k.cyl('steel', cx + vx, yBase + 3.32, cz, 0.26, 0.06, 0.18, 10);
  }
  // декоративный плавник 50-х сзади/спереди на крыше и сложенный токоприёмник
  for (const px of [-1.4, 1.4]) {
    k.cyl('gold', cx + px, yBase + 3.38, cz, 0.06, 0.1, 0.06, 8);
  }
  k.add('steel', new THREE.BoxGeometry(2.8, 0.04, 0.06), cx, yBase + 3.45, cz, [0, 0, 0.04]);
  k.box('steel', cx, yBase + 3.48, cz, 0.12, 0.05, 1.15);
}
