// Механика 10 (M6.5): «Рост и видимые изменения» — переиспользуемый модуль (L06 «Семенной Ковчег», грядки и клумбы).
// Стадия роста 0..3 вычисляется напрямую от игрового времени (plantedDay/plantedMin), без тикающих таймеров.
// Данные L06 «Семенной Ковчег»: бункер под Сухим Ключом у (315, 130), пазл питания холодильника ARK_POWER_PUZZLE,
// Бабка Зоя (выходит наружу по флагу ark_alive), клумбы в Сухом Ключе, Изделии и на базе.
// Документы: docs/missions/l06-seed-ark.md, docs/systems/legends-mechanics.md#10-рост-и-видимые-изменения
import { STATION } from '../anchors.ts';
import { DAY_MINUTES } from '../clock.ts';
import { S } from '../stages.ts';
import type { Interactable, NpcLook } from '../mission.ts';
import type { PowerPuzzle } from './power.ts';

export const MAX_GROWTH_PLOTS = 60;

/** Стадии роста: 0 — вскопанная земля/семена, 1 — ростки (2 дн.), 2 — стебли/кусты (5 дн.), 3 — цветение/урожай (10 дн.) */
export type GrowthStage = 0 | 1 | 2 | 3;

export type PlantSpecies =
  | 'sunflower_ksusha'  // Подсолнухи девочки Ксюши Ремез (ящик №114)
  | 'cucumber'          // Огурцы Ковчега
  | 'wheat'             // Пшеница Медногорска
  | 'clover'            // Донской клевер (для пчёл Хутора)
  | 'apple_sapling';    // Саженец яблони

export interface SpeciesInfo {
  id: PlantSpecies;
  name: string;
  desc: string;
  stageNames: [string, string, string, string];
  flowerColor: string;
  stemColor: string;
}

export const PLANT_SPECIES: Record<PlantSpecies, SpeciesInfo> = {
  sunflower_ksusha: {
    id: 'sunflower_ksusha',
    name: 'Подсолнухи Ксюши (ящик №114)',
    desc: 'Семена второклассницы Ксюши Ремез. Высаженные на солнце, они зовут Бабку Зою наружу впервые за 220 лет.',
    stageNames: ['Свежая грядка (семена Ксюши)', 'Зелёные ростки подсолнуха', 'Высокие стебли с бутонами', 'Цветущие подсолнухи Ксюши!'],
    flowerColor: '#f2c12e',
    stemColor: '#4c8c38',
  },
  cucumber: {
    id: 'cucumber',
    name: 'Огурцы Ковчега',
    desc: 'Хрустящие довоенные огурцы. Староста Агафья особенно ждёт их в Сухом Ключе.',
    stageNames: ['Вскопанная грядка (огурцы)', 'Всходы огурцов', 'Плетистые кусты', 'Цветущие огурцы с плодами!'],
    flowerColor: '#ffe04a',
    stemColor: '#3f7d32',
  },
  wheat: {
    id: 'wheat',
    name: 'Медногорская пшеница',
    desc: 'Золотой сорт из холодильного зала №1 — основа будущего хлеба долины.',
    stageNames: ['Засеянная полоса (пшеница)', 'Зелёная озимь', 'Колосящиеся стебли', 'Золотые колосья пшеницы!'],
    flowerColor: '#e0b84c',
    stemColor: '#78963c',
  },
  clover: {
    id: 'clover',
    name: 'Донской клевер',
    desc: 'Медоносная трава — привлекает пчёл с Хутора Пасечника.',
    stageNames: ['Посеянный клевер', 'Молодые трилистники', 'Густой зелёный ковёр', 'Цветущий клевер с пчёлами!'],
    flowerColor: '#d96ba8',
    stemColor: '#458a42',
  },
  apple_sapling: {
    id: 'apple_sapling',
    name: 'Яблонька Медногорска',
    desc: 'Редкий саженец из семенного фонда 2063 года.',
    stageNames: ['Лунка с семечком яблони', 'Тонкий побег', 'Окрепший саженец', 'Цветущая яблонька!'],
    flowerColor: '#ffdce6',
    stemColor: '#5c7c38',
  },
};

/** Сохраняемый объект роста в мире (механика 10) */
export interface GrowthPlot {
  id: string;
  spotId: string;
  species: PlantSpecies;
  x: number;
  z: number;
  place: 'klyuch' | 'izdelie' | 'gora' | 'hutor' | 'base';
  plantedDay: number;
  plantedMin: number;
  /** Имя игрока на деревянной табличке («Аллея Первоклассников») */
  plantedBy: string;
  watered?: boolean;
  trampled?: boolean;
}

export interface GardenSpot {
  id: string;
  name: string;
  place: GrowthPlot['place'];
  placeLabel: string;
  x: number;
  z: number;
}

/** Подготовленные клумбы и грядки по долине (Сухой Ключ, Изделие, Гора Мусора, Хутор, база) */
export const GARDEN_SPOTS: GardenSpot[] = [
  // Сухой Ключ — прямо у входа в Ковчег и на огороде деревни
  { id: 'spot_klyuch_ark1', name: 'Солнечная клумба у Ковчега №1', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 318.8, z: 570.4 },
  { id: 'spot_klyuch_ark2', name: 'Солнечная клумба у Ковчега №2', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 322.2, z: 570.4 },
  { id: 'spot_klyuch_f1', name: 'Грядка Сухого Ключа (запад)', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 312, z: 578 },
  { id: 'spot_klyuch_f2', name: 'Грядка Сухого Ключа (центр)', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 320, z: 578 },
  { id: 'spot_klyuch_f3', name: 'Грядка Сухого Ключа (восток)', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 338, z: 578 },
  { id: 'spot_klyuch_f4', name: 'Огород старосты Агафьи', place: 'klyuch', placeLabel: 'Сухой Ключ', x: 346, z: 578 },
  // Посёлок «Изделие» — у школы/теплицы и края чаши
  { id: 'spot_iz_school1', name: 'Аллея у школы Изделия (запад)', place: 'izdelie', placeLabel: 'Изделие', x: 744, z: -37.2 },
  { id: 'spot_iz_school2', name: 'Аллея у школы Изделия (восток)', place: 'izdelie', placeLabel: 'Изделие', x: 756, z: -37.2 },
  { id: 'spot_iz_crater1', name: 'Клумба у чаши Изделия (запад)', place: 'izdelie', placeLabel: 'Изделие', x: 741.5, z: -24.5 },
  { id: 'spot_iz_crater2', name: 'Клумба у чаши Изделия (восток)', place: 'izdelie', placeLabel: 'Изделие', x: 758.5, z: -24.5 },
  // Другие места долины
  { id: 'spot_gora_gaika', name: 'Клумба у дома Головы Гайки', place: 'gora', placeLabel: 'Гора Мусора', x: 1356, z: 78 },
  { id: 'spot_hutor_bees', name: 'Клеверная поляна у ульев', place: 'hutor', placeLabel: 'Хутор Пасечника', x: 1284.6, z: 616.6 },
  { id: 'spot_base_yard', name: 'Грядка на базе банды', place: 'base', placeLabel: 'Заправка «Атом-Ойл»', x: STATION.x - 5, z: STATION.z - 10 },
];

/** Пороги роста в игровых днях: 0 → 1 (2 дн.) → 2 (5 дн.) → 3 (10 дн.) */
export const GROWTH_DAY_THRESHOLDS: readonly [number, number, number, number] = [0, 2, 5, 10];

/** Сколько игровых дней прошло с момента посадки */
export function elapsedGameDays(plantedDay: number, plantedMin: number, currentDay: number, currentMin: number): number {
  const startTotal = (Math.max(1, Math.floor(plantedDay)) - 1) * DAY_MINUTES + plantedMin;
  const nowTotal = (Math.max(1, Math.floor(currentDay)) - 1) * DAY_MINUTES + currentMin;
  return Math.max(0, (nowTotal - startTotal) / DAY_MINUTES);
}

/** Вычислить текущую стадию роста (0..3) по игровому времени (механика 10 — не тикает, считается по часам) */
export function growthStageAt(plot: Pick<GrowthPlot, 'plantedDay' | 'plantedMin' | 'watered' | 'trampled'>, currentDay: number, currentMin: number): GrowthStage {
  if (plot.trampled) return 0;
  const days = elapsedGameDays(plot.plantedDay, plot.plantedMin, currentDay, currentMin) * (plot.watered ? 1.25 : 1);
  if (days >= GROWTH_DAY_THRESHOLDS[3]) return 3;
  if (days >= GROWTH_DAY_THRESHOLDS[2]) return 2;
  if (days >= GROWTH_DAY_THRESHOLDS[1]) return 1;
  return 0;
}

export function stageLabel(stage: GrowthStage, species: PlantSpecies): string {
  return PLANT_SPECIES[species]?.stageNames[stage] ?? 'Клумба';
}

/** Скидка на еду в поселении (−10%), если там растёт хотя бы одна живая клумба (стадия >= 1) */
export function foodDiscountForPlace(plots: GrowthPlot[], place: GrowthPlot['place'], currentDay: number, currentMin: number): number {
  const alive = plots.some(p => p.place === place && !p.trampled && growthStageAt(p, currentDay, currentMin) >= 1);
  return alive ? 0.1 : 0;
}

// ——— Данные L06 «Семенной Ковчег» ———

export const ARK_BUNKER = {
  /** Люк бункера «Семенной Ковчег» под Сухим Ключом */
  entrance: [315, 570] as [number, number],
  /** Колодец желаний в Сухом Ключе (places.ts: 325, 113) */
  well: [325, 553] as [number, number],
  /** Где сидит/стоит Бабка Зоя снаружи, когда ark_alive = true (рядом с подсолнухами у Ковчега) */
  zoyaOutside: [319.2, 571.9] as [number, number],
  zoyaYaw: Math.PI,
} as const;

/** Внешность Бабки Зои: гуль 247 лет, довоенный белый халат, соломенная шляпа (дорисовывается 3D-мешем) */
export const ZOYA_LOOK: NpcLook = {
  sex: 'f',
  skin: 0,
  hair: 'Hair_Long',
  hairColor: '#dedad0',
  suit: '#e6e2d6',
  trim: '#6ea858',
  beard: false,
  height: 0.92,
  build: 0.3,
  dirt: 0.25,
  mood: 'smile',
};

/** 4 холодильных зала «Ковчега» с критическими температурами (для UI) */
export interface ArkHallSpec {
  nodeId: string;
  name: string;
  tempOn: number;   // °C при питании
  tempOff: number;  // °C при отключении
  critTemp: number; // °C критический порог
  zone: 0 | 1;
}

export const ARK_HALLS: ArkHallSpec[] = [
  { nodeId: 'ark_hall_1', name: 'Зал 1 · Зерновые и пшеница', tempOn: -18, tempOff: -2, critTemp: 0, zone: 0 },
  { nodeId: 'ark_hall_2', name: 'Зал 2 · Огурцы и огород', tempOn: -14, tempOff: 1, critTemp: 2, zone: 1 },
  { nodeId: 'ark_hall_3', name: 'Зал 3 · Плодовый сад и клевер', tempOn: -12, tempOff: 2, critTemp: 4, zone: 0 },
  { nodeId: 'ark_hall_4', name: 'Зал 4 · Ящик №114 (подсолнухи Ксюши)', tempOn: -20, tempOff: -1, critTemp: 0, zone: 1 },
];

/** Пазл разводки питания холодильника «Семенного Ковчега» (механика 5, переиспользование PowerPuzzle):
 *  Бюджет 12 кВт. Отключить старый обогрев шлюза (4) и прожектор шахты (3),
 *  затем включить по порядку 4 холодильных зала (3 + 3 + 3 + 3 = 12 кВт) за 180 с! */
export const ARK_POWER_PUZZLE: PowerPuzzle = {
  id: 'ark_cryo_halls',
  title: 'СЕМЕННОЙ КОВЧЕГ · ПИТАНИЕ ХОЛОДИЛЬНИКОВ',
  unit: 'кВт',
  budget: 12,
  timeLimit: 180,
  nodes: [
    { id: 'ark_old_heater', name: 'Обогрев шлюза 2063 (лишнее)', draw: 4, initOn: true, zone: 0 },
    { id: 'ark_floodlight', name: 'Прожектор шахты (лишнее)', draw: 3, initOn: true, zone: 1 },
    { id: 'ark_hall_1', name: '1. Зал 1 · Пшеница и рожь', draw: 3, required: true, order: 1, zone: 0 },
    { id: 'ark_hall_2', name: '2. Зал 2 · Огурцы и овощи', draw: 3, required: true, order: 2, zone: 1 },
    { id: 'ark_hall_3', name: '3. Зал 3 · Сад и клевер', draw: 3, required: true, order: 3, zone: 0 },
    { id: 'ark_hall_4', name: '4. Зал 4 · Ящик №114 (Ксюша)', draw: 3, required: true, order: 4, zone: 1 },
  ],
};

export const L06_ARK = {
  xp: 900,
  wellCapsNeeded: 10,
  calmSpeechReq: 20,
  sunCableRepairReq: 50,
  batteriesNeeded: 3,
  sellSyndicateCaps: 1500,
  ksushaTapeId: 'voice_01',
} as const;

export type ArkChoice = 'none' | 'keep_alive' | 'sell_syndicate' | 'give_order' | 'tell_agafya';

export interface ArkState {
  wellCaps: number;
  discovered: boolean;
  entered: boolean;
  zoyaCalm: boolean;
  powerStabilized: boolean;
  permanentPower: 'none' | 'batteries' | 'sun2_cable';
  bugsThreat: number;
  choice: ArkChoice;
  agafyaTold: boolean;
  plots: GrowthPlot[];
}

export interface GrowthPlotView extends GrowthPlot {
  stage: GrowthStage;
  daysElapsed: number;
  label: string;
}

export interface MsgArk {
  open: boolean;
  state: Omit<ArkState, 'plots'>;
  plots: GrowthPlotView[];
  arkAlive: boolean;
  sun2Ready: boolean;
  worldDay: number;
  worldTime: number;
}

export function createEmptyArkState(): ArkState {
  return {
    wellCaps: 0,
    discovered: false,
    entered: false,
    zoyaCalm: false,
    powerStabilized: false,
    permanentPower: 'none',
    bugsThreat: 0,
    choice: 'none',
    agafyaTold: false,
    plots: [],
  };
}

/** Точки взаимодействия L06 (бункер у (315, 130), Бабка Зоя снаружи, клумбы) для подключения в places.ts */
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const L06_INTERACT: Interactable[] = [
  {
    id: 'l06_ark_hatch',
    name: 'Спуск в «Семенной Ковчег» (L06)',
    x: ARK_BUNKER.entrance[0],
    z: ARK_BUNKER.entrance[1],
    r: 2.4,
    hold: 1.0,
    stages: SURF_ST,
    place: true,
    town: 'klyuch',
  },
  {
    id: 'l06_zoya_outside',
    name: 'Бабка Зоя (у подсолнухов)',
    x: ARK_BUNKER.zoyaOutside[0],
    z: ARK_BUNKER.zoyaOutside[1],
    r: 2.2,
    hold: 0.4,
    stages: SURF_ST,
    place: true,
    town: 'klyuch',
    needs: 'ark_alive',
  },
  ...GARDEN_SPOTS.slice(0, 10).map(s => ({
    id: `l06_bed_${s.id}`,
    name: `Клумба: ${s.name}`,
    x: s.x,
    z: s.z,
    r: 2.0,
    hold: 0.8,
    stages: SURF_ST,
    place: true,
    ...(s.place === 'klyuch' || s.place === 'izdelie' ? { town: s.place } : {}),
  })),
];

export function sanitizeGrowthPlots(raw: unknown): GrowthPlot[] {
  if (!Array.isArray(raw)) return [];
  const validSpecies = new Set<string>(Object.keys(PLANT_SPECIES));
  const validPlaces = new Set<string>(['klyuch', 'izdelie', 'gora', 'hutor', 'base']);
  const out: GrowthPlot[] = [];
  for (const item of raw.slice(0, MAX_GROWTH_PLOTS)) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    if (typeof p.id !== 'string' || typeof p.spotId !== 'string') continue;
    if (!validSpecies.has(String(p.species)) || !validPlaces.has(String(p.place))) continue;
    if (typeof p.x !== 'number' || typeof p.z !== 'number' || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    if (typeof p.plantedDay !== 'number' || typeof p.plantedMin !== 'number') continue;
    out.push({
      id: p.id.slice(0, 64),
      spotId: p.spotId.slice(0, 64),
      species: p.species as PlantSpecies,
      x: p.x,
      z: p.z,
      place: p.place as GrowthPlot['place'],
      plantedDay: Math.max(1, Math.floor(p.plantedDay)),
      plantedMin: Math.max(0, Math.min(DAY_MINUTES, p.plantedMin)),
      plantedBy: typeof p.plantedBy === 'string' ? p.plantedBy.slice(0, 40) : 'Путник',
      watered: !!p.watered,
      trampled: !!p.trampled,
    });
  }
  return out;
}

export function sanitizeArkState(raw: unknown): ArkState {
  const base = createEmptyArkState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  base.wellCaps = typeof r.wellCaps === 'number' && Number.isFinite(r.wellCaps) ? Math.max(0, Math.floor(r.wellCaps)) : 0;
  base.discovered = !!r.discovered;
  base.entered = !!r.entered;
  base.zoyaCalm = !!r.zoyaCalm;
  base.powerStabilized = !!r.powerStabilized;
  base.permanentPower = r.permanentPower === 'batteries' || r.permanentPower === 'sun2_cable' ? r.permanentPower : 'none';
  base.bugsThreat = typeof r.bugsThreat === 'number' && Number.isFinite(r.bugsThreat) ? Math.max(0, Math.min(100, r.bugsThreat)) : 0;
  const choices = new Set<string>(['none', 'keep_alive', 'sell_syndicate', 'give_order', 'tell_agafya']);
  base.choice = choices.has(String(r.choice)) ? (r.choice as ArkChoice) : 'none';
  base.agafyaTold = !!r.agafyaTold;
  base.plots = sanitizeGrowthPlots(r.plots);
  return base;
}
