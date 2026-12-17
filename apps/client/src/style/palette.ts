// Палитра мира (docs/STYLE.md §2). Цвета в компонентах берутся отсюда по имени; новый цвет — сначала в библию стиля, потом сюда.
export const PAL = {
  // основа — 80% кадра
  sand: '#b89a6e', sandDark: '#7e6748', rust: '#8a4e2c', rustDark: '#4e2e1e', concrete: '#9c978c', concreteDark: '#5f5b54',
  wood: '#7a6650', woodDark: '#4a3d30', steel: '#6e7276', grass: '#7b7a52', bronze: '#5e4b32',   // бронза памятников, потемневшая
  // довоенная эмаль — 15%, всегда выгоревшая
  teal: '#5e8c86', cream: '#d9ccae', coral: '#b8644e', mustard: '#c39a3e', navy: '#3e4f66',
  // акценты — не больше 5% кадра
  vaultBlue: '#2f5da8', vaultYellow: '#e8b83a', neonRed: '#ff5a3c', neonTeal: '#4fe0d0', radGreen: '#7cff4f', amber: '#ffb000', danger: '#d9381e',
  // бой: вспышка у дула, трассер, кровь и пыль от попадания
  flash: '#ffd890', tracer: '#ffe9b8', blood: '#5c1c14', ghoulBlood: '#4a3a1c',
} as const;
export type PalName = keyof typeof PAL;
