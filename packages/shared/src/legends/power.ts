// Механика 5 (M6.5): «Разводка питания» — переиспользуемый модуль (L01-В «Солнце-2», L06 «Семенной Ковчег», убежища).
// Бюджет мощности, потребители с критичностью и порядком включения, совместное управление рубильниками.
// Документ: docs/systems/legends-mechanics.md#5-разводка-питания

export interface PowerNode {
  id: string;
  name: string;
  /** Потребление энергии (МВт или кВт) */
  draw: number;
  /** Обязательно включить для запуска */
  required?: boolean;
  /** Номер порядка включения (1, 2, 3…) среди последовательных узлов */
  order?: number;
  /** Начальное состояние */
  initOn?: boolean;
  /** Группа/зал для распределения в дуэте (0 или 1) */
  zone?: number;
}

export interface PowerPuzzle {
  id: string;
  title: string;
  unit: string;
  budget: number;
  timeLimit: number; // с
  nodes: PowerNode[];
}

export interface PowerState {
  id: string;
  on: Record<string, boolean>;
  activatedOrder: string[];
  timeLeft: number;
  solved: boolean;
  error?: string;
}

export interface MsgPower {
  open: boolean;
  id: string;
  title: string;
  unit: string;
  budget: number;
  used: number;
  timeLeft: number;
  nodes: (PowerNode & { on: boolean })[];
  orderDone: string[];
  error?: string;
}

/** Схема подвала реактора «Солнце-2» (L01-В): бюджет 10 МВт.
 *  Сначала нужно отключить старое аварийное освещение (3) и вспомогательную вентиляцию (2),
 *  затем включить по порядку: Охлаждение (3) → Дренаж (2) → Возбуждение (4) → Шина Изделия (1) = 10 МВт! */
export const SUN2_POWER_PUZZLE: PowerPuzzle = {
  id: 'sun2_reactor',
  title: 'ПУЛЬТ «СОЛНЦЕ-2» · РАЗВОДКА ПИТАНИЯ',
  unit: 'МВт',
  budget: 10,
  timeLimit: 120,
  nodes: [
    { id: 'old_lights', name: 'Аварийный свет 2077 (лишнее)', draw: 3, initOn: true, zone: 0 },
    { id: 'vent_aux', name: 'Затопленная вентиляция (лишнее)', draw: 2, initOn: true, zone: 1 },
    { id: 'cool', name: '1. Охлаждение контура', draw: 3, required: true, order: 1, zone: 0 },
    { id: 'pump', name: '2. Дренажный насос чаши', draw: 2, required: true, order: 2, zone: 1 },
    { id: 'core', name: '3. Возбуждение «Солнца-2»', draw: 4, required: true, order: 3, zone: 0 },
    { id: 'grid', name: '4. Шина посёлка «Изделие»', draw: 1, required: true, order: 4, zone: 1 },
  ],
};

export function createPowerState(puzzle: PowerPuzzle): PowerState {
  const on: Record<string, boolean> = {};
  for (const n of puzzle.nodes) on[n.id] = !!n.initOn;
  return { id: puzzle.id, on, activatedOrder: [], timeLeft: puzzle.timeLimit, solved: false };
}

export function powerUsed(puzzle: PowerPuzzle, on: Record<string, boolean>): number {
  let sum = 0;
  for (const n of puzzle.nodes) if (on[n.id]) sum += n.draw;
  return sum;
}

/** Переключить рубильник; проверяет бюджет мощности и порядок включения */
export function togglePowerNode(puzzle: PowerPuzzle, st: PowerState, nodeId: string): { ok: boolean; error?: string; solved: boolean } {
  const node = puzzle.nodes.find(n => n.id === nodeId);
  if (!node) return { ok: false, error: 'Неизвестный рубильник', solved: st.solved };

  if (st.on[nodeId]) {
    // Выключение всегда разрешено; если это был упорядоченный узел — сбрасываем хвост порядка
    st.on[nodeId] = false;
    if (node.order !== undefined) {
      for (const n of puzzle.nodes) if (n.order !== undefined && n.order >= node.order) st.on[n.id] = false;
      st.activatedOrder = st.activatedOrder.filter(id => {
        const x = puzzle.nodes.find(n => n.id === id);
        return x && x.order !== undefined && x.order < node.order!;
      });
    }
    st.error = undefined;
    return { ok: true, solved: false };
  }

  // Проверка порядка включения
  if (node.order !== undefined && node.order > 1) {
    const prev = puzzle.nodes.find(n => n.order === node.order! - 1);
    if (prev && !st.on[prev.id]) {
      st.error = `Сначала включите «${prev.name}»!`;
      return { ok: false, error: st.error, solved: false };
    }
  }

  // Проверка бюджета мощности
  const nextUsed = powerUsed(puzzle, st.on) + node.draw;
  if (nextUsed > puzzle.budget) {
    st.error = `Перегрузка шины (${nextUsed} / ${puzzle.budget} ${puzzle.unit})! Отключите лишние потребители.`;
    return { ok: false, error: st.error, solved: false };
  }

  st.on[nodeId] = true;
  if (node.order !== undefined && !st.activatedOrder.includes(nodeId)) st.activatedOrder.push(nodeId);
  st.error = undefined;

  const solved = puzzle.nodes.filter(n => n.required).every(n => st.on[n.id]);
  st.solved = solved;
  return { ok: true, solved };
}
