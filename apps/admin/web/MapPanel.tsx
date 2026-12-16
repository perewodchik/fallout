// Карта сверху (SVG): игроки с окантовкой и стрелкой взгляда, враги, машины, Лиза/Клод, места, клик для телепорта.
import { PLACES, type MapView } from '@db/shared';

const LEVELS: { id: number; label: string }[] = [
  { id: 4, label: 'Пустошь' },
  { id: 1, label: 'Уб.67 (1)' },
  { id: 2, label: 'Уб.67 (2)' },
  { id: 3, label: 'Уб.67 (3)' },
  { id: 6, label: 'Уб.156' },
  { id: 7, label: 'Уб.189' },
  { id: 8, label: 'Уб.163' },
  { id: 10, label: 'Уб.174' },
];

interface Props {
  level: number;
  onLevel: (lv: number) => void;
  map: MapView | null;
  selectedPid?: string | null;
  onSelectPlayer?: (pid: string) => void;
  onTeleportPoint?: (x: number, z: number) => void;
}

export function MapPanel({ level, onLevel, map, selectedPid, onSelectPlayer, onTeleportPoint }: Props) {
  const [minX, minZ, maxX, maxZ] = map?.bounds ?? [-650, -650, 650, 650];
  const w = maxX - minX;
  const h = maxZ - minZ;

  const toSvg = (x: number, z: number) => ({
    sx: ((x - minX) / w) * 600,
    sy: ((z - minZ) / h) * 600,
  });

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onTeleportPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = minX + nx * w;
    const wz = minZ + ny * h;
    onTeleportPoint(Math.round(wx), Math.round(wz));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
      <div className="chips">
        {LEVELS.map(l => (
          <button key={l.id} type="button" className={`chip ${level === l.id ? 'on' : ''}`} onClick={() => onLevel(l.id)}>
            {l.label}
          </button>
        ))}
      </div>
      <div className="mapwrap">
        <svg viewBox="0 0 600 600" onClick={handleClick}>
          {/* Сетка */}
          {[100, 200, 300, 400, 500].map(g => (
            <g key={g} stroke="rgba(var(--p-rgb), 0.12)" strokeWidth="1">
              <line x1={g} y1={0} x2={g} y2={600} />
              <line x1={0} y1={g} x2={600} y2={g} />
            </g>
          ))}

          {/* Места Пустоши */}
          {level === 4 && PLACES.map(pl => {
            const { sx, sy } = toSvg(pl.x, pl.z);
            if (sx < 0 || sx > 600 || sy < 0 || sy > 600) return null;
            return (
              <g key={pl.id}>
                <circle cx={sx} cy={sy} r={3} fill="none" stroke="rgba(var(--p-rgb), 0.45)" strokeWidth="1" />
                <text x={sx + 5} y={sy + 3} fontSize="9" fill="rgba(var(--p-rgb), 0.55)">{pl.name}</text>
              </g>
            );
          })}

          {/* Событие пустоши */}
          {map?.event && (() => {
            const { sx, sy } = toSvg(map.event.x, map.event.z);
            return (
              <g>
                <circle cx={sx} cy={sy} r={10} fill="none" stroke="var(--p)" strokeDasharray="3 2" strokeWidth="1.5" />
                <text x={sx + 12} y={sy + 3} fontSize="10" fill="var(--p)">{map.event.title}</text>
              </g>
            );
          })()}

          {/* Машины */}
          {map?.cars.map(c => {
            const { sx, sy } = toSvg(c.x, c.z);
            return (
              <g key={c.id}>
                <rect x={sx - 4} y={sy - 3} width={8} height={6} fill="none" stroke="var(--p)" strokeWidth="1.2" />
              </g>
            );
          })}

          {/* Враги */}
          {map?.enemies.map(en => {
            const { sx, sy } = toSvg(en.x, en.z);
            return (
              <circle key={en.id} cx={sx} cy={sy} r={2.6} fill={en.ally ? 'var(--p)' : 'var(--bad)'} opacity={0.85} />
            );
          })}

          {/* Компаньоны */}
          {map?.pals.map(pal => {
            const { sx, sy } = toSvg(pal.x, pal.z);
            return (
              <g key={pal.id}>
                <rect x={sx - 4} y={sy - 4} width={8} height={8} fill={pal.state === 'ok' ? 'var(--p)' : 'var(--bad)'} />
                <text x={sx + 6} y={sy + 3} fontSize="10" fill="var(--tx)">{pal.name}</text>
              </g>
            );
          })}

          {/* Игроки */}
          {map?.players.map(p => {
            const { sx, sy } = toSvg(p.x, p.z);
            const dx = -Math.sin(p.yaw) * 12;
            const dy = -Math.cos(p.yaw) * 12;
            const sel = p.pid === selectedPid;
            return (
              <g
                key={p.pid}
                style={{ cursor: 'pointer' }}
                onClick={e => { e.stopPropagation(); onSelectPlayer?.(p.pid); }}
              >
                <line x1={sx} y1={sy} x2={sx + dx} y2={sy + dy} stroke={p.color} strokeWidth="2" />
                <circle
                  cx={sx}
                  cy={sy}
                  r={sel ? 7 : 5}
                  fill={p.state === 'ok' ? p.color : 'var(--bad)'}
                  stroke={sel ? '#ffffff' : 'var(--ink)'}
                  strokeWidth={sel ? 2 : 1}
                />
                <text x={sx + 8} y={sy + 4} fontSize="11" fontWeight="700" fill="var(--tx)">
                  {p.name}{p.offline ? ' (нет связи)' : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mut" style={{ fontSize: 11 }}>
        Игроки: {map?.players.length ?? 0} · Враги: {map?.enemies.length ?? 0} · Машины: {map?.cars.length ?? 0}
        {onTeleportPoint && selectedPid ? ' · Клик по карте — телепорт выбранного игрока' : ''}
      </div>
    </div>
  );
}
