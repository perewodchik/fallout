// Палитра мира (docs/STYLE.md §2). Цвета в компонентах берутся отсюда по имени; новый цвет — сначала в библию стиля, потом сюда.
export const PAL = {
  // основа — 80% кадра
  sand: '#b89a6e', sandDark: '#7e6748', rust: '#8a4e2c', rustDark: '#4e2e1e', concrete: '#9c978c', concreteDark: '#5f5b54',
  wood: '#7a6650', woodDark: '#4a3d30', steel: '#6e7276', grass: '#7b7a52', bronze: '#5e4b32',   // бронза памятников, потемневшая
  // политая зелень города «Прогресс»: газоны и стриженые кусты. Сочнее выгоревшей травы долины — так видно, на кого тратят воду
  lawn: '#6a7f45', hedge: '#465a32', leafDark: '#2e3a22',
  // довоенная эмаль — 15%, всегда выгоревшая
  teal: '#5e8c86', cream: '#d9ccae', coral: '#b8644e', mustard: '#c39a3e', navy: '#3e4f66',
  // акценты — не больше 5% кадра
  vaultBlue: '#2f5da8', vaultYellow: '#e8b83a', neonRed: '#ff5a3c', neonTeal: '#4fe0d0', radGreen: '#7cff4f', amber: '#ffb000', danger: '#d9381e',
  // свет ламп (STYLE.md §4): накаливание, лампочка на проводе, бар, сцена, холодный больничный, луна в окне, печка, бассейн
  lampWarm: '#ffd9a0', lampBulb: '#ffcf8a', lampBar: '#ffbe70', lampStage: '#ffc8a0', lampSoft: '#ffe6b8', lampCold: '#e6f0ff', lampMoon: '#9fb8e0', lampFire: '#ff9a4a', lampPool: '#9fe8e0', lampSky: '#fff4dc',
  skyPaint: '#6fa9d0', skyNight: '#16283f', chalkboard: '#1f3d34',   // Убежище 12: нарисованное небо днём и ночью, школьная доска
  // бой: вспышка у дула, трассер, гильзы, искры, дым, пробоина, кровь
  flash: '#ffd890', tracer: '#ffe9b8', tracerCore: '#fff6d8', tracerTail: '#ff9432', enemyTracer: '#ff522e',
  brass: '#cca349', shellRed: '#a82e20', sparkHot: '#ffd36b', sparkElec: '#7ce8ff', smokeGun: '#9e978a', scorch: '#1a1510',
  blood: '#5c1c14', ghoulBlood: '#4a3a1c',
} as const;
export type PalName = keyof typeof PAL;
