// Россыпь одинаковых моделей с детализацией по расстоянию (geoDetail.LodInstances): раскладка по ступеням — четыре раза в секунду от игрока
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { net } from './net';
import type { LodInstances } from './geoDetail';

/** userData.lods — для проверки мира (tools/world-check): она ставит все копии на ближнюю ступень */
export function Lods({ lods }: { lods: LodInstances[] }) {
  const g = useMemo(() => { const q = new THREE.Group(); for (const l of lods) { l.group.traverse(o => { o.raycast = () => {}; }); q.add(l.group); } q.userData.lods = lods; return q; }, [lods]), t = useRef(0);
  useFrame((_, dt) => { if ((t.current -= dt) > 0) return; t.current = 0.25; for (const l of lods) l.update(net.me.x, net.me.z); });
  return <primitive object={g} />;
}
