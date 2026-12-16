// Стол рулетки: сукно с клетками и фишками, колесо с бегущим шариком. Число выбирает сервер (legends/Zavtra.ts) и платит, когда шарик ляжет;
// здесь только показ: шарик приходит ровно в тот карман, который прислали.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CASINOS, ROULETTE_SPIN_SEC, ROULETTE_WHEEL_ORDER, rouletteBetMatches, rouletteColor, type CasinoId, type RouletteBet } from '../../../packages/shared/src/legends/casino.ts';
import type { MsgZavtraView } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { sfx } from './sfx';

const TAU = Math.PI * 2, STEP = TAU / 37, LAND = ROULETTE_SPIN_SEC - 0.7, FONT = 'Oswald, Bahnschrift, "Arial Narrow", sans-serif';
const COL = { green: '#0c7a43', red: '#b3161b', black: '#17161a' }, RU = { green: 'зеро', red: 'красное', black: 'чёрное' };
const CHIP: [number, string, string][] = [[500, '#c79a2b', '#2a1c02'], [250, '#6b2f8f', '#fff'], [100, '#1b1b20', '#fff'], [50, '#d2691e', '#fff'], [25, '#1f7d3d', '#fff'], [10, '#2456a8', '#fff'], [5, '#b3262a', '#fff'], [1, '#e9e2d0', '#222']];
const chipOf = (n: number) => CHIP.find(c => n >= c[0]) ?? CHIP[CHIP.length - 1];
const num = (n: number) => n.toLocaleString('ru-RU');
const keyOf = (b: RouletteBet) => `${b.kind}:${b.target ?? ''}:${b.target2 ?? ''}`;
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ——— колесо ———
/** Вращающаяся часть: карманы с числами, латунные перегородки, конус и крестовина */
function drawRotor(S: number) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, R = S / 2; g.translate(R, R);
  const ring = (r: number, w: number, s: string | CanvasGradient) => { g.beginPath(); g.arc(0, 0, r * R, 0, TAU); g.lineWidth = w * R; g.strokeStyle = s; g.stroke(); };
  ROULETTE_WHEEL_ORDER.forEach((n, i) => {
    const a = i * STEP - Math.PI / 2, col = COL[rouletteColor(n)], sector = (r0: number, r1: number) => { g.beginPath(); g.arc(0, 0, r1 * R, a - STEP / 2, a + STEP / 2); g.arc(0, 0, r0 * R, a + STEP / 2, a - STEP / 2, true); g.closePath(); g.fill(); };
    g.fillStyle = col; sector(0.57, 0.73); const well = g.createRadialGradient(0, 0, 0.4 * R, 0, 0, 0.57 * R); well.addColorStop(0, 'rgba(0,0,0,.75)'); well.addColorStop(0.5, 'rgba(0,0,0,.25)'); well.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = col; sector(0.41, 0.57); g.fillStyle = well; sector(0.41, 0.57);
    g.save(); g.rotate(a + Math.PI / 2); g.fillStyle = '#fff'; g.font = `600 ${0.085 * R}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 0, -0.652 * R); g.restore();
    g.save(); g.rotate(a + STEP / 2); g.strokeStyle = '#e2bf6a'; g.lineWidth = 0.009 * R; g.beginPath(); g.moveTo(0.41 * R, 0); g.lineTo(0.73 * R, 0); g.stroke(); g.restore();
  });
  ring(0.735, 0.016, '#e8c877'); ring(0.57, 0.01, '#d7b25a'); ring(0.41, 0.02, '#e8c877');
  const cone = g.createRadialGradient(-0.1 * R, -0.12 * R, 0, 0, 0, 0.4 * R); cone.addColorStop(0, '#9b5a2c'); cone.addColorStop(0.6, '#5d2f14'); cone.addColorStop(1, '#2d1508'); g.fillStyle = cone; g.beginPath(); g.arc(0, 0, 0.4 * R, 0, TAU); g.fill();
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.006 * R; g.beginPath(); g.moveTo(0.12 * R, 0); g.lineTo(0.39 * R, 0); g.stroke(); g.restore(); }
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * TAU / 4 + 0.4); const arm = g.createLinearGradient(0, -0.02 * R, 0, 0.02 * R); arm.addColorStop(0, '#fff0bf'); arm.addColorStop(1, '#8d6420'); g.fillStyle = arm; g.fillRect(0, -0.018 * R, 0.25 * R, 0.036 * R); g.beginPath(); g.arc(0.26 * R, 0, 0.036 * R, 0, TAU); g.fill(); g.restore(); }
  const hub = g.createRadialGradient(-0.03 * R, -0.04 * R, 0, 0, 0, 0.11 * R); hub.addColorStop(0, '#fff6d4'); hub.addColorStop(0.5, '#d9ab45'); hub.addColorStop(1, '#6d4a12'); g.fillStyle = hub; g.beginPath(); g.arc(0, 0, 0.1 * R, 0, TAU); g.fill();
  return c;
}
/** Неподвижная чаша: дерево, дорожка шарика и ромбы-отбойники */
function drawBowl(S: number) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, R = S / 2; g.translate(R, R);
  const disc = (r: number, stops: [number, string][]) => { const k = g.createRadialGradient(0, 0, 0.7 * R, 0, 0, r * R); for (const [o, s] of stops) k.addColorStop(o, s); g.fillStyle = k; g.beginPath(); g.arc(0, 0, r * R, 0, TAU); g.fill(); };
  disc(0.995, [[0, '#4a2410'], [0.5, '#8a4b22'], [0.8, '#5f3014'], [1, '#2a1207']]);
  for (let i = 0; i < 70; i++) { const a = i * 2.39996, r = (0.88 + (i * 0.618 % 1) * 0.1) * R; g.strokeStyle = `rgba(${i % 2 ? '20,8,2' : '214,150,90'},.13)`; g.lineWidth = 1 + (i % 3); g.beginPath(); g.arc(0, 0, r, a, a + 0.9); g.stroke(); }
  g.strokeStyle = '#e8c877'; g.lineWidth = 0.014 * R; g.beginPath(); g.arc(0, 0, 0.875 * R, 0, TAU); g.stroke(); disc(0.868, [[0, '#2c1509'], [0.45, '#6b3818'], [1, '#1f0d05']]);
  for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8 + 0.2); g.translate(0.775 * R, 0); g.rotate(i % 2 ? 0 : Math.PI / 2); g.fillStyle = '#f0d48c'; g.strokeStyle = '#6d4a12'; g.lineWidth = 0.005 * R; g.beginPath(); g.moveTo(-0.045 * R, 0); g.lineTo(0, -0.018 * R); g.lineTo(0.045 * R, 0); g.lineTo(0, 0.018 * R); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  return c;
}
/** Где шарик: u — доля пути до кармана. φ — угол от кармана (ноль — он в нём), r — радиус, up — подскок */
function ballAt(u: number) {
  if (u >= 1) return { phi: 0, r: 0.5, up: 0 };
  const q = Math.max(0, (u - 0.6) / 0.4), hop = (a: number, b: number, h: number) => q > a && q < b ? h * Math.sin(Math.PI * (q - a) / (b - a)) : 0;
  const up = hop(0.42, 0.66, 1) + hop(0.66, 0.84, 0.5) + hop(0.84, 0.95, 0.2);
  return { phi: TAU * 9 * (1 - u) ** 2.3, r: q < 0.42 ? 0.825 - 0.325 * (q / 0.42) ** 2 : 0.5 + up * 0.13, up };
}
function Wheel({ start, pocket }: { start: number; pocket: number }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef({ start, pocket }); now.current = { start, pocket };
  useEffect(() => {
    const c = ref.current!, S = c.width, R = S / 2, g = c.getContext('2d')!, rotor = drawRotor(S), bowl = drawBowl(S); let id = 0, deflect = 0, hops = 0;
    const gloss = g.createLinearGradient(-R, -R, R, R); gloss.addColorStop(0, 'rgba(255,255,255,.2)'); gloss.addColorStop(0.35, 'rgba(255,255,255,0)'); gloss.addColorStop(0.75, 'rgba(0,0,0,0)'); gloss.addColorStop(1, 'rgba(0,0,0,.35)');
    const frame = () => {
      id = requestAnimationFrame(frame); const { start, pocket } = now.current, T = performance.now() / 1000, t = T - start, spinning = start > 0 && t < LAND, u = start > 0 ? Math.min(1, t / LAND) : 1;
      const turn = (T * 0.55) % TAU, b = ballAt(u), has = pocket >= 0, ang = turn + Math.max(0, pocket) * STEP - Math.PI / 2 + b.phi, bx = Math.cos(ang) * b.r * R, by = Math.sin(ang) * b.r * R;
      // ближе к концу смотрим на шарик крупно, потом отходим
      const near = start > 0 ? smooth(LAND * 0.74, LAND * 0.95, t) * (1 - smooth(LAND + 3, LAND + 4.5, t)) : 0, zoom = 1 + near * 0.95;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, TAU); g.clip(); g.translate(R, R); g.scale(zoom, zoom); g.translate(-bx * near * 0.75, -by * near * 0.75);
      g.drawImage(bowl, -R, -R); g.save(); g.rotate(turn); g.drawImage(rotor, -R, -R); g.restore(); g.fillStyle = gloss; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      if (has) {
        const br = 0.033 * R * (1 + b.up * 0.28), lift = 0.012 * R + b.up * 0.04 * R;
        g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(bx + lift, by + lift, br, br * 0.9, 0, 0, TAU); g.fill();
        if (spinning && u < 0.55) { g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = br * 1.5; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, b.r * R, ang, ang + 0.5 * (1 - u)); g.stroke(); }
        const k = g.createRadialGradient(bx - br * 0.35, by - br * 0.4, 0, bx, by, br); k.addColorStop(0, '#ffffff'); k.addColorStop(0.6, '#e9e6dc'); k.addColorStop(1, '#8f8a7c'); g.fillStyle = k; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill();
      }
      g.restore();
      if (spinning) { // щелчки: отбойники на дорожке, потом прыжки по карманам
        const d = Math.floor((ang - 0.2) / (TAU / 8)), h = b.r < 0.52 && u > 0.7 ? 1 : 0;
        if (d !== deflect && u < 0.72) sfx('tick', 0, Math.cos(ang) * 0.6, 0.16 + u * 0.3, 1.5 - u * 0.5); deflect = d; if (h && !hops) sfx('tick', 0, 0, 1, 0.8); hops = h;
      }
    };
    frame(); return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} width={720} height={720} />;
}

// ——— сукно: клетки в единицах рисунка 1400 × 590 ———
const W = 100, H = 130, rowOf = (n: number) => 2 - (n - 1) % 3, colOf = (n: number) => Math.ceil(n / 3) - 1;
interface Cell { bet: Omit<RouletteBet, 'amount'>; x: number; y: number; w: number; h: number; label: string; fill?: string; name: string }
const NUMBERS = Array.from({ length: 36 }, (_, i) => i + 1);
const CELLS: Cell[] = [
  { bet: { kind: 'zero' }, x: 0, y: 0, w: W, h: H * 3, label: '0', fill: COL.green, name: 'Зеро · 35 к 1' },
  ...NUMBERS.map((n): Cell => ({ bet: { kind: 'straight', target: n }, x: W + colOf(n) * W, y: rowOf(n) * H, w: W, h: H, label: String(n), fill: COL[rouletteColor(n)], name: `Число ${n} · 35 к 1` })),
  ...[3, 2, 1].map((c, r): Cell => ({ bet: { kind: 'column', target: c }, x: W * 13, y: r * H, w: W, h: H, label: '2 к 1', name: `Весь ряд · 2 к 1` })),
  ...[1, 2, 3].map((d): Cell => ({ bet: { kind: 'dozen', target: d }, x: W + (d - 1) * W * 4, y: H * 3, w: W * 4, h: W, label: ['1-я дюжина', '2-я дюжина', '3-я дюжина'][d - 1], name: `Числа ${d * 12 - 11}–${d * 12} · 2 к 1` })),
  ...([['low', '1–18'], ['even', 'ЧЁТ'], ['red', ''], ['black', ''], ['odd', 'НЕЧЕТ'], ['high', '19–36']] as const).map(([kind, label], i): Cell => ({ bet: { kind }, x: W + i * W * 2, y: H * 3 + W, w: W * 2, h: W, label, name: `${{ low: 'Числа 1–18', even: 'Чётное', red: 'Красное', black: 'Чёрное', odd: 'Нечётное', high: 'Числа 19–36' }[kind]} · 1 к 1` })),
];
/** Узкие места на линиях между клетками: ставка на два числа */
const SPLITS: Cell[] = [...[1, 2, 3].map(n => [0, n]), ...NUMBERS.flatMap(n => [...(n <= 33 ? [[n, n + 3]] : []), ...(n % 3 ? [[n, n + 1]] : [])])].map(([a, b]): Cell => {
  const x = W + colOf(b) * W, y = rowOf(b) * H, side = a === 0 || b === a + 3;
  return { bet: { kind: 'split', target: a, target2: b }, x: side ? x - 13 : x + 16, y: side ? y + 20 : y + H - 13, w: side ? 26 : W - 32, h: side ? H - 40 : 26, label: '', name: `Числа ${a} и ${b} · 17 к 1` };
});
const SPOT = new Map([...CELLS, ...SPLITS].map(c => [keyOf(c.bet as RouletteBet), [c.x + c.w / 2, c.y + c.h / 2] as const]));
const spotOf = (b: RouletteBet) => SPOT.get(b.kind === 'straight' && !b.target ? 'zero::' : keyOf(b)) ?? [50, 195] as const;

function Chip({ x, y, amount, cls = '', one }: { x: number; y: number; amount: number; cls?: string; one?: boolean }) {
  const [, c, ink] = chipOf(amount), n = one ? 1 : Math.min(5, 1 + Math.floor(Math.log2(Math.max(1, amount / 10)) / 1.2));
  return <g className={`rlchip ${cls}`} style={{ transformOrigin: `${x}px ${y}px` }}><ellipse cx={x + 4} cy={y + 8} rx={31} ry={29} fill="rgba(0,0,0,.4)" />
    {Array.from({ length: n }, (_, i) => { const Y = y - i * 5; return <g key={i}><circle cx={x} cy={Y} r={30} fill={c} stroke="rgba(0,0,0,.55)" strokeWidth={1.5} /><circle cx={x} cy={Y} r={26} fill="none" stroke={c === '#e9e2d0' ? '#2456a8' : '#f4efe2'} strokeWidth={7} strokeDasharray="13.6 13.6" /></g>; })}
    <circle cx={x} cy={y - (n - 1) * 5} r={19} fill={c} stroke="rgba(255,255,255,.55)" strokeWidth={1.5} /><text x={x} y={y - (n - 1) * 5 + 1} fill={ink} fontSize={amount > 999 ? 15 : amount > 99 ? 18 : 21} fontWeight={700} textAnchor="middle" dominantBaseline="middle">{amount}</text></g>;
}

/** Окно стола */
export function RouletteTable({ v, cid, closed, send, back }: { v: MsgZavtraView; cid: CasinoId; closed: string; send: (m: Record<string, unknown>) => void; back?: () => void }) {
  const def = CASINOS[cid], r = v.lastRoulette, chips = useMemo(() => [1, 5, 10, 25, 50, 100, 250, 500].filter(n => n >= Math.min(5, def.minBet) && n <= def.maxBet).slice(-7), [def]);
  const [bets, setBets] = useState<RouletteBet[]>([]), [last, setLast] = useState<RouletteBet[]>([]), [chip, setChip] = useState(chips.find(c => c >= def.minBet) ?? chips[0]), [cheat, setCheat] = useState(''), [hover, setHover] = useState<Cell | null>(null), [hint, setHint] = useState(''), [wait, setWait] = useState(false);
  // вращение: старое (сели за стол позже) не показываем, только шарик в кармане
  const seen = useRef(r && r.left <= 0 ? r.spin : 0), [play, setPlay] = useState({ start: 0, number: r ? r.number : -1 }), [phase, setPhase] = useState<'bet' | 'spin' | 'done'>('bet');
  useEffect(() => {
    if (!r || r.spin === seen.current) return; seen.current = r.spin; setWait(false);
    setPlay({ start: performance.now() / 1000 - (ROULETTE_SPIN_SEC - r.left), number: r.number }); setPhase('spin'); setHint('Ставки сделаны. Ставок больше нет!');
  }, [r?.spin]);
  useEffect(() => {
    if (phase !== 'spin') return; const t = setTimeout(() => { setPhase('done'); setHint(''); setBets([]); sfx(r && r.net > 0 ? 'granted' : 'ui'); }, Math.max(0, (play.start + LAND + 0.25) * 1000 - performance.now())); return () => clearTimeout(t);
  }, [phase, play.start]);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(false), 1500); return () => clearTimeout(t); }, [wait]);   // сервер отказал — снова можно ставить
  const busy = phase === 'spin' || wait, total = bets.reduce((a, b) => a + b.amount, 0), shown = phase === 'bet' ? bets : r?.bets ?? [], done = phase === 'done' ? r : null, credit = def.creditAllowed && total > v.chips;
  const place = (c: Cell) => {
    if (busy || closed) return; const base = phase === 'done' ? [] : bets, sum = base.reduce((a, b) => a + b.amount, 0), k = keyOf(c.bet as RouletteBet);
    if (sum + chip > def.maxBet) { setHint(`Больше ${def.maxBet} жетонов за этим столом не ставят.`); sfx('deny'); return; }
    if (sum + chip > v.chips && !def.creditAllowed) { setHint(v.chips < def.minBet ? 'Жетоны кончились. Купите их в кассе.' : 'Столько жетонов у вас нет.'); sfx('deny'); return; }
    setPhase('bet'); setHint(''); sfx('key', 0, 0, 0.8); setBets(base.some(b => keyOf(b) === k) ? base.map(b => keyOf(b) === k ? { ...b, amount: b.amount + chip } : b) : [...base, { ...c.bet, amount: chip }]);
  };
  const remove = (c: Cell) => { if (busy || phase === 'done') return; const k = keyOf(c.bet as RouletteBet); sfx('ui'); setBets(bets.flatMap(b => keyOf(b) !== k ? [b] : b.amount > chip ? [{ ...b, amount: b.amount - chip }] : [])); };
  const spin = (list: RouletteBet[]) => { if (busy || !list.length) return; setLast(list); setBets(list); setPhase('bet'); setWait(true); const sum = list.reduce((a, b) => a + b.amount, 0); send({ act: 'roulette_play', casino: cid, bets: list, cheat, credit: def.creditAllowed && sum > v.chips }); };
  const again = last.length ? last : r?.bets ?? [], againSum = again.reduce((a, b) => a + b.amount, 0), lit = (n: number) => !!hover && rouletteBetMatches({ ...hover.bet, amount: 1 }, n).win;
  const history = r ? phase === 'spin' ? r.history.slice(0, -1) : r.history : [], sus = v.casinoRecords[cid]?.suspicion ?? 0;
  const ev = (c: Cell) => ({ onClick: () => place(c), onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); remove(c); }, onMouseEnter: () => setHover(c), onMouseLeave: () => setHover(null) });
  const cheats: [string, string][] = [['', 'Играть честно'], ...(def.hasMagnet ? [['magnet', 'Перехватить магнит · Наука 50'] as [string, string]] : []), ['postbet', 'Поздняя ставка · Проворство 40'], ['orbita', 'Подменить шар · нужен шар «Орбита»']];
  return <div className="hubwrap"><div className="rl">
    <div className="rlhead"><b>{def.name}</b><span>Рулетка · от {def.minBet} до {def.maxBet}</span><i /><span>Жетоны <b>{num(Math.max(0, v.chips - (phase === 'bet' && !wait ? total : 0)))}</b></span>{v.debtBargu > 0 && <span className="rlbad">Долг <b>{num(v.debtBargu)}</b></span>}{back && <button onClick={back}>К другим играм</button>}<button onClick={() => net.closePanel()}>Закрыть · Esc</button></div>
    <div className="rlmain"><div className="rlleft">
      <div className="rlwheel"><Wheel start={play.start} pocket={play.number < 0 ? -1 : (ROULETTE_WHEEL_ORDER as readonly number[]).indexOf(play.number)} /></div>
        <div className="rlcall">{closed ? <p className="rlbad">{closed}</p> : done && r ? <><strong style={{ background: COL[rouletteColor(r.number)] }}>{r.number}</strong><div><p>{RU[rouletteColor(r.number)]}{r.number ? `, ${r.number % 2 ? 'нечет' : 'чёт'}` : ''}</p><p className={r.net > 0 ? 'rlwin' : ''}>{r.net > 0 ? `Выигрыш ${num(r.net)}` : r.net < 0 ? `Проигрыш ${num(-r.net)}` : 'При своих'}</p>{!/^Выпало/.test(r.note) && <small>{r.note}</small>}</div></>
          : <p>{hint || (hover ? hover.name : phase === 'spin' ? 'Шарик бежит…' : total ? `На столе ${num(total)}. Можно добавить фишек или крутить.` : 'Делайте ваши ставки! Выберите фишку и щёлкните по клетке.')}</p>}</div>
    </div><div className="rlright">
        <div className="rlhist"><span>Прошлые числа</span><div>{history.length ? [...history].reverse().map((n, i) => <em key={`${r!.spin}-${i}`} className={i || phase !== 'done' ? '' : 'new'} style={{ background: COL[rouletteColor(n)] }}>{n}</em>) : <small>пока пусто</small>}</div></div>
        <small className="rltip">Правая кнопка мыши снимает фишку. Щёлкните на линию между числами, чтобы поставить сразу на два.</small>
    <svg className={`rlfelt${busy ? ' busy' : ''}`} viewBox="-14 -14 1428 618" onContextMenu={e => e.preventDefault()}>
      {CELLS.map(c => { const k = keyOf(c.bet as RouletteBet), n = c.bet.kind === 'zero' ? 0 : c.bet.kind === 'straight' ? c.bet.target! : -1, win = done?.number === n, cx = c.x + c.w / 2, cy = c.y + c.h / 2;
        return <g key={k} {...ev(c)} className={`rlcell${n >= 0 && lit(n) || hover === c ? ' lit' : ''}${win ? ' win' : ''}`}><rect className="bg" x={c.x} y={c.y} width={c.w} height={c.h} fill="transparent" />{n >= 0 && <ellipse cx={cx} cy={cy} rx={c.w / 2 - 9} ry={Math.min(c.h / 2 - 10, 56)} fill={c.fill} />}<rect className="glow" x={c.x} y={c.y} width={c.w} height={c.h} /><rect x={c.x} y={c.y} width={c.w} height={c.h} fill="none" stroke="#efe6c8" strokeWidth={3} />
          {c.bet.kind === 'red' || c.bet.kind === 'black' ? <path d={`M${cx - 62} ${cy}L${cx} ${cy - 34}L${cx + 62} ${cy}L${cx} ${cy + 34}Z`} fill={COL[c.bet.kind]} stroke="#efe6c8" strokeWidth={2} /> : <text x={cx} y={cy + 3} fontSize={n >= 0 ? 52 : c.bet.kind === 'column' ? 32 : 38} textAnchor="middle" dominantBaseline="middle">{c.label}</text>}</g>; })}
      {SPLITS.map(c => <rect key={keyOf(c.bet as RouletteBet)} {...ev(c)} className={`rlsplit${hover === c ? ' on' : ''}`} x={c.x} y={c.y} width={c.w} height={c.h} rx={8} />)}
      <g pointerEvents="none">{shown.map(b => { const [x, y] = spotOf(b), m = done ? rouletteBetMatches(b, done.number) : null; return <g key={keyOf(b)}><Chip x={x} y={y} amount={b.amount} cls={m ? m.win ? 'rlwon' : 'rllost' : 'rlput'} />{m?.win && done!.payout > 0 && <Chip x={x + 34} y={y - 12} amount={b.amount * m.multiplier} cls="rlpay" />}</g>; })}
        {done && (() => { const [x, y] = spotOf({ kind: 'straight', target: done.number, amount: 0 }).map((q, i) => q + (i ? 22 : 30)); return <g className="rlmark"><ellipse cx={x} cy={y + 30} rx={17} ry={7} fill="rgba(0,0,0,.45)" /><path d={`M${x - 15} ${y + 28}Q${x - 5} ${y + 10} ${x - 5} ${y - 14}A12 12 0 1 1 ${x + 5} ${y - 14}Q${x + 5} ${y + 10} ${x + 15} ${y + 28}Z`} fill="#f3d588" stroke="#7a5518" strokeWidth={2} /></g>; })()}</g>
    </svg>
    <div className="rlrack"><div className="rlchips">{chips.map(c => <button key={c} className={c === chip ? 'on' : ''} onClick={() => { setChip(c); sfx('ui'); }} aria-label={`Фишка ${c}`}><svg viewBox="0 0 70 72"><Chip x={35} y={33} amount={c} one /></svg></button>)}</div>
      <div className="rlacts">{phase === 'bet' && <button disabled={busy || !total} onClick={() => { setBets([]); sfx('ui'); }}>Убрать всё</button>}{phase === 'bet' && !total && again.length > 0 && <button disabled={busy || againSum > v.chips && !def.creditAllowed} onClick={() => { setBets(again); sfx('key'); }}>Как в прошлый раз</button>}
        {phase === 'done' && again.length > 0 ? <button className="go" disabled={!!closed || againSum > v.chips && !def.creditAllowed} onClick={() => spin(again)}>Ещё раз · {num(againSum)}</button> : <button className="go" disabled={busy || !!closed || total < def.minBet} onClick={() => spin(bets)}>{phase === 'spin' ? 'Колесо крутится' : credit ? `Крутить в долг · ${num(total)}` : total && total < def.minBet ? `Нужно не меньше ${def.minBet}` : total ? `Крутить · ${num(total)}` : 'Крутить'}</button>}</div></div>
        <div className="rlsus"><label>Как играть<select value={cheat} disabled={busy} onChange={e => setCheat(e.target.value)}>{cheats.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><button onClick={() => send({ act: 'distract', casino: cid })} title="Пока крупье смотрит на вас, напарнику проще жульничать">Отвлечь крупье</button><span>Подозрение {Math.round(sus)}%<i><b style={{ width: `${Math.min(100, sus)}%` }} /></i></span></div>
    </div></div>
  </div></div>;
}
