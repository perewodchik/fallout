// Общие типы, константы и коды протокола «Админки» (docs/admin/README.md).
export const ADMIN_PORT = 7780;
export const CONTROL_PORT = 7781;

/** Коды закрытия WebSocket-соединения игрока со стороны админки */
export const ADMIN_CLOSE = {
  KICK: 4010,
  BAN: 4011,
  RELOAD: 4012,
  MAINTENANCE: 4013,
} as const;

export type AdminRole = 'owner' | 'helper' | 'viewer';

export type AdminErrorCode =
  | 'NOT_FOUND'
  | 'OFFLINE'
  | 'BUSY'
  | 'INVALID'
  | 'DENIED_ROLE'
  | 'STORY_LOCK'
  | 'CONFLICT_ONLINE'
  | 'GAME_DOWN'
  | 'TIMEOUT'
  | 'NO_SAVE'
  | 'RATE';

export interface AdminError {
  code: AdminErrorCode;
  message: string;
}

export interface AdminUndo {
  method: string;
  params: Record<string, unknown>;
}

export interface AdminResult<T = unknown> {
  summary: string;
  data?: T;
  undo?: AdminUndo;
  warnings?: string[];
}

export type RpcResponse<T = unknown> =
  | { ok: true; result: AdminResult<T> }
  | { ok: false; error: AdminError };

export interface RuntimeConfigView {
  godAll: boolean;
  noEnemies: boolean;
  maintenance: boolean;
  maintenanceText: string;
  clockPaused: boolean;
  clockRate: number;
}

export interface StatusView {
  build: string;
  code: string;
  up: number;
  tps: number;
  tickMaxMs: number;
  memMb: number;
  players: number;
  phones: number;
  enemies: number;
  stage: { chapter: 1 | 2; id: number; title: string; done: boolean };
  clock: { day: number; minutes: number; rate: number; paused: boolean };
  event?: { kind: string; title: string; leftSec: number };
  save: { lastAt: number; lastError?: string; errorCount: number; snapshots: number; bytes: number; disabled: boolean };
  flags: string[];
  runtime: RuntimeConfigView;
  klod?: { on: boolean; present: boolean; mind: string; state?: string; lastReply?: string };
  lisa?: { present: boolean; state: string; hp: number; maxHp: number; x: number; z: number };
  wanted: { id: string; name: string; fine: number }[];
  cars: { id: number; type: string; name: string; hp: number; maxHp: number; driver?: string; x: number; z: number; fire: boolean }[];
}

export interface PlayerRow {
  pid: string;
  heroTag?: string;
  name: string;
  color: string;
  slot: number;
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  baseMaxHp: number;
  ap: number;
  apMax: number;
  state: 'ok' | 'down' | 'dead';
  downLeftSec?: number;
  offlineLeftSec?: number;
  place?: string;
  levelId: number;
  x: number;
  z: number;
  rads: number;
  host: boolean;
  phone: boolean;
  pingMs?: number;
  inCar?: boolean;
  god?: boolean;
  frozen?: boolean;
  carrying?: boolean;
  carried?: boolean;
  weapon?: string;
  ammo?: number;
  caps: number;
}

export interface PlayerDetail extends PlayerRow {
  nextLevelXp: number;
  prevLevelXp: number;
  weight: number;
  carryLimit: number;
  inv: Record<string, number>;
  mags: Record<string, number>;
  prog: {
    skills: Record<string, number>;
    perks: string[];
    freeSkillPoints: number;
    freePerks: number;
  };
  stats: { kills: number; revives: number; downs: number };
  suit?: { id: string; kind: string; hp: number; cell: number };
  canUndoTp: boolean;
}

export type FeedKind =
  | 'join'
  | 'leave'
  | 'link'
  | 'down'
  | 'up'
  | 'dead'
  | 'respawn'
  | 'level'
  | 'perk'
  | 'got'
  | 'stage'
  | 'event'
  | 'save'
  | 'saveError'
  | 'admin'
  | 'warn';

export interface FeedEvent {
  seq: number;
  at: number;
  kind: FeedKind;
  text: string;
  pid?: string;
  by?: string;
}

export interface LogLine {
  seq: number;
  at: number;
  level: 'log' | 'warn' | 'error';
  text: string;
}

export interface AuditEntry {
  at: number;
  device: string;
  role: AdminRole;
  method: string;
  params: Record<string, unknown>;
  ok: boolean;
  summary: string;
  ms: number;
}

export type SnapshotKind = 'manual' | 'auto-hour' | 'auto-start' | 'before-load' | 'before-new' | 'before-flags';

export interface SnapshotHeroSummary {
  heroTag: string;
  name: string;
  level: number;
  caps: number;
}

export interface SnapshotMeta {
  id: string;
  label: string;
  kind: SnapshotKind;
  at: number;
  by: string;
  saveVersion: number;
  stage: number;
  stageTitle: string;
  chapter: 1 | 2;
  worldDay: number;
  worldTime: number;
  heroes: SnapshotHeroSummary[];
  bytes: number;
}

export interface SnapshotDiff {
  snapshot: SnapshotMeta;
  currentStage: { id: number; title: string; chapter: 1 | 2 };
  heroes: {
    heroTag: string;
    name: string;
    wasLevel: number;
    toLevel: number;
    wasCaps: number;
    toCaps: number;
    onlyInCurrent?: boolean;
  }[];
}

export interface MapView {
  level: number;
  bounds: [number, number, number, number];
  players: { pid: string; name: string; x: number; z: number; yaw: number; color: string; state: 'ok' | 'down' | 'dead'; offline?: boolean }[];
  enemies: { id: number; x: number; z: number; kind: string; ally?: boolean }[];
  cars: { id: number; name: string; x: number; z: number; driver?: string }[];
  pals: { id: 'lisa' | 'klod'; name: string; x: number; z: number; state: 'ok' | 'down' | 'dead' }[];
  event?: { x: number; z: number; kind: string; title: string };
}

export interface BanEntry {
  id: string;
  heroTag?: string;
  heroHash?: string;
  ip?: string;
  name?: string;
  reason: string;
  by: string;
  at: number;
  until?: number;
}

export interface FlagEntry {
  scope: 'mission' | 'legends' | 'vaults';
  key: string;
  value: boolean | number | string;
}

export interface GameLinkState {
  state: 'up' | 'down' | 'sleep' | 'reloading';
  reason?: string;
}

export interface DeviceInfo {
  id: string;
  name: string;
  role: AdminRole;
  createdAt: number;
  lastSeenAt: number;
  lastIp: string;
  current?: boolean;
}
