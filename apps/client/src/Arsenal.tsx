// Силовая броня в мире: пустые костюмы, подсказка «надеть», приборы внутри шлема, место гибели дозора. Сам форт рисует Fort.tsx,
// правила брони — Power.ts, люди и столкновения форта — packages/shared/src/legends/arsenal.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PATROL, POWER, SUIT_REACH, PS, levelAt, terrainAt, type Look, type PowerSuit } from '@db/shared';
import { net } from './net';
import { Build, Static } from './Vault';
import { Fort } from './Fort';
import { createCharacter } from './char/character';
import { sfx } from './sfx';
import { kb } from './input';
import { chosen, source } from './target';

const H = Math.PI / 2;
const UNDER: Look = { sex: 'm', skin: '#3a3a38', hair: '', hairColor: '#111', beard: false, suit: '#22252a', trim: '#22252a', num: '', height: 1, build: 0.6, dirt: 0.6 };

/** Пустой костюм: стоит, визор погашен; сошёл со стенда — стоит там, где бросили */
function EmptySuit({ s }: { s: PowerSuit }) {
  const g = useRef<THREE.Group>(null!);
  useEffect(() => {
    let dead = false, ch: Awaited<ReturnType<typeof createCharacter>> | null = null;
    void createCharacter({ ...UNDER, power: s.kind, bracelet: false, weapon: false }).then(c => { if (dead) return c.dispose(); ch = c; c.update(0.4); c.powerLight(false); g.current.add(c.root); });
    return () => { dead = true; ch?.dispose(); };
  }, [s.kind]);
  return <group ref={g} position={[s.x, (levelAt(s.x) === 4 ? terrainAt(s.x, s.z) : 0) + (s.fort ? 0.12 : 0), s.z]} rotation-y={s.fort ? Math.PI : s.yaw} />;
}
export function PowerSuits() {
  const [list, set] = useState<PowerSuit[]>([]), key = useRef(''), t = useRef(0);
  useFrame((_, dt) => {
    if ((t.current += dt) < 0.25) return; t.current = 0;
    const l = net.suits.filter(s => !s.by && Math.hypot(s.x - net.me.x, s.z - net.me.z) < 90), k = l.map(s => `${s.id}${s.x.toFixed(1)}${s.z.toFixed(1)}`).join(); if (k !== key.current) { key.current = k; set(l); }
  });
  return <>{list.map(s => <EmptySuit key={s.id} s={s} />)}</>;
}
/** Место гибели дозора: разбитый «Молот» на боку, воронка, след гусениц */
function makeWreck(b: Build) {
  b.box('rust', 0.5, 0.28, 0.5, 0.9, 0.5, 0.7, [0.3, 0.6, 0.2]).box('dark', -0.4, 0.2, -0.5, 0.3, 0.3, 0.9, [0, 0.7, 0.3]).box('rust', 1.4, 0.12, -0.5, 0.5, 0.2, 0.3, [0.2, 0.3, 0]).cyl('steel', -1.2, 0.1, 0.6, 0.12, 0.7, [H, 0.5, 0]);
  b.cyl('dark', 0, 0.02, 0, 1.9, 0.04, undefined, 1.7, 20).cyl('cold', 0.5, 0.62, 0.62, 0.06, 0.24, [0.4, 0, 0.4]).box('crateBox', 3.4, 0.2, -2, 0.7, 0.4, 0.45).box('green', 3.4, 0.44, -2, 0.5, 0.16, 0.36);
}
export function Arsenal() {
  const y = useMemo(() => terrainAt(PATROL.x, PATROL.z), []);
  return <>
    <Fort />
    <group position={[PATROL.x, y, PATROL.z]}><Static make={makeWreck} /></group>
    <PowerSuits />
  </>;
}

// ——— управление и приборы ———
export const nearSuit = () => chosen<PowerSuit>('suit');
source('suit', () => { const s = closestSuit(); return s ? [{ x: s.x, z: s.z, d: Math.hypot(s.x - net.me.x, s.z - net.me.z), v: s }] : []; });
function closestSuit(): PowerSuit | null {
  if (net.vitals.state !== PS.Ok || net.suitOf(net.id!) || net.seatOf(net.id!)) return null;
  return net.suits.filter(s => !s.by && Math.hypot(s.x - net.me.x, s.z - net.me.z) < SUIT_REACH).sort((a, b) => Math.hypot(a.x - net.me.x, a.z - net.me.z) - Math.hypot(b.x - net.me.x, b.z - net.me.z))[0] ?? null;
}
export function SuitPrompt() {
  const s = nearSuit(); if (!s) return null; const d = POWER[s.kind], locked = s.fort && !net.quest.flags.order_in;
  return <div className="prompt loot"><div className="lootwhat">{d.name}</div><span>{locked ? 'Заперта: броню выдаёт Командор Ворон' : <><kbd>{kb('KeyE')}</kbd> надеть</>}</span><span className="muted">заряд {Math.round(s.cell)}% · целость {Math.round(s.hp)}%</span></div>;
}
export function SuitHud() {
  const s = net.suitOf(net.id!), was = useRef(''), on = s?.id ?? '';
  useEffect(() => { if (was.current !== on) { sfx(on ? 'open' : 'close', 0, 0, 1, 0.7); was.current = on; } }, [on]);
  if (!s) return null; const d = POWER[s.kind], cells = net.inv.items.power_cell ?? 0;
  const Bar = ({ n, v }: { n: string; v: number }) => <div className="gline"><span>{n}</span><div className={`gauge${v < 20 ? ' low' : ''}`}><b style={{ width: `${v}%` }} /></div><em>{Math.round(v)}%</em></div>;
  return <><div className="suitvisor" /><div className="suithud"><div className="suitname">{d.short}<span><kbd>{kb('KeyJ')}</kbd> выйти</span></div><Bar n="ЗАРЯД" v={s.cell} /><Bar n="ПЛАСТИНЫ" v={s.hp} />
    <div className="sub">{s.cell <= 0 ? <b className="bad">ЯЧЕЙКА СЕЛА — нужна новая</b> : `запасных ячеек: ${cells}`}</div></div></>;
}
