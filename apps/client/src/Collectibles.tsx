// 3D-отображение физических находок в мире и осмотр «Стены трофеев» / «Доски позора» на базе «Атом-Ойл».
// Материалы — только из библиотеки стиля (style/materials.ts), цвета — только из палитры (style/palette.ts).
import { kb } from './input';
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BASE_SHAME_BOARD, BASE_TROPHY_WALL, COLLECTION_BY_ID, COLLECTION_SETS, PS,
  WORLD_COLLECTIBLES, floorAt, isCollectionSetComplete, levelAt,
  type CollectionItemDef, type CollectibleVisual,
} from '@db/shared';
import { net, flagOn } from './net';
import { myProfile } from './prog';
import { chosen, source } from './target';
import { PAL } from './style/palette';
import { basicMat, stdMat } from './style/materials';

const PICKUP_VIEW_DIST = 3.2;
const SHOW_RADIUS = 65;

/** Проверить, найдена ли уже эта коллекционная вещь бандой */
export function isFoundCollectible(it: CollectionItemDef): boolean {
  return !!net.achievements?.world.collections?.[it.setId]?.[it.id];
}

/** Виден ли клад Пятаков (урок в «Школе Пятаков», ВОС >= 7 или игрок стоит вплотную) */
function pyatakiVisible(it: CollectionItemDef, dist: number): boolean {
  if (it.setId !== 'pyataki') return true;
  if (dist < 3.5) return true;
  if (flagOn('pyataki_lesson') || flagOn('pyataki_pickpocket_done')) return true;
  return (myProfile().stats['ВОС'] ?? 0) >= (it.needPer ?? 7);
}

/** Ближайшая ненайденная физическая находка для подсказки [E] */
export const nearCollectible = () => chosen<CollectionItemDef>('col');
source('col', () => { const c = closestCollectible(); return c?.at ? [{ x: c.at.x, z: c.at.z, d: Math.hypot(c.at.x - net.me.x, c.at.z - net.me.z), v: c }] : []; });
function closestCollectible(): CollectionItemDef | null {
  if (net.vitals.state !== PS.Ok || net.vitals.carrying) return null;
  const lv = levelAt(net.me.x);
  let best: CollectionItemDef | null = null, bd = PICKUP_VIEW_DIST;
  for (const it of WORLD_COLLECTIBLES) {
    if (!it.at || isFoundCollectible(it) || levelAt(it.at.x) !== lv) continue;
    const d = Math.hypot(net.me.x - it.at.x, net.me.z - it.at.z);
    if (d > bd) continue;
    const y = floorAt(it.at.x, it.at.z) + it.at.yOff;
    if (Math.abs(net.me.y - y) > 2.2) continue;
    if (!pyatakiVisible(it, d)) continue;
    bd = d; best = it;
  }
  return best;
}

/** Ближайший стенд на базе «Атом-Ойл»: Стена трофеев или Доска позора */
interface BoardView { kind: 'trophies' | 'shame'; name: string }
export const nearBaseBoard = () => chosen<BoardView>('board');
source('board', () => { const b = closestBoard(), at = b?.kind === 'trophies' ? BASE_TROPHY_WALL : BASE_SHAME_BOARD; return b ? [{ x: at.x, z: at.z, d: Math.hypot(at.x - net.me.x, at.z - net.me.z), v: b }] : []; });
function closestBoard(): BoardView | null {
  if (net.vitals.state !== PS.Ok || levelAt(net.me.x) !== 4) return null;
  const dt = Math.hypot(net.me.x - BASE_TROPHY_WALL.x, net.me.z - BASE_TROPHY_WALL.z);
  const ds = Math.hypot(net.me.x - BASE_SHAME_BOARD.x, net.me.z - BASE_SHAME_BOARD.z);
  if (dt <= BASE_TROPHY_WALL.r && dt <= ds) return { kind: 'trophies', name: BASE_TROPHY_WALL.name };
  if (ds <= BASE_SHAME_BOARD.r) return { kind: 'shame', name: BASE_SHAME_BOARD.name };
  return null;
}

const MATS_CACHE: Partial<Record<CollectibleVisual | 'glow' | 'chalk' | 'dark' | 'accent', THREE.Material>> = {};
function getMat(k: CollectibleVisual | 'glow' | 'chalk' | 'dark' | 'accent'): THREE.Material {
  if (MATS_CACHE[k]) return MATS_CACHE[k]!;
  let m: THREE.Material;
  if (k === 'postcard') m = stdMat({ color: PAL.cream, roughness: 0.72, metalness: 0.05, emissive: PAL.amber, emissiveIntensity: 0.25 });
  else if (k === 'badge') m = stdMat({ color: PAL.vaultYellow, roughness: 0.32, metalness: 0.75, emissive: PAL.amber, emissiveIntensity: 0.35 });
  else if (k === 'punchtape') m = stdMat({ color: PAL.teal, roughness: 0.65, metalness: 0.15, emissive: PAL.neonTeal, emissiveIntensity: 0.3 });
  else if (k === 'stash') m = stdMat({ color: PAL.wood, roughness: 0.82, metalness: 0.1, emissive: PAL.amber, emissiveIntensity: 0.22 });
  else if (k === 'seedpack') m = stdMat({ color: PAL.lawn, roughness: 0.5, metalness: 0.35, emissive: PAL.radGreen, emissiveIntensity: 0.25 });
  else if (k === 'plate') m = stdMat({ color: PAL.mustard, roughness: 0.45, metalness: 0.6, emissive: PAL.amber, emissiveIntensity: 0.2 });
  else if (k === 'card') m = stdMat({ color: PAL.cream, roughness: 0.65, metalness: 0.08, emissive: PAL.coral, emissiveIntensity: 0.28 });
  else if (k === 'chalk') m = basicMat({ color: PAL.cream, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
  else if (k === 'dark') m = stdMat({ color: PAL.rustDark, roughness: 0.85, metalness: 0.2 });
  else if (k === 'accent') m = stdMat({ color: PAL.coral, roughness: 0.5, metalness: 0.2 });
  else m = basicMat({ color: PAL.vaultYellow, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  MATS_CACHE[k] = m;
  return m;
}

/** 3D-значок отдельной находки: стоит на опоре (y = floorAt + yOff), с мягким пульсирующим кольцом подсветки */
function CollectibleMesh({ item }: { item: CollectionItemDef }) {
  const ring = useRef<THREE.Mesh>(null!);
  const pos = useMemo<[number, number, number]>(() => {
    const { x, z, yOff } = item.at!;
    return [x, floorAt(x, z) + yOff, z];
  }, [item]);

  useFrame(({ clock }) => {
    if (!ring.current) return;
    const s = 0.92 + 0.12 * Math.sin(clock.elapsedTime * 3.2 + pos[0]);
    ring.current.scale.set(s, s, 1);
  });

  const v = item.visual;
  const mainMat = getMat(v);
  const darkMat = getMat('dark');
  const glowMat = getMat('glow');

  return (
    <group position={pos}>
      {/* Контактное кольцо подсветки на опоре (зазор 1.5 см — без мерцания) */}
      <mesh ref={ring} position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} material={glowMat}>
        <ringGeometry args={[0.16, 0.21, 18]} />
      </mesh>
      {v === 'postcard' && (
        <group rotation-y={0.35}>
          <mesh position={[0, 0.014, 0]} material={mainMat} castShadow><boxGeometry args={[0.24, 0.012, 0.16]} /></mesh>
          <mesh position={[0, 0.022, 0]} material={getMat('accent')}><boxGeometry args={[0.18, 0.004, 0.1]} /></mesh>
        </group>
      )}
      {v === 'badge' && (
        <group>
          <mesh position={[0, 0.04, 0]} material={darkMat} castShadow><boxGeometry args={[0.16, 0.06, 0.16]} /></mesh>
          <mesh position={[0, 0.08, 0]} material={mainMat} castShadow><cylinderGeometry args={[0.065, 0.065, 0.022, 16]} /></mesh>
        </group>
      )}
      {v === 'punchtape' && (
        <group rotation-y={0.5}>
          <mesh position={[0, 0.045, 0]} material={mainMat} castShadow><cylinderGeometry args={[0.11, 0.11, 0.07, 16]} /></mesh>
          <mesh position={[0, 0.046, 0]} material={darkMat}><cylinderGeometry args={[0.04, 0.04, 0.076, 12]} /></mesh>
        </group>
      )}
      {v === 'stash' && (
        <group>
          <mesh position={[0, 0.07, 0]} material={mainMat} castShadow><boxGeometry args={[0.28, 0.14, 0.2]} /></mesh>
          {/* Меловой знак Пятаков: круг с точкой */}
          <mesh position={[0, 0.018, 0.22]} rotation-x={-Math.PI / 2} material={getMat('chalk')}>
            <ringGeometry args={[0.1, 0.13, 16]} />
          </mesh>
          <mesh position={[0, 0.019, 0.22]} rotation-x={-Math.PI / 2} material={getMat('chalk')}>
            <circleGeometry args={[0.03, 10]} />
          </mesh>
        </group>
      )}
      {v === 'seedpack' && (
        <group rotation-y={0.2}>
          <mesh position={[0, 0.035, 0]} material={mainMat} castShadow><boxGeometry args={[0.18, 0.05, 0.24]} /></mesh>
          <mesh position={[0, 0.064, 0]} material={getMat('postcard')}><boxGeometry args={[0.13, 0.008, 0.14]} /></mesh>
        </group>
      )}
      {v === 'plate' && (
        <group rotation-y={0.4}>
          <mesh position={[0, 0.025, 0]} material={mainMat} castShadow><boxGeometry args={[0.42, 0.022, 0.16]} /></mesh>
          <mesh position={[0, 0.039, 0]} material={darkMat}><boxGeometry args={[0.34, 0.006, 0.08]} /></mesh>
        </group>
      )}
      {v === 'card' && (
        <group rotation-y={-0.3}>
          <mesh position={[0, 0.015, 0]} material={mainMat} castShadow><boxGeometry args={[0.14, 0.012, 0.2]} /></mesh>
          <mesh position={[0, 0.023, 0]} material={getMat('accent')}><boxGeometry args={[0.06, 0.005, 0.08]} /></mesh>
        </group>
      )}
    </group>
  );
}

/** Слой физических находок: рисует только ненайденные предметы текущего уровня в радиусе 65 м */
export function Collectibles() {
  const [visible, setVisible] = useState<CollectionItemDef[]>([]);
  const tickRef = useRef({ t: 0, ver: -1, key: '' });

  useFrame((_, dt) => {
    const st = tickRef.current;
    st.t += dt;
    if (st.t < 0.35 && st.ver === net.achievementsVersion) return;
    st.t = 0;
    st.ver = net.achievementsVersion;
    const lv = levelAt(net.me.x);
    const list: CollectionItemDef[] = [];
    for (const it of WORLD_COLLECTIBLES) {
      if (!it.at || levelAt(it.at.x) !== lv || isFoundCollectible(it)) continue;
      const d = Math.hypot(net.me.x - it.at.x, net.me.z - it.at.z);
      if (d > SHOW_RADIUS) continue;
      if (!pyatakiVisible(it, d)) continue;
      list.push(it);
    }
    const key = list.map(x => x.id).join(',');
    if (key !== st.key) { st.key = key; setVisible(list); }
  });

  return <group name="collectibles">{visible.map(it => <CollectibleMesh key={it.id} item={it} />)}</group>;
}

/** Ретро-окно осмотра «Стены трофеев» и стенгазеты «Доска позора» на базе «Атом-Ойл» */
export function BaseBoardModal() {
  const panel = net.panel;
  if (!panel || (panel.kind !== 'trophies' && panel.kind !== 'shame')) return null;
  const ach = net.achievements;
  const trophies = ach?.trophies ?? [];
  const leaders = ach?.shameLeaders ?? [];
  const cols = ach?.world.collections ?? {};

  return (
    <div className="panel hub board-modal">
      <header>
        {panel.kind === 'trophies' ? 'СТЕНА ТРОФЕЕВ · БАЗА «АТОМ-ОЙЛ»' : 'СТЕНГАЗЕТА «ДОСКА ПОЗОРА»'}
        <span className="tag warn">{panel.kind === 'trophies' ? `${trophies.length} ТРОФЕЕВ` : `${leaders.length} ГЕРОЕВ`}</span>
      </header>
      <div className="hublist">
        {panel.kind === 'trophies' ? (
          <>
            <p className="muted">Трофеи полных наборов находок и особых заслуг банды встают на полки сами.</p>
            {COLLECTION_SETS.map(s => {
              const found = Object.keys(cols[s.id] ?? {}).length;
              const done = isCollectionSetComplete(s.id, cols);
              return (
                <div key={s.id} className={`hrow2${done ? ' board-done' : ''}`}>
                  <span>
                    <b>{done ? '★ ' : '· '}{s.trophy.name}</b>
                    <br /><em>{s.name} ({found}/{s.items.length}) — {s.trophy.desc}</em>
                  </span>
                  <b>{done ? 'НА ПОЛКЕ' : `${found}/${s.items.length}`}</b>
                </div>
              );
            })}
            {trophies.filter(t => !COLLECTION_SETS.some(s => s.trophy.name === t)).map(t => (
              <div key={t} className="hrow2 board-done">
                <span><b>★ {t}</b><br /><em>Трофей заслуги банды</em></span>
                <b>НА ПОЛКЕ</b>
              </div>
            ))}
          </>
        ) : (
          <>
            <p className="muted">Сюда попадают те, кто прославился шуточными подвигами. Чем больше титулов — тем выше строка.</p>
            {leaders.length === 0 ? (
              <p>Стенгазета пока пустая. Никто ещё не подорвался на своей гранате и не проиграл все крышки за ночь.</p>
            ) : (
              leaders.map((l, idx) => (
                <div key={l.heroId} className="hrow2 board-shame">
                  <span>
                    <b>#{idx + 1} · {l.name}</b>
                    <br /><em>Титулы позора: {l.titles.map(t => `«${t}»`).join(', ')}</em>
                  </span>
                  <b>{l.count}</b>
                </div>
              ))
            )}
          </>
        )}
      </div>
      <footer>
        <button onClick={() => net.closePanel()}>ЗАКРЫТЬ</button>
        <span className="muted">Находки и заслуги также видны в браслете «Пульс-3» ({kb('Tab')})</span>
      </footer>
    </div>
  );
}
