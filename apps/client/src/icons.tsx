// Картинки предметов для браслета: свои рисунки линией, цвет — люминофор экрана (currentColor). Поле 64×64.
// Обозначения: f — залитая фигура, h — полутон, l — линия, t — тонкая линия, d — вырез (цвет фона).
import { ITEMS } from '@db/shared';

const f = (d: string) => `<path d="${d}" fill="currentColor"/>`, h = (d: string) => `<path d="${d}" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.8"/>`;
const l = (d: string, w = 2.2) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}"/>`, t = (d: string) => l(d, 1.2), d = (p: string) => `<path d="${p}" fill="#03100a"/>`;
const c = (x: number, y: number, r: number, fill = 0, w = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill ? 'currentColor' : 'none'}" fill-opacity="${fill}" stroke="currentColor" stroke-width="${w}"/>`;
const r = (x: number, y: number, w: number, ht: number, fill = 0.28, rx = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="${rx}" fill="currentColor" fill-opacity="${fill}" stroke="currentColor" stroke-width="1.8"/>`;
const word = (x: number, y: number, s: string, px = 9) => `<text x="${x}" y="${y}" font-size="${px}" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="Iosevka, monospace">${s}</text>`;

/** Патроны: три в ряд, форма пули и гильзы — по калибру */
const rounds = (w: number, hh: number, tip: number, n = 3, label = '') => Array.from({ length: n }, (_, i) => { const x = 32 + (i - (n - 1) / 2) * (w + 5), b = 50;
  return r(x - w / 2, b - hh, w, hh, 0.28) + f(`M${x - w / 2 + 1} ${b - hh - 1.5} Q${x - w / 2 + 1} ${b - hh - tip * 0.6} ${x} ${b - hh - tip} Q${x + w / 2 - 1} ${b - hh - tip * 0.6} ${x + w / 2 - 1} ${b - hh - 1.5}Z`) + l(`M${x - w / 2 - 1} ${b} h${w + 2}`, 3); }).join('') + (label ? word(32, 61, label, 8) : '');
const key = (head: string) => head + r(29.5, 26, 5, 28, 0.6) + f('M34 44h8v4h-8zM34 50h6v4h-6z');
const cassette = (n: string) => r(8, 16, 48, 32, 0.2, 3) + r(14, 21, 36, 15, 0.12) + c(24, 28.5, 4.5) + c(40, 28.5, 4.5) + c(24, 28.5, 1.2, 1) + c(40, 28.5, 1.2, 1) + t('M28.5 25h7M28.5 32h7') + l('M18 48l3-7h22l3 7', 1.8) + word(32, 46.5, n, 7);
const meat = h('M14 40c-4-10 4-22 17-23 12-1 20 7 19 16-1 10-11 10-17 15-7 5-16 2-19-8z') + l('M22 37c0-7 5-12 12-12') + c(39, 31, 4.5, 0.1);

const ART: Record<string, string> = {
  // ——— оружие ———
  pistol10: f('M8 18h44v4h4v7H33l-2 5h-9l-5 17H6l6-20-4-3z') + d('M27 30h3l-1 3h-4zM12 20.5h24v1.5H12zM40 20.5h8v1.5h-8z') + f('M12 14.5h4V18h-4zM48 15h3v3h-3z'),
  revolver44: f('M5 20h7l3-4 6 3h39v6H36v7H25l-3 3-5 16H6l5-18-4-4z') + d('M25 21h9v2h-9zM25 25h9v2h-9z') + l('M22 34c0 5 8 5 9-1') + f('M55 16.5h4V19h-4z'),
  smg: f('M4 22h8v-4h28v4h16v4H40v5h-5v18h-7V31h-6l-4 13h-9l4-13H4z') + d('M16 20.5h18v1.5H16z') + l('M5 23v12h4') + f('M30 14h3v4h-3z'),
  rifle: f('M2 25l12-2h26v2h22v3H44l-2 3h-6l3 13h-7l-4-12h-5l-3 8h-6l3-9-14 3z') + d('M27 26h10v1.5H27z') + f('M24 18h12v3H24zM26 20h2v3h-2zM32 20h2v3h-2zM58 21h2v4h-2z'),
  tesla: f('M2 36l13-9h24v9H26l-4 8h-7l2-8-10 4z') + l('M40 26v12M45 25v14M50 26v12') + f('M53 24h9v3h-9zM53 36h9v3h-9z') + l('M56 28l3 3-4 1 3 3'),
  hunting: f('M2 34l16-9h22v2h22v2.5H42l-4 2.5H24l-3 4-19 6z') + f('M20 17h22v4H20zM18 16h4v6h-4zM40 15.5h5v7h-5zM25 21h2.5v4H25zM35 21h2.5v4H35z') + l('M26 33c0 4 6 4 6 0'),
  sawnoff: f('M4 44l11-17 8-5h38v3.5H30V27h31v3.5H31l-5 3-5 1-8 12z') + l('M22 35c1 5 8 4 8-1') + f('M18 18.5l5 1-1 4z'),
  shotgun: f('M2 36l14-9h46v3H36v1h20v2.5H26l-4 1-8 5-12 5z') + r(36, 29, 14, 6, 0.7) + l('M22 35c0 4 6 4 6 0'),
  nade: h('M32 22c11 0 15 8 15 16s-6 17-15 17-15-9-15-17 4-16 15-16z') + t('M18 34h28M17 41h30M20 48h24M25 24v30M32 22v33M39 24v30') + f('M27 13h10v9H27z') + l('M37 15l9 5 2 12') + c(22, 14, 4.5),
  baton: f('M12 56l-4-4 30-30 4 4z') + f('M40 24L54 10c3-2 6 2 4 4L44 28z') + l('M14 46l5 5M19 41l5 5', 1.4) + c(10, 54, 2, 0.2),
  // ——— патроны ———
  ammo_arc: r(14, 16, 10, 32, 2) + r(27, 16, 10, 32, 2) + r(40, 16, 10, 32, 2) + l('M20 24l-3 8h4l-3 8M33 24l-3 8h4l-3 8M46 24l-3 8h4l-3 8'),
  ammo10: rounds(9, 17, 9, 3, '10 ММ'), ammo44: rounds(10, 20, 8, 3, '.44'), ammo556: rounds(7, 25, 13, 4, '5.56'), ammo308: rounds(9, 27, 15, 3, '.308'),
  shell12: [18, 32, 46].map(x => r(x - 5.5, 16, 11, 25, 0.2) + r(x - 6, 41, 12, 9, 0.9) + t(`M${x - 3} 20v18M${x} 20v18M${x + 3} 20v18`)).join('') + word(32, 61, '12 К', 8),
  // ——— помощь ———
  stim: `<g transform="rotate(45 32 32)">${r(24, 18, 16, 24, 0.2, 2) + f('M26 27h12v13H26z') + l('M32 42v5M32 47v14', 2) + l('M32 18V7M25 7h14', 3) + t('M36 22h4M36 26h4M36 30h4')}${r(28, 42, 8, 4, 0.8)}</g>` + l('M46 44h10M51 39v10', 3),
  stew: r(14, 16, 36, 36, 0.18, 2) + l('M14 22h36M14 46h36') + `<ellipse cx="32" cy="16" rx="18" ry="4" fill="currentColor" fill-opacity=".5" stroke="currentColor" stroke-width="1.8"/>` + h('M22 40c0-6 4-9 10-9s10 3 10 9z') + t('M28 28c0-2 2-2 2-4M34 28c0-2 2-2 2-4'),
  cola: h('M27 6h10v10c0 5 6 7 6 14v24c0 3-2 4-4 4H25c-2 0-4-1-4-4V30c0-7 6-9 6-14z') + f('M26 4h12v5H26z') + r(21, 32, 22, 13, 0.9, 0) + `<text x="32" y="41.5" font-size="8" font-weight="700" text-anchor="middle" fill="#03100a" font-family="Iosevka, monospace">ЯДЕР</text>` + t('M27 18v8'),
  water: h('M26 14h12c1 6 8 7 8 14v26c0 2-1 3-3 3H21c-2 0-3-1-3-3V28c0-7 7-8 8-14z') + f('M25 6h14v7H25z') + f('M32 30c5 7 6 9 6 12a6 6 0 01-12 0c0-3 1-5 6-12z'),
  bandage: c(26, 34, 16, 0.2) + c(26, 34, 10) + c(26, 34, 4, 0.5) + h('M26 50h32v-9H41') + t('M46 41v9M51 41v9') + l('M23 18.5h6', 2),
  venison: meat + f('M47 45l6 6c4-1 6 3 3 5 0 4-5 4-6 0l-7-6z'),
  crabmeat: h('M30 54c-10-4-14-15-9-23 3-6 9-8 14-6l-4 9 9-3c3 8-1 20-10 23z') + h('M34 24c0-8 7-15 16-15-2 5-5 8-5 12 5-1 8-3 11-7 2 10-6 18-16 18z') + t('M24 37l6 3M24 44l6 1'),
  honey: h('M18 24h28l3 6v22c0 3-2 5-5 5H20c-3 0-5-2-5-5V30z') + r(17, 16, 30, 8, 0.6, 2) + f('M24 35l4-2.5 4 2.5v5L28 42.5 24 40zM32 35l4-2.5 4 2.5v5L36 42.5 32 40zM28 43.5l4-2.5 4 2.5v5L32 51l-4-2.5z') + l('M40 16l10-11', 2.6),
  pickles: h('M18 24h28l3 6v22c0 3-2 5-5 5H20c-3 0-5-2-5-5V30z') + r(17, 16, 30, 8, 0.6, 2) + f('M25 31c3 0 4 4 4 10s-1 11-4 11-4-5-4-11 1-10 4-10zM37 33c3 0 4 3 4 9s-1 10-4 10-4-4-4-10 1-9 4-9z') + d('M24 36h2v1.2h-2zM25 44h2v1.2h-2zM36 39h2v1.2h-2zM37 46h2v1.2h-2z'),
  // ——— важное ———
  talons: r(8, 18, 42, 22, 0.15, 2) + r(14, 25, 42, 22, 0.3, 2) + c(35, 36, 6.5) + word(35, 39.5, '67', 8) + t('M18 30h6M18 42h6M46 30h6M46 42h6'),
  caps: c(26, 38, 15, 0.2) + c(26, 38, 9.5) + t('M26 23v-3M37 27l2-2M41 38h3M15 27l-2-2M11 38H8M15 49l-2 2M37 49l2 2M26 53v3') + f('M26 31l2 5h5l-4 3.500 1.500 5L26 41.500 21.500 44.500l1.500-5-4-3.500h5z') + c(45, 20, 11, 0.2) + c(45, 20, 6.5),
  tape1: cassette('ВЕРА 1'), tape2: cassette('ВЕРА 2'), tape3: cassette('ВЕРА 3'), tape4: cassette('ВЕРА 4'), tape5: cassette('ВЕРА 5'), tape6: cassette('ВЕРА 6'), vinyl_twist: c(32, 32, 24, 0.3, 2) + c(32, 32, 16) + c(32, 32, 8, 0.5) + c(32, 32, 2, 1),
  m03_wheel_part: c(32, 32, 22, 0.22, 4) + c(32, 32, 11, 0.3, 2) + c(32, 32, 3.2, 1) + t('M32 21v-8M32 51v-8M21 32h-8M51 32h-8'),
  m03_battery_part: r(10, 18, 44, 34, 0.2, 2) + f('M16 12h8v6h-8zM40 12h8v6h-8z') + l('M18 33h8M22 29v8M38 33h8', 2.4),
  m03_fuel_part: h('M16 18h26l8 8v28H16z') + f('M38 11h10v7H38z') + l('M22 29l20 18M42 29L22 47', 2) + l('M20 18v-5h14v5', 2.2),
  catalyst_zhivitsa: r(16, 18, 32, 34, 0.25, 4) + f('M26 10h12v8H26z') + l('M22 25h20M22 32h20M22 39h20M22 46h20', 2) + l('M16 35h-6M48 35h6', 3),
  valve67: c(32, 34, 13, 0.3, 4) + r(28, 8, 8, 16, 0.5, 2) + l('M18 10h28M8 34h12M44 34h12', 4) + c(32, 34, 4, 0.8),
  core_garden: c(32, 32, 20, 0.16, 4) + c(32, 32, 9, 0.7) + l('M32 6v8M32 50v8M6 32h8M50 32h8', 3) + f('M32 24c6 3 7 10 0 16-7-6-6-13 0-16z'),
  vera_tape12: cassette('ВЕРА 12'), v12_card: r(10, 16, 44, 32, 0.18, 2) + t('M16 24h20M16 30h14') + c(20, 40, 4.5, 0.5) + c(32, 40, 4.5, 0.5) + c(44, 40, 4.5, 0.15),
  v12_waltz: r(14, 8, 36, 48, 0.15, 2) + t('M19 18h26M19 22h26M19 26h26M19 36h26M19 40h26M19 44h26') + c(26, 27, 3, 1) + c(38, 45, 3, 1) + l('M29 27V14M41 45V32', 2),
  luchinskaya_waybill: r(14, 10, 36, 44, 0.18, 2) + t('M20 20h24M20 27h24M20 34h18M20 41h22') + c(40, 45, 5, 0.4),
  card77: `<g transform="rotate(-10 32 32)">${r(8, 17, 48, 30, 0.2, 3) + f('M8 22h48v5H8z') + r(13, 32, 11, 10, 0.5) + word(42, 43, '67', 14) + t('M28 33h6M28 37h5')}</g>`,
  parcel: h('M8 24l24-10 24 10v24L32 58 8 48z') + l('M8 24l24 10 24-10M32 34v24') + t('M20 19l24 10v24M44 19L20 29v24') + c(32, 22, 2, 1),
  pulse3: h('M12 20h40l4 6v14l-4 6H12l-4-6V26z') + r(17, 24, 24, 17, 0.12, 2) + l('M19 33h5l2-5 4 9 2.500-4H39', 1.8) + c(48, 28, 2.6, 0.8) + c(48, 37, 2.6, 0.8) + l('M18 20l3-9h22l3 9M18 46l3 8h22l3-8', 2),
  king_key: key(h('M18 8l7 6 7-9 7 9 7-6-2 17H20z') + c(32, 19, 3, 0.8)), barn_key: key(c(32, 16, 10, 0.2, 3) + c(32, 16, 4.5)), safe_key: key(r(21, 7, 22, 18, 0.25, 3) + c(32, 16, 4)),
  // ——— хлам ———
  pins: l('M16 52L40 10c2-3 6-1 5 2L24 54', 2.2) + l('M30 54l20-32c2-3 5-1 4 2L38 55', 2.2) + t('M20 45l3 2'),
  tape: c(32, 32, 21, 0.25, 2.4) + c(32, 32, 10, 0, 2.4) + t('M32 11a21 21 0 0115 6M32 53a21 21 0 01-15-6') + h('M47 46l11 7-3 5-13-7'),
  can: r(19, 20, 26, 34, 0.12, 2) + `<ellipse cx="32" cy="20" rx="13" ry="3.500" fill="none" stroke="currentColor" stroke-width="1.8"/>` + h('M20 18L26 6c6-2 13 0 16 4l-3 8') + t('M19 28h26M19 46h26M24 30v14M40 30v14'),
  fuse: r(14, 24, 36, 16, 0.12, 8) + f('M8 25h12v14H8zM44 25h12v14H44z') + l('M20 32c4-7 7 7 12 0s8 7 12 0', 1.6) + l('M3 32h5M56 32h5', 3),
  toaster: h('M8 30c0-9 5-12 12-12h24c7 0 12 3 12 12v20H8z') + l('M18 18V9h11v9M34 18V9h11v9') + c(16, 42, 3, 0.8) + l('M56 30h4v6', 2.4) + t('M24 30h24M24 35h24M24 40h24') + f('M12 50h6v4h-6zM46 50h6v4h-6z'),
  typewriter: h('M12 32h40l6 22H6z') + r(8, 22, 48, 8, 0.5, 4) + r(18, 6, 28, 16, 0.08) + t('M22 11h20M22 15h14') + [0, 1, 2].map(i => Array.from({ length: 6 - (i === 2 ? 2 : 0) }, (_, k) => c(16 + i + k * 6.200 + (i === 2 ? 5 : 0), 38 + i * 5.5, 1.6, 0.9, 0.8)).join('')).join(''),
  phone: h('M14 34l6-8h24l6 8 4 20H10z') + c(32, 42, 8) + c(32, 42, 2.5, 0.8) + f('M8 25c0-9 10-13 24-13s24 4 24 13l-9 3-4-7H21l-4 7z') + t('M32 35.500v1M38 38l-1 1M26 38l1 1M39 43h-1M25 43h1'),
  clock: c(32, 36, 19, 0.15, 2.4) + l('M32 25v11l8 5', 2.4) + h('M12 20c-1-7 8-13 14-8zM52 20c1-7-8-13-14-8z') + l('M19 52l-5 6M45 52l5 6', 3) + t('M32 20v2M32 50v2M48 36h-2M16 36h2'),
  tube_radio: h('M8 56V28c0-13 10-20 24-20s24 7 24 20v28z') + c(32, 25, 10, 0.1) + t('M24 20h16M22 25h20M24 30h16') + r(16, 40, 32, 5, 0.1) + l('M36 40v5', 2) + c(20, 50, 3, 0.8) + c(44, 50, 3, 0.8),
  cleaner: h('M22 24h20c5 4 6 8 6 13v18c0 2-1 3-3 3H19c-2 0-3-1-3-3V37c0-5 1-9 6-13z') + f('M26 15h12v8H26zM20 8h20v7H24l-4 6h-4l4-8z') + r(21, 36, 22, 14, 0.1) + t('M25 41h14M25 45h9') + l('M46 8h5M46 12h4', 1.4),
  rags: h('M8 40c4-12 12-8 18-16s14-8 20-2 8 10 12 18c-4 10-14 8-20 12S16 56 8 40z') + t('M16 40c6-2 8-8 14-10M28 46c4-6 12-6 16-12M42 24c2 4 6 6 10 14') + r(36, 38, 8, 7, 0.4),
  pipe: `<g transform="rotate(-35 32 32)">${r(6, 26, 52, 12, 0.25, 1) + r(4, 24, 8, 16, 0.7) + r(50, 24, 8, 16, 0.7) + t('M16 30h30')}</g>`,
  hide: h('M22 8l10 5 10-5 4 10 10 2-5 12 5 14-11 1-5 10-8-5-8 5-5-10-11-1 5-14-5-12 10-2z') + t('M32 18v28M24 24l5 4M40 24l-5 4M24 40l5-4M40 40l-5-4'),
  flow_regulator: r(20, 24, 24, 26, 0.35, 3) + r(27, 12, 10, 12, 0.6, 2) + f('M24 8h16v4H24z') + l('M20 37h-8M44 37h8', 4) + l('M11 29v16M53 29v16', 3) + c(32, 37, 7, 0.1) + l('M32 37l4-4', 2) + t('M22 55h20M32 14v8'),
  servo: r(12, 20, 30, 28, 0.25, 2) + c(27, 34, 9) + c(27, 34, 3, 0.9) + t('M27 25v-3M27 43v3M18 34h-3M36 34h3') + h('M42 28h8v-8h8v10l-6 6H42z') + l('M16 20v-8h8M16 48v6', 2),
  // ——— детали ———
  steel: h('M8 44l8-12h22l-6 12zM26 30l8-12h22l-6 12zM34 44l5-8 5-6h14l-8 14z') + t('M16 32l4 4M34 18l4 4'),
  wood: [14, 27, 40].map((y, i) => r(6 + i * 2, y, 50 - i * 2, 10, 0.2) + t(`M${12 + i * 2} ${y + 4}h18M${34} ${y + 6.5}h16`)).join('') + c(48, 45, 2),
  concrete: h('M14 24c6-4 12-6 18-6s12 2 18 6l4 28c-6 3-38 3-44 0z') + l('M20 20l4-9h16l4 9', 2) + word(32, 42, 'М400', 10) + t('M16 30h32M15 46h34'),
  copper: [0, 1, 2, 3].map(i => `<ellipse cx="32" cy="${22 + i * 7}" rx="20" ry="7" fill="currentColor" fill-opacity="${i ? 0 : 0.15}" stroke="currentColor" stroke-width="2"/>`).join('') + l('M52 43c6 2 6 8 2 11', 2),
  spring: l('M18 8h26M18 14l28 5M18 24l28-5M18 24l28 5M18 34l28-5M18 34l28 5M18 44l28-5M18 44l28 5M18 54h28', 2.600),
  screw: `<g transform="rotate(35 32 32)">${f('M22 8h20l-3 8H25z') + h('M28 16h8v30l-4 10-4-10z') + t('M26 22l12 3M26 28l12 3M26 34l12 3M26 40l12 3')}</g>`,
  glue: h('M22 26h20l4 28H18z') + f('M28 8h8l3 18H25z') + r(23, 35, 18, 11, 0.1) + word(32, 43.5, 'КЛЕЙ', 7) + f('M32 1l2.500 5h-5z'),
  cloth: h('M10 18h36v34H10z') + h('M46 18c6-4 10 2 8 8v30c-2 4-8 2-8-4z') + t('M10 26h36M10 34h36M10 42h36M19 18v34M28 18v34M37 18v34'),
  plastic: h('M14 46l8-30h12l-4 30zM32 48l10-26h12l-6 26z') + c(15, 53, 3, 0.4) + c(26, 55, 2.5, 0.4) + c(42, 55, 3, 0.4),
  chem: h('M26 8h12v16l12 26c2 4 0 7-4 7H18c-4 0-6-3-4-7l12-26z') + f('M20 42h24l5 10c1 2 0 3-2 3H17c-2 0-3-1-2-3z') + l('M23 8h18', 3) + c(30, 34, 2, 0.4) + c(36, 29, 1.5, 0.4),
  elec: r(10, 14, 44, 36, 0.15) + r(20, 22, 14, 14, 0.8) + t('M16 25h4M16 29h4M16 33h4M34 25h5v-5h9M34 29h12v10M34 33h4v11H20v-4') + c(48, 20, 2) + c(46, 41, 2.500) + r(16, 41, 5, 5, 0.6),
};
const FALLBACK = h('M10 22l22-10 22 10v22L32 54 10 44z') + l('M10 22l22 10 22-10M32 32v22');

export function ItemIcon({ id, size = 34 }: { id: string; size?: number }) {
  return <svg className="iicon" width={size} height={size} viewBox="0 0 64 64" strokeLinejoin="round" strokeLinecap="round" role="img" aria-label={ITEMS[id]?.name} dangerouslySetInnerHTML={{ __html: ART[id] ?? FALLBACK }} />;
}
export const hasIcon = (id: string) => !!ART[id];
