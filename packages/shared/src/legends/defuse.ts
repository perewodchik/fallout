// Механика 1 (M6.5): «Обезвреживание вдвоём» — переиспользуемый модуль (L01, мины, сейфы с ловушкой).
// Генерация схемы из сида (4 этапа), раздельная видимость для дуэта (техник видит провода, чтец — инструкцию на браслете),
// соло — всё вместе, но таймер вдвое короче. Документ: docs/systems/legends-mechanics.md#1-обезвреживание-вдвоём

export type WireColor = 'red' | 'blue' | 'yellow' | 'white' | 'green';
export const WIRE_LABELS: Record<WireColor, { name: string; hex: string }> = {
  red: { name: 'красный', hex: '#d9483b' },
  blue: { name: 'синий', hex: '#3d82d6' },
  yellow: { name: 'жёлтый', hex: '#e2b838' },
  white: { name: 'белый', hex: '#d8d5c8' },
  green: { name: 'зелёный', hex: '#54b862' },
};
const COLORS: WireColor[] = ['red', 'blue', 'yellow', 'white', 'green'];

export type DefuseMode = 'defuse' | 'arm';

export interface DefuseWire {
  id: number;
  color: WireColor;
  terminal: number; // 1..4
}

export interface DefuseStage {
  stage: number; // 1..4
  wires: DefuseWire[];
  /** Инструкция для игрока Б (чтеца): условное правило на русском */
  manual: string;
  /** Верный id провода (хранится только на сервере!) */
  answer: number;
}

export interface DefusePuzzle {
  seed: number;
  mode: DefuseMode;
  stages: DefuseStage[];
}

/** Вид состояния мини-игры, отправляемый конкретному клиенту (асимметричная видимость!) */
export interface MsgDefuse {
  open: boolean;
  id: string;
  mode: DefuseMode;
  role: 'tech' | 'reader' | 'solo' | 'spectator';
  techName: string;
  readerName?: string;
  stage: number; // 0..3
  total: number; // 4
  timeLeft: number; // с
  errors: number;
  maxErrors: number;
  /** Видно ТОЛЬКО tech и solo */
  wires?: DefuseWire[];
  /** Видно ТОЛЬКО reader и solo */
  manual?: string;
  note?: string;
}

export const DEFUSE_STAGES = 4;
export const DEFUSE_DUO_TIME = 90;
export const DEFUSE_SOLO_TIME = 45;
export const DEFUSE_ERR_PENALTY = 20;
export const DEFUSE_MAX_ERRORS = 3;

function lcg(seed: number) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Сгенерировать детерминированную 4-этапную схему из сида */
export function makeDefusePuzzle(seed: number, mode: DefuseMode = 'defuse'): DefusePuzzle {
  const rnd = lcg(seed);
  const act = mode === 'defuse' ? 'режь' : 'подключи';
  const stages: DefuseStage[] = [];
  for (let st = 0; st < DEFUSE_STAGES; st++) {
    // 4 уникальных цвета на 4 клеммах в перемешанном порядке
    const pool = [...COLORS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 4);
    const terms = [1, 2, 3, 4];
    for (let i = terms.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [terms[i], terms[j]] = [terms[j], terms[i]];
    }
    const wires: DefuseWire[] = picked.map((color, idx) => ({ id: idx + 1, color, terminal: terms[idx] }));

    // Строим ветвящееся правило (1 из 3 шаблонов), чтобы нельзя было заучить наизусть
    const kind = Math.floor(rnd() * 3);
    let manual = '';
    let answer = wires[0].id;
    const wA = wires[0], wB = wires[1], wC = wires[2], wD = wires[3];

    if (kind === 0) {
      // «Если <цвет A> идёт к клемме <T> — <act> <цвет B>; иначе — <цвет C>.»
      const condTrue = rnd() < 0.5;
      const askTerm = condTrue ? wA.terminal : ((wA.terminal % 4) + 1);
      const target = condTrue ? wB : wC;
      answer = target.id;
      manual = `Этап ${st + 1}: Если ${WIRE_LABELS[wA.color].name} провод идёт к клемме ${askTerm} — ${act} ${WIRE_LABELS[wB.color].name}. Иначе — ${act} ${WIRE_LABELS[wC.color].name}.`;
    } else if (kind === 1) {
      // «Если есть <цвет X> — <act> провод на клемме <T>; иначе — <цвет D>.»
      const condTrue = rnd() < 0.5;
      const missing = pool[4];
      const askColor = condTrue ? wA.color : missing;
      const target = condTrue ? wB : wD;
      answer = target.id;
      manual = `Этап ${st + 1}: Если в пучке есть ${WIRE_LABELS[askColor].name} провод — ${act} провод на клемме ${wB.terminal}. Иначе — ${act} ${WIRE_LABELS[wD.color].name}.`;
    } else {
      // «Если <цвет A> на чётной клемме — <act> <цвет C>; иначе — провод на клемме <T>.»
      const isEven = wA.terminal % 2 === 0;
      const target = isEven ? wC : wD;
      answer = target.id;
      manual = `Этап ${st + 1}: Если ${WIRE_LABELS[wA.color].name} провод на чётной клемме (2 или 4) — ${act} ${WIRE_LABELS[wC.color].name}. Иначе — ${act} провод на клемме ${wD.terminal}.`;
    }

    stages.push({ stage: st + 1, wires, manual, answer });
  }
  return { seed, mode, stages };
}

export function evalDefuseWire(puzzle: DefusePuzzle, stageIdx: number, wireId: number): boolean {
  const st = puzzle.stages[stageIdx];
  return !!st && st.answer === wireId;
}
