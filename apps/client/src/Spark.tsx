// Звезда Клода: лучи вырастают и гаснут по кругу, рывками — как значок раздумья в терминале. Горит над ладонями, когда он думает дома,
// и над головой, когда он думает в отряде.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const CORAL = '#ff8a5c';
const rayGeo = new THREE.CapsuleGeometry(0.1, 0.8, 3, 6).translate(0, 0.62, 0), qa = new THREE.Quaternion(), noRay = () => {};
export function Spark({ size = 0.2, on }: { size?: number; on?: () => boolean }) {
  const g = useRef<THREE.Group>(null!), mat = useMemo(() => new THREE.MeshBasicMaterial({ color: CORAL, toneMapped: false }), []), k = useRef(0);
  useFrame(({ clock, camera }, dt) => {
    k.current = THREE.MathUtils.damp(k.current, !on || on() ? 1 : 0, 6, dt); g.current.visible = k.current > 0.02; if (!g.current.visible) return;
    const t = Math.floor(clock.elapsedTime * 12) / 12; g.current.parent!.getWorldQuaternion(qa).invert(); g.current.quaternion.copy(qa.multiply(camera.quaternion)); g.current.scale.setScalar(size * k.current * (1 + Math.sin(t * 3) * 0.08));
    g.current.children.forEach((c, i) => { c.rotation.z = i / 10 * Math.PI * 2 + t * 0.7; c.scale.set(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 2.3 + i * 1.9)), 1); });
  });
  return <group ref={g}>{Array.from({ length: 10 }, (_, i) => <mesh key={i} geometry={rayGeo} material={mat} raycast={noRay} />)}</group>;
}
