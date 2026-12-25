// Машины Купола: турель у гермодвери и робот-уборщик РУ-3 «Пылесос». Свои процедурные модели в стиле уровня
// (готовых CC0-моделей турели и робота в проекте пока нет — см. вопросы в STATUS.md). Позиции — из снимков сервера, как у врагов.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import { SHEET, sheetScore } from '@db/shared';
import * as THREE from 'three';
import { ES, ENEMIES, floorAt } from '@db/shared';
import { net, lerpAngle } from './net';
import { SyndBuggy, SyndTruck } from './Heists';
import { DerbyBuggy } from './DerbyPit';
import { OrderApc } from './Silo';
import { JamVan } from './Efir';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { wear } from './style/wear';

const M = {
  body: new THREE.MeshStandardMaterial({ color: '#59636b', metalness: 0.7, roughness: 0.4 }),
  dark: new THREE.MeshStandardMaterial({ color: '#23292e', metalness: 0.8, roughness: 0.4 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 0.2, roughness: 0.6 }),
  shell: new THREE.MeshStandardMaterial({ color: '#d9d2bd', metalness: 0.2, roughness: 0.45 }),
  brush: new THREE.MeshStandardMaterial({ color: '#3d3226', roughness: 1 }),
  postBlue: new THREE.MeshStandardMaterial({ color: '#2e5c8a', metalness: 0.45, roughness: 0.5 }),
  mowerGreen: new THREE.MeshStandardMaterial({ color: '#3d6e3a', metalness: 0.35, roughness: 0.55 }),
  mowerOrange: new THREE.MeshStandardMaterial({ color: '#d66824', metalness: 0.35, roughness: 0.5 }),
  white: new THREE.MeshStandardMaterial({ color: '#e6e2d5', metalness: 0.2, roughness: 0.5 }),
};
// машинам по двадцать лет: крашеный корпус в сколах и потёках, тёмное железо — в ржавчине (узор привязан к корпусу, не к миру)
for (const k of ['body', 'stripe', 'shell', 'postBlue', 'mowerGreen', 'mowerOrange', 'white'] as const) { wear(M[k], 'paint', { local: true }); M[k].roughness = Math.max(M[k].roughness, 0.6); }
wear(M.dark, 'rust', { local: true });
const lampMat = () => new THREE.MeshStandardMaterial({ color: '#200', emissive: '#ff3020', emissiveIntensity: 2 });
/** Цвет лампы: свой (взломан) — зелёный, чужой — красный, спит/выключен — тусклый жёлтый */
function lampColor(ally: boolean, active: boolean) { return ally ? '#45ff7a' : active ? '#ff3020' : '#a08a40'; }

export function Robot({ id }: { id: number }) {
  const type = net.enemies.get(id)?.type ?? 'turret';
  if (type === 'turret') return <Turret id={id} />;
  if (type === 'target' || type === 'dummy') return <RangeTarget id={id} bag={type === 'dummy'} />;
  if (type === 'postman') return <Postman id={id} />;
  if (type === 'mower') return <Mower id={id} />;
  if (type === 'jamvan') return <JamVan id={id} />;
  if (type === 'synd_truck') return <SyndTruck id={id} />;
  if (type === 'order_apc') return <OrderApc id={id} />;
  if (type === 'derby_buggy') return <DerbyBuggy id={id} />;
  if (type === 'synd_buggy') return <SyndBuggy id={id} />;
  if (type === 'traffic_bot') return <TrafficBot id={id} />;
  if (type === 'drone') return <Drone id={id} />;
  return <Vacuum id={id} />;
}

function useHp(id: number) {
  const [hp, setHp] = useState(1), [dead, setDead] = useState(false), [ally, setAlly] = useState(false);
  const sync = (v: { hp: number; state: number; aim: boolean }) => {
    if (Math.abs(v.hp - hp) > 0.001) setHp(v.hp);
    if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    if (v.aim !== ally) setAlly(v.aim);
  };
  return { hp, dead, ally, sync };
}
function HpBar({ id, hp, dead, ally, y }: { id: number; hp: number; dead: boolean; ally: boolean; y: number }) {
  const def = ENEMIES[net.enemies.get(id)?.type ?? 'turret'];
  if (dead || hp >= 0.999) return null;
  return <Html position={[0, y, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className={`ehp${ally ? ' ally' : ''}`}>{ally && <b>{def?.name} · свой</b>}<i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>;
}

const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const rr = Math.random;
let tgt: Record<'paper' | 'wood' | 'frame' | 'sack' | 'rope' | 'hole', THREE.Material> | null = null;
/** Мишень: плотная бумага с номерованными кольцами; зачёт — только внутри красной черты (радиус SHEET.r) */
function targetMats() {
  if (tgt) return tgt; const K = 1000, W = Math.round(SHEET.hw * 2 * K), H = Math.round(SHEET.hh * 2 * K);
  const paper = canvasTex(W, H, g => {
    const cx = W / 2, cy = H / 2, R = SHEET.r * K; g.fillStyle = '#e9dfc4'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rr() < 0.5 ? '90,66,34' : '255,252,238'},${rr() * 0.12})`; g.fillRect(rr() * W, rr() * H, 1 + rr() * 5, 1 + rr() * 2); }
    g.strokeStyle = '#2a2520'; g.lineWidth = 4; g.strokeRect(14, 14, W - 28, H - 28);
    for (let i = 0; i < 5; i++) { const r = R * (5 - i) / 5; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fillStyle = i < 2 ? '#efe6cd' : i < 4 ? '#1d1c1b' : '#c22a18'; g.fill(); g.strokeStyle = i === 0 ? '#c22a18' : i < 3 ? '#1d1c1b' : '#e9dfc4'; g.lineWidth = i === 0 ? 9 : 4; g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) { const r = R * (4.5 - i) / 5; g.fillStyle = i < 2 ? '#1d1c1b' : '#e9dfc4'; g.font = '700 34px Oswald, Bahnschrift, sans-serif'; for (const [x, y] of [[r, 0], [-r, 0], [0, r], [0, -r]]) g.fillText(String(6 + i), cx + x, cy + y + 2); }
    g.fillStyle = '#f5ead0'; g.font = '700 44px Oswald, Bahnschrift, sans-serif'; g.fillText('10', cx, cy + 3);
    g.fillStyle = '#2a2520'; g.font = '700 46px Oswald, Bahnschrift, sans-serif'; g.fillText('КУПОЛ-СТРОЙ', cx, 58); g.font = '600 30px Oswald, Bahnschrift, sans-serif'; g.fillText('мишень № 4 · зачёт — в круге', cx, H - 56);
    g.strokeStyle = 'rgba(70,50,28,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H / 2 + 2); g.lineTo(W, H / 2 - 3); g.moveTo(W / 2 - 2, 0); g.lineTo(W / 2 + 3, H); g.stroke();
  });
  const wood = canvasTex(256, 256, g => { g.fillStyle = '#8a6a42'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(${rr() < 0.6 ? '48,28,10' : '214,176,120'},${0.08 + rr() * 0.2})`; g.lineWidth = 0.6 + rr() * 2; const y = rr() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(90, y + rr() * 8 - 4, 170, y + rr() * 8 - 4, 256, y); g.stroke(); } });
  const sack = canvasTex(256, 256, g => { g.fillStyle = '#9a7d52'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 4) { g.fillStyle = `rgba(40,26,10,${0.12 + rr() * 0.14})`; g.fillRect(i, 0, 1.5, 256); g.fillStyle = `rgba(255,230,180,${0.06 + rr() * 0.1})`; g.fillRect(0, i, 256, 1.5); } for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(40,24,12,.16)'; g.beginPath(); g.arc(rr() * 256, rr() * 256, 10 + rr() * 30, 0, 7); g.fill(); } });
  const hole = canvasTex(64, 64, g => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 30); a.addColorStop(0, 'rgba(6,5,4,1)'); a.addColorStop(0.42, 'rgba(6,5,4,1)'); a.addColorStop(0.5, 'rgba(120,96,64,.9)'); a.addColorStop(0.75, 'rgba(60,44,26,.35)'); a.addColorStop(1, 'rgba(60,44,26,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); });
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return tgt = { paper: std({ map: paper, roughness: 0.92 }), wood: std({ map: wood, roughness: 0.85 }), frame: std({ color: '#4a5257', metalness: 0.6, roughness: 0.5 }), sack: std({ map: sack, roughness: 1 }), rope: std({ color: '#5b4526', roughness: 1 }), hole: new THREE.MeshBasicMaterial({ map: hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }) };
}
/** Тир охраны: бумажная мишень на деревянной стойке или мешок-чучело. Пробоины остаются там, куда попал; очки — только за круг */
function RangeTarget({ id, bag }: { id: number; bag: boolean }) {
  const T = targetMats(), g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), hitAt = useRef(0), st = useHp(id);
  const holes = useMemo(() => Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.035), T.hole); m.visible = false; m.raycast = () => {}; return m; }), [T]), next = useRef(0);
  const [score, setScore] = useState<{ t: string; ok: boolean } | null>(null), timer = useRef(0);
  useEffect(() => {
    const show = (t: string, ok: boolean) => { setScore({ t, ok }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setScore(null), 1400); };
    const off = net.onFx(f => {
      if (f.k === 'hit' && f.eid === id) { hitAt.current = performance.now(); if (!bag) show(`${f.part} очков`, true); }
      if (bag || f.k !== 'shot') return; const v = net.enemies.get(id)?.view; if (!v || v.state === ES.Dead) return;
      for (const e of [f.e, ...(f.es ?? [])]) {
        const x = e[0] - v.x, y = e[1] - floorAt(v.x, v.z); if (Math.abs(e[2] - v.z) > 0.12 || Math.abs(x) > SHEET.hw || Math.abs(y - SHEET.y) > SHEET.hh) continue;
        const h = holes[next.current++ % holes.length]; h.position.set(x, y, 0.034); h.visible = true; hitAt.current = performance.now(); if (!sheetScore(Math.hypot(x, y - SHEET.y))) show('мимо круга', false);
      }
    });
    return () => { off(); clearTimeout(timer.current); };
  }, [id, bag, holes]);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const t = (performance.now() - hitAt.current) / 1000, swing = t < 0.8 ? Math.sin(t * 22) * (bag ? 0.22 : 0.07) * (1 - t / 0.8) : 0;
    body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, v.state === ES.Dead ? -1.5 : swing, 1 - Math.exp(-dt * 10));
  });
  return (
    <group ref={g}>
      {!bag && <>{[-0.28, 0.28].map(x => <mesh key={x} position={[x, 0.03, 0]} material={T.frame} castShadow><boxGeometry args={[0.07, 0.06, 0.62]} /></mesh>)}<mesh position={[0, 0.05, 0]} material={T.frame}><boxGeometry args={[0.6, 0.05, 0.07]} /></mesh></>}
      <group ref={body} position-y={0.06}>
        {bag ? <>
          <mesh position-y={0.44} material={T.rope} castShadow><cylinderGeometry args={[0.035, 0.05, 1, 8]} /></mesh>
          <mesh position-y={1.02} material={T.sack} castShadow><capsuleGeometry args={[0.25, 0.42, 8, 20]} /></mesh><mesh position-y={1.54} material={T.sack} castShadow><sphereGeometry args={[0.16, 18, 14]} /></mesh>
          {[0.8, 1.02, 1.24].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={T.rope}><torusGeometry args={[0.255, 0.014, 6, 24]} /></mesh>)}<mesh position-y={1.41} rotation-x={Math.PI / 2} material={T.rope}><torusGeometry args={[0.1, 0.022, 6, 18]} /></mesh>
          <mesh position-y={1.22} rotation-z={Math.PI / 2} material={T.wood}><cylinderGeometry args={[0.03, 0.03, 0.9, 8]} /></mesh>
          {[-0.05, 0.05].map(x => <group key={x} position={[x, 1.56, 0.15]}>{[0.8, -0.8].map(r => <mesh key={r} rotation-z={r}><boxGeometry args={[0.05, 0.009, 0.01]} /><meshBasicMaterial color="#1c140c" /></mesh>)}</group>)}
        </> : <group position-y={-0.06}>
          {[-0.28, 0.28].map(x => <mesh key={x} position={[x, 0.94, -0.03]} material={T.wood} castShadow><boxGeometry args={[0.05, 1.8, 0.035]} /></mesh>)}
          {[SHEET.y - SHEET.hh + 0.05, SHEET.y + SHEET.hh - 0.05].map(y => <mesh key={y} position={[0, y, -0.02]} material={T.wood} castShadow><boxGeometry args={[0.78, 0.06, 0.03]} /></mesh>)}
          <mesh position={[0, SHEET.y, 0.01]} material={T.wood} castShadow receiveShadow><boxGeometry args={[SHEET.hw * 2 + 0.02, SHEET.hh * 2 + 0.02, 0.02]} /></mesh><mesh position={[0, SHEET.y, 0.03]} material={T.paper} receiveShadow><planeGeometry args={[SHEET.hw * 2, SHEET.hh * 2]} /></mesh>
          {[-1, 1].flatMap(a => [-1, 1].map(b => <mesh key={`${a}${b}`} position={[a * (SHEET.hw - 0.03), SHEET.y + b * (SHEET.hh - 0.03), 0.034]} rotation-x={Math.PI / 2} material={T.frame}><cylinderGeometry args={[0.011, 0.011, 0.008, 10]} /></mesh>))}
          {holes.map((h, i) => <primitive key={i} object={h} />)}
        </group>}
      </group>
      {score && <Html position={[0, 2.0, 0]} center distanceFactor={8} pointerEvents="none"><div style={{ font: '700 22px Oswald, Bahnschrift, sans-serif', color: score.ok ? '#8dffa8' : '#ffb07a', textShadow: '0 1px 4px #000', whiteSpace: 'nowrap' }}>{score.t}</div></Html>}
      {bag && <HpBar id={id} hp={st.hp} dead={st.dead} ally={false} y={2.05} />}
    </group>
  );
}

let gunMats: Record<'armor' | 'dark' | 'steel' | 'yellow' | 'stripe' | 'plate' | 'brass' | 'rubber', THREE.Material> | null = null;
function turretMats() {
  if (gunMats) return gunMats;
  const worn = (base: string, text = '') => canvasTex(512, 512, g => {
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) { const x = rr() * 512, y = rr() * 512, r = 20 + rr() * 80, a = g.createRadialGradient(x, y, 0, x, y, r); a.addColorStop(0, `rgba(${rr() < 0.6 ? '0,0,0' : '255,250,235'},.07)`); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(0, 0, 512, 512); }
    for (let i = 0; i < 70; i++) { const e = rr() < 0.6, x = e ? (rr() < 0.5 ? rr() * 18 : 494 + rr() * 18) : rr() * 512, y = rr() * 512; g.fillStyle = ['#b9b4a6', '#6b4a34', '#3a3430'][i % 3]; g.beginPath(); g.ellipse(x, y, 1 + rr() * 7, 1 + rr() * 4, rr() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(230,225,210,${0.08 + rr() * 0.16})`; g.lineWidth = 1; const x = rr() * 512, y = rr() * 512; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr() * 60 - 30, y + rr() * 16 - 8); g.stroke(); }
    if (text) { g.fillStyle = 'rgba(236,228,206,.92)'; g.textAlign = 'center'; g.font = '700 150px Oswald, Bahnschrift, sans-serif'; g.fillText(text, 256, 300); g.font = '600 46px Oswald, Bahnschrift, sans-serif'; g.fillText('КУПОЛ-СТРОЙ', 256, 366); }
  });
  const hz = canvasTex(256, 64, g => { g.fillStyle = '#d9a520'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#17181a'; for (let o = -64; o < 256; o += 64) { g.beginPath(); g.moveTo(o, 64); g.lineTo(o + 32, 64); g.lineTo(o + 96, 0); g.lineTo(o + 64, 0); g.fill(); } }); hz.wrapS = THREE.RepeatWrapping; hz.repeat.set(3, 1);
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  return gunMats = { armor: std({ map: worn('#5a6a58'), metalness: 0.45, roughness: 0.55 }), plate: std({ map: worn('#5a6a58', 'КС-4'), metalness: 0.45, roughness: 0.55 }), dark: std({ color: '#1d2226', metalness: 0.75, roughness: 0.42 }), steel: std({ color: '#8d969c', metalness: 0.85, roughness: 0.32 }), yellow: std({ map: worn('#c99a24'), metalness: 0.25, roughness: 0.55 }), stripe: std({ map: hz, metalness: 0.2, roughness: 0.6 }), brass: std({ color: '#c08a3a', metalness: 0.85, roughness: 0.3 }), rubber: std({ color: '#101112', roughness: 0.9 }) };
}
/** Турель «Купол-Строй» КС-4: лапы на болтах, бронестакан с жалюзи, вилка с приводом, бронеголова со спаренными стволами, короба с лентой, блок прицела */
function Turret({ id }: { id: number }) {
  const T = turretMats(), g = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), tilt = useRef<THREE.Group>(null!), flash = useRef<THREE.Group>(null!), guns = useRef<(THREE.Group | null)[]>([]), gear = useRef<THREE.Mesh>(null!), side = useRef(0);
  const lamp = useMemo(lampMat, []), shotAt = useRef(0);
  const st = useHp(id);
  useEffect(() => net.onFx(f => { if (f.k === 'eshot' && f.eid === id) { shotAt.current = performance.now(); side.current ^= 1; } }), [id]);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v);
    g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead, active = v.state !== ES.Idle, was = head.current.rotation.y, since = performance.now() - shotAt.current;
    head.current.rotation.y = lerpAngle(head.current.rotation.y, v.yaw + (active || dead ? 0 : Math.sin(clock.elapsedTime * 0.6 + id) * 0.5), 1 - Math.exp(-dt * 10)); gear.current.rotation.y -= (head.current.rotation.y - was) * 4;
    tilt.current.rotation.x = THREE.MathUtils.lerp(tilt.current.rotation.x, dead ? 0.5 : active ? 0.02 : 0.14, 1 - Math.exp(-dt * 4));
    lamp.emissive.set(dead ? '#000' : lampColor(v.aim, active)); lamp.emissiveIntensity = 2 + (active ? Math.sin(clock.elapsedTime * 12) : 0);
    guns.current.forEach((b, i) => { if (b) b.position.z = i === side.current && since < 160 ? -0.09 * (1 - since / 160) : 0; });
    flash.current.visible = since < 60; flash.current.position.x = side.current ? 0.12 : -0.12; flash.current.rotation.z = shotAt.current % 6; flash.current.scale.setScalar(0.8 + (shotAt.current % 1) * 0.5);
  });
  const R = Math.PI / 2;
  return (
    <group ref={g}>
      {[0, 1, 2, 3].map(i => <group key={i} rotation-y={i * R + R / 2}>
        <mesh position={[0, 0.1, 0.42]} rotation-x={0.22} material={T.armor} castShadow><boxGeometry args={[0.17, 0.1, 0.46]} /></mesh><mesh position={[0, 0.03, 0.62]} material={T.dark} castShadow><cylinderGeometry args={[0.1, 0.12, 0.06, 14]} /></mesh>
        <mesh position={[0, 0.075, 0.62]} material={T.steel}><cylinderGeometry args={[0.035, 0.035, 0.05, 6]} /></mesh><mesh position={[0, 0.32, 0.31]} rotation-x={-0.75} material={T.steel}><cylinderGeometry args={[0.02, 0.02, 0.42, 10]} /></mesh>
      </group>)}
      <mesh position-y={0.4} material={T.armor} castShadow receiveShadow><cylinderGeometry args={[0.25, 0.33, 0.56, 8]} /></mesh>
      {[0, 1, 2, 3].map(i => <group key={i} rotation-y={i * R}>{[0.28, 0.35, 0.42, 0.49].map(y => <mesh key={y} position={[0, y, 0.285 - (y - 0.28) * 0.13]} rotation-x={0.5} material={T.dark}><boxGeometry args={[0.16, 0.012, 0.05]} /></mesh>)}</group>)}
      <mesh position-y={0.71} material={T.stripe}><cylinderGeometry args={[0.31, 0.31, 0.07, 28]} /></mesh><mesh ref={gear} position-y={0.765} material={T.steel}><cylinderGeometry args={[0.27, 0.27, 0.05, 18]} /></mesh>
      {[0.5, 2.6].map(a => <mesh key={a} rotation-y={a} position={[Math.sin(a) * 0.24, 0.62, Math.cos(a) * 0.24]} material={T.rubber}><torusGeometry args={[0.12, 0.017, 8, 20, Math.PI * 1.1]} /></mesh>)}
      <group ref={head} position-y={1.08}>
        <mesh position-y={-0.25} material={T.dark} castShadow><cylinderGeometry args={[0.2, 0.24, 0.1, 20]} /></mesh>
        {[-1, 1].map(s => <group key={s}><mesh position={[s * 0.31, -0.1, 0]} material={T.armor} castShadow><boxGeometry args={[0.07, 0.36, 0.24]} /></mesh><mesh position={[s * 0.16, -0.24, 0]} material={T.armor}><boxGeometry args={[0.34, 0.07, 0.24]} /></mesh><mesh position={[s * 0.355, 0.02, 0]} rotation-z={R} material={T.steel}><cylinderGeometry args={[0.075, 0.075, 0.04, 18]} /></mesh></group>)}
        <group ref={tilt} position-y={0.02}>
          <RoundedBox args={[0.5, 0.32, 0.56]} radius={0.045} smoothness={3} position={[0, 0.02, -0.04]} material={T.armor} castShadow />
          <mesh position={[0, 0.03, 0.27]} rotation-x={-0.55} material={T.armor} castShadow><boxGeometry args={[0.48, 0.3, 0.07]} /></mesh>
          {[-1, 1].map(s => <mesh key={s} position={[s * 0.256, 0.03, -0.06]} rotation-y={s * R} material={T.plate}><planeGeometry args={[0.42, 0.26]} /></mesh>)}<mesh position={[0, 0.19, -0.1]} material={T.yellow}><boxGeometry args={[0.36, 0.025, 0.4]} /></mesh>
          {[-0.12, 0.12].map((x, i) => <group key={x} position-x={x}>
            <mesh position={[0, -0.04, 0.34]} rotation-x={R} material={T.dark} castShadow><cylinderGeometry args={[0.062, 0.072, 0.2, 18]} /></mesh>
            <group ref={e => { guns.current[i] = e; }}>
              <mesh position={[0, -0.04, 0.6]} rotation-x={R} material={T.steel} castShadow><cylinderGeometry args={[0.024, 0.024, 0.62, 14]} /></mesh><mesh position={[0, -0.04, 0.55]} rotation-x={R} material={T.dark}><cylinderGeometry args={[0.044, 0.044, 0.3, 14, 1, true]} /></mesh>
              {[0.43, 0.49, 0.55, 0.61, 0.67].map(z => <mesh key={z} position={[0, -0.04, z]} material={T.steel}><torusGeometry args={[0.046, 0.006, 6, 18]} /></mesh>)}
              <mesh position={[0, -0.04, 0.9]} rotation-x={R} material={T.dark}><cylinderGeometry args={[0.04, 0.034, 0.11, 8]} /></mesh>{[-1, 1].map(k => <mesh key={k} position={[k * 0.036, -0.04, 0.9]} material={T.rubber}><boxGeometry args={[0.02, 0.02, 0.06]} /></mesh>)}
            </group>
          </group>)}
          {[-1, 1].map(s => <group key={s} position={[s * 0.42, -0.03, -0.08]}>
            <RoundedBox args={[0.17, 0.26, 0.34]} radius={0.02} smoothness={2} material={T.dark} castShadow /><mesh position={[0, 0.135, 0]} material={T.yellow}><boxGeometry args={[0.178, 0.014, 0.35]} /></mesh>
            {Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[-s * (0.02 + i * 0.026), 0.13 + Math.sin(i / 6 * Math.PI) * 0.06, 0.13]} rotation-x={R} material={T.brass}><cylinderGeometry args={[0.011, 0.011, 0.07, 8]} /></mesh>)}
          </group>)}
          <group position={[0, 0.27, 0.05]}>
            <RoundedBox args={[0.24, 0.13, 0.24]} radius={0.02} smoothness={2} material={T.dark} castShadow /><mesh position={[-0.06, 0, 0.125]} rotation-x={R} material={T.steel}><cylinderGeometry args={[0.045, 0.045, 0.04, 20]} /></mesh>
            <mesh position={[-0.06, 0, 0.148]} material={lamp}><circleGeometry args={[0.036, 20]} /></mesh><mesh position={[0.055, 0.02, 0.122]} material={lamp}><circleGeometry args={[0.018, 14]} /></mesh><mesh position={[0.055, -0.03, 0.122]}><circleGeometry args={[0.018, 14]} /><meshStandardMaterial color="#0a1418" roughness={0.1} metalness={0.6} /></mesh>
          </group>
          <mesh position={[0.17, 0.38, -0.22]} rotation-x={-0.12} material={T.steel}><cylinderGeometry args={[0.005, 0.008, 0.42, 6]} /></mesh><mesh position={[-0.17, 0.235, -0.24]} material={lamp}><cylinderGeometry args={[0.03, 0.034, 0.06, 14]} /></mesh>
          {[-0.14, -0.05, 0.04, 0.13].map(x => <mesh key={x} position={[x, 0.02, -0.325]} material={T.dark}><boxGeometry args={[0.05, 0.2, 0.02]} /></mesh>)}
          <group ref={flash} position={[0, -0.02, 1.02]} visible={false}>{[0, 1, 2].map(i => <mesh key={i} rotation-z={i * 1.05}><planeGeometry args={[0.36, 0.09]} /><meshBasicMaterial color="#ffd27a" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} /></mesh>)}<mesh><sphereGeometry args={[0.06, 10, 8]} /><meshBasicMaterial color="#fff2c8" /></mesh></group>
        </group>
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.85} />
    </group>
  );
}

/** «Пылесос»: низкий круглый корпус с бампером, купол-экран с «лицом», две крутящиеся щётки, антенна с лампой */
function Vacuum({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), brushes = useRef<THREE.Group[]>([]);
  const lamp = useMemo(lampMat, []), face = useMemo(() => new THREE.MeshStandardMaterial({ color: '#081008', emissive: '#59ff7a', emissiveIntensity: 1.2 }), []);
  const last = useRef<{ x: number; z: number } | null>(null), speed = useRef(0), atk = useRef(0);
  const st = useHp(id);
  useEffect(() => net.onFx(f => { if (f.k === 'atk' && f.eid === id) atk.current = performance.now(); }), [id]);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v);
    g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    if (last.current && dt > 0) speed.current = THREE.MathUtils.lerp(speed.current, Math.hypot(v.x - last.current.x, v.z - last.current.z) / dt, 1 - Math.exp(-dt * 8));
    last.current = { x: v.x, z: v.z };
    const dead = v.state === ES.Dead, cleaning = performance.now() - atk.current < 600;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.3 : cleaning ? Math.sin(clock.elapsedTime * 40) * 0.06 : 0, 1 - Math.exp(-dt * 6));
    const spin = dead ? 0 : (speed.current * 6 + (cleaning ? 30 : 0)) * dt;
    brushes.current.forEach((b, i) => { if (b) b.rotation.y += i ? -spin : spin; });
    const moving = speed.current > 0.2 || v.aim;
    lamp.emissive.set(dead ? '#000' : lampColor(v.aim, moving));
    face.emissive.set(dead ? '#000' : v.aim ? '#59ff7a' : moving ? '#ffb040' : '#3a4a3a');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.22} material={M.shell} castShadow><cylinderGeometry args={[0.46, 0.48, 0.3, 24]} /></mesh>
        <mesh position-y={0.1} material={M.dark}><torusGeometry args={[0.48, 0.05, 8, 24]} /></mesh>
        <mesh position-y={0.37} material={M.stripe}><cylinderGeometry args={[0.47, 0.47, 0.04, 24]} /></mesh>
        <mesh position-y={0.42} material={M.body}><sphereGeometry args={[0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <mesh position={[0, 0.52, 0.2]} rotation-x={-0.6} material={face}><planeGeometry args={[0.26, 0.12]} /></mesh>
        <mesh position={[0.1, 0.85, -0.1]} material={M.dark}><cylinderGeometry args={[0.012, 0.012, 0.6, 6]} /></mesh>
        <mesh position={[0.1, 1.16, -0.1]} material={lamp}><sphereGeometry args={[0.045, 10, 8]} /></mesh>
        {[-0.28, 0.28].map((x, i) => (
          <group key={x} position={[x, 0.06, 0.38]} ref={el => { if (el) brushes.current[i] = el; }}>
            <mesh material={M.brush}><cylinderGeometry args={[0.13, 0.13, 0.04, 12]} /></mesh>
            {[0, 1, 2].map(k => <mesh key={k} rotation-y={(k * Math.PI) / 3} material={M.brush}><boxGeometry args={[0.32, 0.02, 0.03]} /></mesh>)}
          </group>
        ))}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.3} />
    </group>
  );
}

/** Почтарь (А3): синий почтовый шкаф на колёсиках, жёлтая щель для писем, флажок и маячок */
function Postman({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), flag = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), st = useHp(id);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.25 : 0, 1 - Math.exp(-dt * 6));
    if (flag.current) flag.current.rotation.x = dead ? 0 : Math.sin(clock.elapsedTime * 5) * 0.25;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : '#40b8ff');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.62} material={M.postBlue} castShadow><boxGeometry args={[0.56, 0.84, 0.46]} /></mesh>
        <mesh position={[0, 1.07, 0]} material={M.stripe} castShadow><boxGeometry args={[0.6, 0.08, 0.5]} /></mesh>
        <mesh position={[0, 0.85, 0.24]} material={M.dark}><boxGeometry args={[0.38, 0.06, 0.04]} /></mesh>
        <mesh position={[0, 1.2, 0]} material={M.body} castShadow><cylinderGeometry args={[0.14, 0.16, 0.22, 12]} /></mesh>
        <mesh position={[0, 1.34, 0]} material={lamp}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        <mesh ref={flag} position={[0.32, 0.95, 0]} material={M.stripe}><boxGeometry args={[0.04, 0.26, 0.14]} /></mesh>
        {[-0.26, 0.26].map(x => <mesh key={x} position={[x, 0.14, 0]} rotation-z={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.14, 0.14, 0.1, 12]} /></mesh>)}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.55} />
    </group>
  );
}

/** Газонокос (А3): приземистый зелёно-оранжевый корпус, вращающийся нож снизу, выхлопная труба */
function Mower({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), blade = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), st = useHp(id);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead, active = v.state !== ES.Idle || v.aim;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 9));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.4 : active ? Math.sin(clock.elapsedTime * 35) * 0.025 : 0, 1 - Math.exp(-dt * 6));
    if (blade.current && !dead && active) blade.current.rotation.y += dt * 24;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : active ? '#ffaa20' : '#4a4a30');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.28} material={M.mowerGreen} castShadow><boxGeometry args={[0.78, 0.28, 0.92]} /></mesh>
        <mesh position={[0, 0.46, -0.08]} material={M.mowerOrange} castShadow><boxGeometry args={[0.56, 0.2, 0.58]} /></mesh>
        <mesh position={[0.24, 0.65, -0.25]} material={M.dark}><cylinderGeometry args={[0.04, 0.05, 0.34, 8]} /></mesh>
        <mesh position={[0, 0.62, 0.12]} material={lamp}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        <mesh ref={blade} position-y={0.08} material={M.body}><boxGeometry args={[0.88, 0.03, 0.1]} /></mesh>
        {[-0.4, 0.4].flatMap(x => [-0.32, 0.32].map(z => <mesh key={`${x}${z}`} position={[x, 0.12, z]} rotation-z={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.12, 0.12, 0.08, 10]} /></mesh>))}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.1} />
    </group>
  );
}

/** Регулировщик Жезл (А3): робот-регулировщик на моноколесе с вилкой, поясом, нагрудной решёткой, головой с оптикой, фуражкой с мигалкой и двумя сочленёнными руками с полосатым жезлом */
function TrafficBot({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), arm = useRef<THREE.Group>(null!), leftArm = useRef<THREE.Group>(null!), wheel = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), visor = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0b1824', emissive: '#38d8ff', emissiveIntensity: 1.4, metalness: 0.4, roughness: 0.2 }), []), batonTip = useMemo(() => new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff3820', emissiveIntensity: 1.3 }), []), st = useHp(id);
  const last = useRef<{ x: number; z: number } | null>(null);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead, chase = v.state === ES.Chase;
    const dist = last.current ? Math.hypot(v.x - last.current.x, v.z - last.current.z) : 0;
    last.current = { x: v.x, z: v.z };
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.35 : 0, 1 - Math.exp(-dt * 6));
    if (wheel.current && !dead) wheel.current.rotation.x += dist / 0.19;
    if (arm.current && !dead) arm.current.rotation.x = -0.65 + Math.sin(clock.elapsedTime * (chase ? 11 : 3.2)) * 0.55;
    if (leftArm.current && !dead) leftArm.current.rotation.x = chase ? -1.15 + Math.sin(clock.elapsedTime * 7) * 0.14 : -0.25 + Math.cos(clock.elapsedTime * 2.1) * 0.12;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : chase ? '#ff2020' : '#ffb830');
    lamp.emissiveIntensity = dead ? 0 : 2.1 + Math.sin(clock.elapsedTime * (chase ? 14 : 4)) * 0.7;
    visor.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : chase ? '#ff5030' : '#38d8ff');
    batonTip.emissiveIntensity = dead ? 0 : 1.1 + Math.sin(clock.elapsedTime * 6) * 0.5;
  });
  const R = Math.PI / 2;
  return (
    <group ref={g}>
      <group ref={body}>
        {/* Моноколесо, обод, вилка и телескопическая стойка */}
        <mesh ref={wheel} position-y={0.19} rotation-z={R} material={M.dark} castShadow><cylinderGeometry args={[0.19, 0.19, 0.15, 18]} /></mesh>
        <mesh position-y={0.19} rotation-z={R} material={M.body}><cylinderGeometry args={[0.11, 0.11, 0.165, 12]} /></mesh>
        <mesh position-y={0.19} rotation-z={R} material={M.stripe}><cylinderGeometry args={[0.045, 0.045, 0.23, 10]} /></mesh>
        {[-0.11, 0.11].map(x => <mesh key={x} position={[x, 0.3, 0]} material={M.body} castShadow><boxGeometry args={[0.035, 0.24, 0.08]} /></mesh>)}
        <mesh position-y={0.39} rotation-y={R} material={M.postBlue} castShadow><cylinderGeometry args={[0.21, 0.21, 0.19, 14, 1, false, -Math.PI / 2, Math.PI]} /></mesh>
        <mesh position-y={0.48} material={M.body} castShadow><cylinderGeometry args={[0.1, 0.13, 0.18, 12]} /></mesh>
        {[0.44, 0.5, 0.56].map(y => <mesh key={y} position-y={y} rotation-x={R} material={M.dark}><torusGeometry args={[0.115, 0.016, 6, 16]} /></mesh>)}

        {/* Пояс с пряжкой и подсумками */}
        <mesh position-y={0.62} material={M.dark} castShadow><cylinderGeometry args={[0.235, 0.21, 0.12, 16]} /></mesh>
        <mesh position={[0, 0.62, 0.225]} material={M.stripe}><boxGeometry args={[0.12, 0.085, 0.04]} /></mesh>
        {[-0.22, 0.22].map(x => <mesh key={x} position={[x, 0.62, 0.05]} material={M.dark} castShadow><boxGeometry args={[0.07, 0.11, 0.11]} /></mesh>)}

        {/* Корпус с полосой регулировщика, нагрудной пластиной, решёткой и ранцем */}
        <mesh position-y={0.91} material={M.white} castShadow><cylinderGeometry args={[0.26, 0.22, 0.52, 18]} /></mesh>
        <mesh position-y={0.86} material={M.dark}><cylinderGeometry args={[0.255, 0.242, 0.1, 18]} /></mesh>
        <mesh position-y={1.15} material={M.body} castShadow><cylinderGeometry args={[0.24, 0.265, 0.06, 18]} /></mesh>
        <RoundedBox args={[0.3, 0.28, 0.09]} radius={0.025} smoothness={2} position={[0, 0.96, 0.22]} material={M.postBlue} castShadow />
        <mesh position={[0, 0.93, 0.268]} material={M.dark}><boxGeometry args={[0.22, 0.14, 0.015]} /></mesh>
        {[0.89, 0.93, 0.97].map(y => <mesh key={y} position={[0, y, 0.276]} material={M.stripe}><boxGeometry args={[0.19, 0.014, 0.01]} /></mesh>)}
        <mesh position={[0.08, 1.045, 0.27]} material={M.stripe}><boxGeometry args={[0.07, 0.04, 0.012]} /></mesh>
        <mesh position={[-0.08, 1.045, 0.27]} material={visor}><circleGeometry args={[0.022, 12]} /></mesh>
        {/* Задний энергоблок и антенна */}
        <RoundedBox args={[0.28, 0.34, 0.14]} radius={0.025} smoothness={2} position={[0, 0.94, -0.24]} material={M.body} castShadow />
        <mesh position={[0, 0.94, -0.315]} material={M.dark}><boxGeometry args={[0.2, 0.2, 0.02]} /></mesh>
        <mesh position={[-0.1, 1.24, -0.24]} material={M.dark}><cylinderGeometry args={[0.008, 0.01, 0.32, 6]} /></mesh>

        {/* Шея, голова с оптическим визором, фуражка и мигалка */}
        <mesh position-y={1.22} material={M.dark}><cylinderGeometry args={[0.085, 0.105, 0.1, 12]} /></mesh>
        <mesh position-y={1.36} material={M.white} castShadow><cylinderGeometry args={[0.17, 0.155, 0.22, 16]} /></mesh>
        <mesh position={[0, 1.37, 0.135]} material={M.dark}><boxGeometry args={[0.24, 0.1, 0.08]} /></mesh>
        <mesh position={[0, 1.37, 0.177]} material={visor}><boxGeometry args={[0.2, 0.055, 0.012]} /></mesh>
        {[-0.175, 0.175].map(x => <mesh key={x} position={[x, 1.36, 0]} rotation-z={R} material={M.body}><cylinderGeometry args={[0.05, 0.05, 0.04, 10]} /></mesh>)}
        {/* Фуражка */}
        <mesh position-y={1.49} material={M.postBlue} castShadow><cylinderGeometry args={[0.21, 0.175, 0.09, 16]} /></mesh>
        <mesh position-y={1.465} material={M.stripe}><cylinderGeometry args={[0.182, 0.18, 0.032, 16]} /></mesh>
        <mesh position={[0, 1.445, 0.16]} rotation-x={0.18} material={M.dark} castShadow><boxGeometry args={[0.24, 0.022, 0.16]} /></mesh>
        <mesh position={[0, 1.5, 0.195]} material={M.stripe}><cylinderGeometry args={[0.026, 0.026, 0.016, 10]} /></mesh>
        {/* Мигалка на фуражке */}
        <mesh position-y={1.555} material={M.dark}><cylinderGeometry args={[0.068, 0.075, 0.04, 12]} /></mesh>
        <mesh position-y={1.61} material={lamp}><cylinderGeometry args={[0.052, 0.058, 0.085, 12]} /></mesh>
        <mesh position-y={1.652} material={lamp}><sphereGeometry args={[0.052, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>

        {/* Правая сочленённая рука с полосатым жезлом */}
        <group ref={arm} position={[0.31, 1.07, 0]}>
          <mesh material={M.postBlue} castShadow><sphereGeometry args={[0.078, 12, 10]} /></mesh>
          <mesh position={[0.02, -0.13, 0.02]} material={M.body} castShadow><cylinderGeometry args={[0.046, 0.042, 0.24, 10]} /></mesh>
          <mesh position={[0.02, -0.25, 0.04]} material={M.dark}><sphereGeometry args={[0.052, 10, 8]} /></mesh>
          <mesh position={[0.02, -0.22, 0.17]} rotation-x={1.25} material={M.white} castShadow><cylinderGeometry args={[0.042, 0.038, 0.25, 10]} /></mesh>
          <mesh position={[0.02, -0.19, 0.26]} rotation-x={1.25} material={M.stripe}><cylinderGeometry args={[0.045, 0.045, 0.045, 10]} /></mesh>
          <mesh position={[0.02, -0.17, 0.31]} material={M.dark}><boxGeometry args={[0.075, 0.07, 0.08]} /></mesh>
          {/* Полосатый жезл регулировщика */}
          <group position={[0.02, -0.14, 0.33]} rotation-x={-0.32}>
            <mesh position={[0, 0.06, 0]} material={M.dark}><cylinderGeometry args={[0.022, 0.024, 0.14, 10]} /></mesh>
            {[0, 1, 2, 3, 4, 5].map(k => (
              <mesh key={k} position={[0, 0.165 + k * 0.068, 0]} material={k % 2 ? M.dark : M.white} castShadow>
                <cylinderGeometry args={[0.029, 0.029, 0.068, 12]} />
              </mesh>
            ))}
            <mesh position={[0, 0.565, 0]} material={batonTip}><sphereGeometry args={[0.029, 10, 8]} /></mesh>
          </group>
        </group>

        {/* Левая сочленённая рука (жест «стой») */}
        <group ref={leftArm} position={[-0.31, 1.07, 0]}>
          <mesh material={M.postBlue} castShadow><sphereGeometry args={[0.078, 12, 10]} /></mesh>
          <mesh position={[-0.02, -0.13, 0.02]} material={M.body} castShadow><cylinderGeometry args={[0.046, 0.042, 0.24, 10]} /></mesh>
          <mesh position={[-0.02, -0.25, 0.04]} material={M.dark}><sphereGeometry args={[0.052, 10, 8]} /></mesh>
          <mesh position={[-0.02, -0.22, 0.17]} rotation-x={1.2} material={M.white} castShadow><cylinderGeometry args={[0.042, 0.038, 0.24, 10]} /></mesh>
          <mesh position={[-0.02, -0.19, 0.25]} rotation-x={1.2} material={M.stripe}><cylinderGeometry args={[0.045, 0.045, 0.045, 10]} /></mesh>
          <mesh position={[-0.02, -0.14, 0.3]} material={M.dark}><boxGeometry args={[0.095, 0.11, 0.03]} /></mesh>
        </group>
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.95} />
    </group>
  );
}

/** Дрон-наблюдатель «Купол-Строя» (#059): был игрушечный покупной шарик с глазом. Теперь своя машина в стиле поста у шоссе:
 *  выгоревшая горчичная сфера с поясом и заклёпками, объектив на хоботе под козырьком, два винта в кольцевых кожухах на пилонах,
 *  под брюхом — шаровая турель со стволом, сзади решётка охлаждения, сверху антенна с маячком. Летит носом вперёд и клюёт
 *  при разгоне, винты наклоняются по ходу; от попадания шатается, от выстрела ствол отскакивает; сбитый — падает и лежит на боку. */
const DRONE = { hull: 0.27, cy: 0.42 };
function Drone({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), barrel = useRef<THREE.Group>(null!);
  const rotors = useRef<THREE.Group[]>([]), blades = useRef<THREE.Group[]>([]);
  const eye = useMemo(lampMat, []), beacon = useMemo(lampMat, []), st = useHp(id);
  const paint = useMemo(() => pbr('rusty_metal_02', 0.45, { color: PAL.mustard, metal: 0.35, rough: 0.65, proj: true }), []);
  const steel = useMemo(() => pbr('rusty_metal_02', 0.35, { color: PAL.steel, metal: 0.6, rough: 0.55, proj: true }), []);
  const s = useRef({ last: null as { x: number; z: number } | null, speed: 0, fall: 0, wob: 0, shot: 0, yawWas: 0, turn: 0 });
  useEffect(() => net.onFx(f => {
    if (f.k === 'eshot' && f.eid === id) s.current.shot = 1;
    if (f.k === 'hit' && f.eid === id) s.current.wob = 1;
  }), [id]);
  const def = ENEMIES.drone;
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); const k = s.current, dead = v.state === ES.Dead, chase = v.state === ES.Chase || v.state === ES.Attack, t = clock.elapsedTime;
    k.fall = dead ? Math.min(1, k.fall + dt * 2.2) : 0;
    const hover = (def.fly ?? 2.4) - (def.h ?? 0.8) / 2 + Math.sin(t * 2.4 + id) * 0.08;
    g.current.position.set(v.x, floorAt(v.x, v.z) + hover * (1 - k.fall * k.fall), v.z);
    if (k.last && dt > 0) k.speed = THREE.MathUtils.lerp(k.speed, Math.hypot(v.x - k.last.x, v.z - k.last.z) / dt, 1 - Math.exp(-dt * 6));
    k.last = { x: v.x, z: v.z };
    const was = body.current.rotation.y;
    body.current.rotation.y = lerpAngle(was, v.yaw, 1 - Math.exp(-dt * 6));
    k.turn = THREE.MathUtils.lerp(k.turn, dt > 0 ? THREE.MathUtils.clamp((body.current.rotation.y - was) / dt, -3, 3) : 0, 1 - Math.exp(-dt * 5));
    k.wob = Math.max(0, k.wob - dt * 2.5); k.shot = Math.max(0, k.shot - dt * 6);
    const lean = Math.min(1, k.speed / (def.speed ?? 4)) * 0.32, w = Math.sin(t * 31) * k.wob * 0.35;
    body.current.rotation.x = dead ? THREE.MathUtils.lerp(body.current.rotation.x, 0.5, 1 - Math.exp(-dt * 4)) : lean + w * 0.5;
    body.current.rotation.z = dead ? THREE.MathUtils.lerp(body.current.rotation.z, 1.25, 1 - Math.exp(-dt * 4)) : -k.turn * 0.12 + w + Math.sin(t * 1.7 + id) * 0.03;
    const spin = dead ? Math.max(0, 1 - k.fall * 1.6) : 1;
    for (const b of blades.current) if (b) b.rotation.y += dt * 46 * spin;
    for (const r of rotors.current) if (r) r.rotation.x = dead ? 0 : -lean * 0.8;
    if (barrel.current) barrel.current.position.z = 0.06 - k.shot * 0.05;
    if (dead) eye.emissive.setScalar(0); else eye.emissive.set(lampColor(st.ally, chase));
    eye.emissiveIntensity = dead ? 0 : (chase ? 2.6 : 1.6) + (chase ? Math.sin(t * 18) * 0.5 : Math.sin(t * 1.3) * 0.3) + k.shot * 2;
    if (dead) beacon.emissive.setScalar(0); else beacon.emissive.set(lampColor(st.ally, chase));
    beacon.emissiveIntensity = dead ? 0 : (Math.sin(t * (chase ? 12 : 3) + id) > 0.6 ? 3 : 0.15);
  });
  const R = Math.PI / 2, H = DRONE.hull, Y = DRONE.cy;
  return (
    <group ref={g}>
      <group ref={body} position-y={Y}>
        {/* Корпус: сфера, пояс с заклёпками, нижняя полусфера темнее */}
        <mesh material={paint} castShadow><sphereGeometry args={[H, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} /></mesh>
        <mesh material={steel} castShadow><sphereGeometry args={[H * 0.985, 24, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44]} /></mesh>
        <mesh position-y={-0.05} rotation-x={R} material={M.dark}><torusGeometry args={[H * 0.985, 0.022, 8, 32]} /></mesh>
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <mesh key={i} position={[Math.sin(a) * H * 1.03, -0.05, Math.cos(a) * H * 1.03]} material={M.body}><sphereGeometry args={[0.011, 6, 4]} /></mesh>; })}
        {/* Шов люка и жёлтые полосы предупреждения на макушке */}
        <mesh position-y={0.2} rotation-x={R} material={M.dark}><torusGeometry args={[0.15, 0.008, 6, 24]} /></mesh>
        {[-0.05, 0.05].map(x => <mesh key={x} position={[x, 0.235, 0.05]} rotation-x={-0.4} material={M.stripe}><boxGeometry args={[0.03, 0.006, 0.12]} /></mesh>)}
        {/* Объектив на хоботе под козырьком */}
        <mesh position-z={0.24} rotation-x={R} material={M.dark} castShadow><cylinderGeometry args={[0.105, 0.125, 0.14, 18]} /></mesh>
        <mesh position-z={0.315} material={M.body}><torusGeometry args={[0.098, 0.02, 8, 20]} /></mesh>
        <mesh position-z={0.3} rotation-x={R} material={eye}><sphereGeometry args={[0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <mesh position-z={0.388} material={M.dark}><circleGeometry args={[0.03, 12]} /></mesh>
        <mesh position={[0, 0.115, 0.27]} rotation-x={0.25} material={paint} castShadow><boxGeometry args={[0.26, 0.025, 0.16]} /></mesh>
        {[-0.12, 0.12].map(x => <mesh key={x} position={[x, 0.07, 0.28]} material={M.dark}><boxGeometry args={[0.02, 0.09, 0.1]} /></mesh>)}
        {/* Решётка охлаждения сзади */}
        <mesh position-z={-0.255} material={M.dark}><boxGeometry args={[0.2, 0.14, 0.04]} /></mesh>
        {[-0.04, 0, 0.04].map(y => <mesh key={y} position={[0, y, -0.28]} material={M.body}><boxGeometry args={[0.18, 0.014, 0.012]} /></mesh>)}
        {/* Антенна с маячком и тарелка связи */}
        <mesh position={[-0.09, 0.38, -0.06]} material={M.dark}><cylinderGeometry args={[0.006, 0.01, 0.3, 6]} /></mesh>
        <mesh position={[-0.09, 0.535, -0.06]} material={beacon}><sphereGeometry args={[0.022, 10, 8]} /></mesh>
        <mesh position={[0.1, 0.27, -0.1]} material={M.dark}><cylinderGeometry args={[0.012, 0.018, 0.08, 6]} /></mesh>
        <mesh position={[0.1, 0.3, -0.11]} rotation={[-0.7, 0, 0.25]} material={M.body}><cylinderGeometry args={[0.075, 0.02, 0.03, 14]} /></mesh>
        {/* Винты в кольцевых кожухах на пилонах */}
        {[-1, 1].map((sx, i) => (
          <group key={sx}>
            <mesh position={[sx * 0.34, 0.02, 0]} material={M.dark} castShadow><boxGeometry args={[0.16, 0.035, 0.06]} /></mesh>
            <group ref={r => { if (r) rotors.current[i] = r; }} position={[sx * 0.5, 0.04, 0]}>
              <mesh rotation-x={R} material={paint} castShadow><torusGeometry args={[0.15, 0.03, 8, 24]} /></mesh>
              <mesh position-y={0.028} rotation-x={R} material={M.stripe}><torusGeometry args={[0.15, 0.01, 6, 24]} /></mesh>
              {[0, 1].map(j => <mesh key={j} rotation-y={j * R} material={M.dark}><boxGeometry args={[0.3, 0.012, 0.02]} /></mesh>)}
              <mesh position-y={-0.01} material={M.dark}><cylinderGeometry args={[0.035, 0.04, 0.06, 10]} /></mesh>
              <group ref={r => { if (r) blades.current[i] = r; }} position-y={0.02}>
                {[0, 1, 2].map(j => <mesh key={j} rotation={[0.25, (j / 3) * Math.PI * 2, 0]} position={[Math.sin((j / 3) * Math.PI * 2) * 0.065, 0, Math.cos((j / 3) * Math.PI * 2) * 0.065]} material={M.body}><boxGeometry args={[0.03, 0.006, 0.13]} /></mesh>)}
              </group>
            </group>
          </group>
        ))}
        {/* Шаровая турель со стволом под брюхом */}
        <mesh position-y={-0.27} material={M.dark} castShadow><sphereGeometry args={[0.075, 14, 10]} /></mesh>
        <group position={[0, -0.28, 0]}>
          <group ref={barrel} position-z={0.06}>
            <mesh position-z={0.1} rotation-x={R} material={M.dark} castShadow><cylinderGeometry args={[0.02, 0.024, 0.22, 10]} /></mesh>
            <mesh position-z={0.21} rotation-x={R} material={M.body}><cylinderGeometry args={[0.03, 0.03, 0.04, 10]} /></mesh>
          </group>
        </group>
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.05} />
    </group>
  );
}
