// Клиент HTTP/RPC и WebSocket для страницы «Админки».
import type {
  AdminUndo, AuditEntry, DeviceInfo, FeedEvent, GameLinkState, LogLine, MapView, PlayerRow, RpcResponse, StatusView,
} from '@db/shared';

let csrfToken = '';

export function setCsrf(t: string) {
  csrfToken = t;
}

export async function getSession(): Promise<{
  authed: boolean;
  device?: { id: string; name: string; role: string };
  csrf?: string;
  game: GameLinkState;
}> {
  const r = await fetch('/api/session', { credentials: 'same-origin' });
  const data = await r.json();
  if (data.csrf) csrfToken = data.csrf;
  return data;
}

export async function pairDevice(code: string, deviceName: string): Promise<{ ok: boolean; error?: string; device?: DeviceInfo; csrf?: string }> {
  const r = await fetch('/api/pair', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, deviceName }),
  });
  const data = await r.json();
  if (data.csrf) csrfToken = data.csrf;
  return data;
}

export async function logout() {
  await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
  csrfToken = '';
}

export async function rpc<T = unknown>(method: string, params: Record<string, unknown> = {}, requestId?: string): Promise<RpcResponse<T>> {
  const rid = requestId ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const r = await fetch('/api/rpc', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Csrf': csrfToken,
      },
      body: JSON.stringify({ method, params, requestId: rid }),
    });
    if (r.status === 401) {
      return { ok: false, error: { code: 'DENIED_ROLE', message: 'Сессия истекла — войдите заново' } };
    }
    return await r.json();
  } catch (e: any) {
    return { ok: false, error: { code: 'GAME_DOWN', message: `Нет связи с админкой: ${e?.message ?? e}` } };
  }
}

export async function fetchDevices(): Promise<DeviceInfo[]> {
  const r = await fetch('/api/devices', { credentials: 'same-origin' });
  const d = await r.json();
  return d.devices ?? [];
}

export async function createDevicePair(): Promise<{ token: string; pin: string; expiresAt: number } | null> {
  const r = await fetch('/api/devices/pair', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-Admin-Csrf': csrfToken },
  });
  const d = await r.json();
  return d.ok ? d : null;
}

export async function revokeDevice(id: string): Promise<boolean> {
  const r = await fetch(`/api/devices/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-Admin-Csrf': csrfToken },
  });
  return r.ok;
}

export async function fetchAudit(n = 200): Promise<AuditEntry[]> {
  const r = await fetch(`/api/audit?n=${n}`, { credentials: 'same-origin' });
  const d = await r.json();
  return d.entries ?? [];
}

export interface StreamHandlers {
  onGame: (g: GameLinkState) => void;
  onStatus: (s: StatusView) => void;
  onPlayers: (p: PlayerRow[]) => void;
  onEvent: (e: FeedEvent) => void;
  onLog: (l: LogLine) => void;
  onMap: (m: MapView) => void;
  onWsState: (open: boolean) => void;
}

export class AdminStream {
  private ws: WebSocket | null = null;
  private stopped = false;
  private topics: string[] = [];
  private lastSeq = 0;
  private timer: number | null = null;

  constructor(private h: StreamHandlers) {}

  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.ws?.close();
    this.ws = null;
  }

  setTopics(topics: string[]) {
    this.topics = topics;
    this.sendSub();
  }

  private sendSub() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ t: 'sub', topics: this.topics, since: this.lastSeq }));
    }
  }

  private connect() {
    if (this.stopped) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      this.h.onWsState(true);
      this.sendSub();
    };

    ws.onmessage = ev => {
      let msg: any;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if (msg.t === 'game') this.h.onGame(msg.d);
      else if (msg.t === 'status') this.h.onStatus(msg.d);
      else if (msg.t === 'players') this.h.onPlayers(msg.d);
      else if (msg.t === 'event') {
        if (msg.d?.seq > this.lastSeq) this.lastSeq = msg.d.seq;
        this.h.onEvent(msg.d);
      } else if (msg.t === 'log') this.h.onLog(msg.d);
      else if (msg.t === 'map') this.h.onMap(msg.d);
    };

    ws.onclose = () => {
      this.h.onWsState(false);
      if (!this.stopped) {
        this.timer = window.setTimeout(() => this.connect(), 2000);
      }
    };
  }
}

export interface ToastState {
  text: string;
  bad?: boolean;
  warnings?: string[];
  undo?: AdminUndo;
}
