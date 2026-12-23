// NPC главы 1: доктор Мирский и Лиза Глухова. Не враги и не игроки — стоят, говорят (E), видны по стадии и выбору отряда.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { HVAT_RANGE, NPCS, SKIN_TONES, type Look } from '@db/shared';
import { net } from './net';
import { moveLips } from './voice';
import { eyesOfNear } from './gaze';
import { useCharacter } from './char/useCharacter';

const LOOKS: Record<string, Look> = {
  doctor: { sex: 'm', skin: SKIN_TONES[1], hair: 'Hair_SimpleParted', hairColor: '#e9e3d6', beard: true, suit: '#e6e3d9', trim: '#8fb3c9', num: '', height: 1.0, build: 0.35, dirt: 0, mood: 'calm', gait: 'tired' },
  hvat: { sex: 'm', skin: SKIN_TONES[2], hair: 'Hair_Buzzed', hairColor: '#3b2416', beard: true, suit: '#2a3340', trim: '#c9a227', num: '01', height: 1.06, build: 1, dirt: 0.2, mood: 'stern' },
  lisa: { sex: 'f', skin: SKIN_TONES[0], hair: 'Hair_Long', hairColor: '#d8b46e', beard: false, suit: '#2d5fb0', trim: '#f2f2f2', num: '67', height: 0.96, build: 0.3, dirt: 0.05, mood: 'worried' },
};
const EXTRA = { bracelet: true, weapon: false };

/** Где стоит Лиза-NPC: в медотсеке до разговора с доктором и если осталась. Ушла с отрядом — она компаньон (Game.tsx → Companion) */
function lisaPos(): [number, number, number] | null {
  const q = net.quest; if (q.done || q.flags.lisa || q.flags.m09_r_council || net.lisa) return null;
  return [166.5, 6.2, Math.PI / 2];
}

export function Npcs() {
  const [, force] = useState(0);
  const v = useRef(0);
  useFrame(() => { if (net.questVersion !== v.current) { v.current = net.questVersion; force(n => n + 1); } });
  const doc = NPCS.find(n => n.id === 'doctor')!, lisa = lisaPos();
  return (
    <>
      <Npc look={LOOKS.doctor} name="Доктор Мирский" pos={[doc.x, 0, doc.z]} yaw={doc.yaw} talk={net.dlg.npc === 'doctor' && !!net.dlg.node} />
      {net.quest.flags.m00 && !net.quest.flags.m00_night && <Npc look={LOOKS.hvat} name="Офицер Хват" pos={[HVAT_RANGE.x, 0, HVAT_RANGE.z]} yaw={HVAT_RANGE.yaw} talk={false} />}
      {lisa && <Npc look={LOOKS.lisa} name="Лиза Глухова" pos={[lisa[0], 0, lisa[1]]} yaw={lisa[2]} talk={net.dlg.npc === 'doctor' && net.dlg.node === 'take'} />}
    </>
  );
}

function Npc({ look, name, pos, yaw, talk }: { look: Look; name: string; pos: [number, number, number]; yaw: number; talk: boolean }) {
  const ch = useCharacter(look, 'idle', EXTRA);
  const g = useRef<THREE.Group>(null!);
  const near = useRef(false);
  const [show, setShow] = useState(false);
  useFrame((_, dt) => {
    if (!ch) return;
    const clip = talk ? 'talk' : 'idle'; if (ch.anim !== clip) ch.play(clip, { fade: 0.3 });
    moveLips(ch.face, name, name.split(' ')[0]); ch.look(eyesOfNear(pos[0], pos[2]));
    ch.update(dt); ch.root.rotation.y = yaw;
    const n = Math.hypot(net.me.x - pos[0], net.me.z - pos[2]) < 9; if (n !== near.current) { near.current = n; setShow(n); }
  });
  const label = useMemo(() => name, [name]);
  return (
    <group ref={g} position={pos}>
      {ch && <primitive object={ch.root} />}
      {show && <Html position={[0, 2.1, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="nametag npc">{label}</div></Html>}
    </group>
  );
}
