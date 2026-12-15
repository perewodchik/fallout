// Браслеты «Пульс-3», которые ждут хозяев на столах в жилых комнатах: светящийся экран, дужка, подставка. Надели — со стола исчез.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROOM_PIPS, levelAt } from '@db/shared';
import { net } from './net';
import { mySlot } from './MissionHud';

const screenTex = () => {
  const c = document.createElement('canvas'); c.width = 160; c.height = 112; const g = c.getContext('2d')!;
  g.fillStyle = '#03140c'; g.fillRect(0, 0, 160, 112); g.strokeStyle = g.fillStyle = '#35ff8a'; g.lineWidth = 4; g.beginPath(); g.moveTo(8, 62); g.lineTo(46, 62); g.lineTo(58, 34); g.lineTo(76, 88); g.lineTo(90, 52); g.lineTo(98, 62); g.lineTo(152, 62); g.stroke();
  g.font = '700 20px Iosevka, monospace'; g.fillText('НАДЕНЬ МЕНЯ', 14, 24); for (let y = 0; y < 112; y += 4) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y, 160, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
/** Свет — не предмет: лучи камеры и пуль проходят насквозь */
const noRay = () => {};
/** Свечение своего браслета: столб (к верху тает), ореол, расходящееся кольцо */
function glowMats() {
  const tex = (draw: (g: CanvasRenderingContext2D) => void, w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); return new THREE.CanvasTexture(c); };
  const beam = tex(g => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, '#000'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(0, 0, 4, 128); }, 4, 128);
  const halo = tex(g => { const l = g.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, '#fff'); l.addColorStop(0.25, '#666'); l.addColorStop(0.6, '#161616'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(0, 0, 128, 128); }, 128, 128);
  const add = { color: '#35ff8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false } as const;
  return { beam: new THREE.MeshBasicMaterial({ ...add, map: beam, side: THREE.DoubleSide }), halo: new THREE.SpriteMaterial({ ...add, map: halo }), ring: new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide }) };
}
export function RoomPips() {
  const P = useMemo(() => {
    const metal = new THREE.MeshStandardMaterial({ color: '#5b5e54', metalness: 0.75, roughness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: '#23251f', metalness: 0.4, roughness: 0.6 }), tex = screenTex();
    return { metal, dark, ...glowMats(), knob: new THREE.MeshStandardMaterial({ color: '#c9772c', metalness: 0.5, roughness: 0.45 }), scr: new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.3 }),
      body: new RoundedBoxGeometry(0.2, 0.06, 0.14, 4, 0.014), base: new RoundedBoxGeometry(0.17, 0.02, 0.15, 3, 0.008), cuff: new THREE.TorusGeometry(0.062, 0.013, 10, 28), face: new THREE.PlaneGeometry(0.128, 0.09), kn: new THREE.CylinderGeometry(0.012, 0.012, 0.016, 16) };
  }, []);
  const glow = useRef<THREE.Group>(null!), ringRef = useRef<THREE.Mesh>(null!), refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const b = (i: number) => ROOM_PIPS[i].slot, here = levelAt(net.me.x) === 2, me = mySlot(), all = [...net.roster.values()];
    refs.current.forEach((g, i) => { if (g) g.visible = here && (b(i) === me ? !net.hasPip : all.some(r => r.slot === b(i) && !r.pip)); });   // лежит только у тех, кто в отряде и ещё не надел
    // свой браслет светится и пульсирует, над ним столб света — видно от двери; вплотную столб гаснет
    const own = ROOM_PIPS.find(p => p.slot === me)!, d = Math.hypot(own.x - net.me.x, own.z - net.me.z), on = here && !net.hasPip, beat = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3);
    glow.current.visible = on; if (on) { glow.current.position.set(own.x, own.y, own.z); P.beam.opacity = 0.34 * THREE.MathUtils.smoothstep(d, 0.8, 3) * (0.7 + 0.3 * beat); P.halo.opacity = 0.22 + 0.2 * beat; P.ring.opacity = 0.9 * (1 - (clock.elapsedTime * 0.7) % 1); ringRef.current.scale.setScalar(0.6 + ((clock.elapsedTime * 0.7) % 1) * 1.5); }
    P.scr.emissiveIntensity = 1.5 + Math.sin(clock.elapsedTime * 3) * 0.5;
  });
  return <>
    <group ref={glow} visible={false}>
      <mesh position-y={0.85} raycast={noRay}><cylinderGeometry args={[0.16, 0.1, 1.5, 24, 1, true]} /><primitive object={P.beam} attach="material" /></mesh>
      <sprite position-y={0.15} scale={0.95} raycast={noRay}><primitive object={P.halo} attach="material" /></sprite>
      <mesh ref={ringRef} raycast={noRay} position-y={0.012} rotation-x={-Math.PI / 2}><ringGeometry args={[0.17, 0.19, 48]} /><primitive object={P.ring} attach="material" /></mesh>
    </group>
    {ROOM_PIPS.map((b, i) => (
    <group key={b.id} ref={g => { refs.current[i] = g; }} position={[b.x, b.y, b.z]} rotation-y={Math.PI - 0.25} scale={1.25}>
      <mesh geometry={P.base} material={P.dark} position-y={0.01} receiveShadow />
      {[-0.055, 0.055].map(x => <mesh key={x} geometry={P.cuff} material={P.metal} position={[x, 0.085, -0.005]} rotation-y={Math.PI / 2} castShadow />)}
      <group position={[0, 0.15, 0.012]} rotation-x={0.6}><mesh geometry={P.body} material={P.metal} castShadow /><mesh geometry={P.face} material={P.scr} position={[-0.022, 0.0315, 0]} rotation-x={-Math.PI / 2} />{[-0.035, 0, 0.035].map(z => <mesh key={z} geometry={P.kn} material={P.knob} position={[0.072, 0.037, z]} />)}</group>
    </group>))}</>;
}
