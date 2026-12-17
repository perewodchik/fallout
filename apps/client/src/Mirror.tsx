// Зеркало: сменить внешность, голос и походку, не выходя из игры. Своё отражение меняется сразу, остальные видят после «ГОТОВО»
// (сервер проверяет внешность так же, как при входе). Новый облик сохраняется у жителя.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { INTERACT, type Look } from '@db/shared';
import { LookFields } from './Editor';
import { useHero } from './hero';
import { net } from './net';

/** Камера: лицо или весь рост (Game.tsx) */
export const mirrorUI = { full: false };
const TABS = [['hair', 'ЛИЦО И ВОЛОСЫ'], ['body', 'ТЕЛО И ХАРАКТЕР'], ['suit', 'КОМБИНЕЗОН']] as const;

export function MirrorPanel() {
  const me = net.self, was = useRef<Look>(me?.look ?? useHero.getState().look), done = useRef(false);
  const [look, set] = useState<Look>(was.current), [tab, setTab] = useState<string>('hair');
  const show = (l: Look) => { const e = net.self; if (e) { net.roster.set(net.id, { ...e, look: l }); net.rosterVersion++; } };
  const change = (p: Partial<Look>) => { const l = { ...look, ...p }; set(l); show(l); };
  useEffect(() => { mirrorUI.full = tab !== 'hair'; }, [tab]);
  useEffect(() => () => { if (!done.current) show(was.current); }, []);   // ушёл, не подтвердив, — как было
  const ok = () => { done.current = true; net.setLook(look); const h = useHero.getState(); h.setLook(look); h.save(); net.closePanel(); };
  return (
    <div className="panel hub mirror">
      <header><b>ЗЕРКАЛО</b><span className="tags">{TABS.map(([t, n]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{n}</button>)}</span></header>
      <div className="edpanel"><LookFields tab={tab} look={look} setLook={change} /></div>
      <footer><button onClick={ok}>ГОТОВО</button><button onClick={() => net.closePanel()}>ОТМЕНА</button><span className="muted"><kbd>Esc</kbd> закрыть</span></footer>
    </div>
  );
}

/** Сами зеркала: рама, стекло с отражением обстановки, лампа и полка */
const frame = new THREE.MeshStandardMaterial({ color: '#6b6f68', metalness: 0.75, roughness: 0.42 }), glass = new THREE.MeshStandardMaterial({ color: '#b9c9cc', metalness: 1, roughness: 0.07, envMapIntensity: 2.2 }), bulb = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffe2a0', emissiveIntensity: 1.6 });
const box = new THREE.BoxGeometry(1, 1, 1);
export function Mirrors() {
  return <>{INTERACT.filter(i => i.mirror).map(i => {
    const hub = i.id === 'mirror_hub'; return (
      <group key={i.id} position={hub ? [i.x, 1.5, -123.1] : [i.x - 0.66, 1.5, i.z]} rotation-y={hub ? Math.PI : Math.PI / 2}>
        <mesh geometry={box} material={frame} scale={[0.66, 0.96, 0.03]} castShadow /><mesh geometry={box} material={glass} scale={[0.58, 0.88, 0.012]} position-z={0.016} />
        <mesh geometry={box} material={frame} scale={[0.6, 0.025, 0.14]} position={[0, -0.52, 0.07]} castShadow /><mesh geometry={box} material={bulb} scale={[0.42, 0.04, 0.05]} position={[0, 0.54, 0.05]} />
      </group>); })}</>;
}
