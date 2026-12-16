// Вход, сопряжение устройств, проверка частных IP и защита от перебора (docs/admin/README.md §4).
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AdminRole, DeviceInfo } from '@db/shared';

interface StoredDevice {
  id: string;
  name: string;
  role: AdminRole;
  tokenHash: string;
  csrf: string;
  createdAt: number;
  lastSeenAt: number;
  lastIp: string;
}

export interface PairCode {
  token: string;
  pin: string;
  role: AdminRole;
  expiresAt: number;
  used: boolean;
}

const PAIR_TTL_MS = 5 * 60_000;
const IP_LOCK_MS = 15 * 60_000;
const MAX_IP_FAILS = 5;
const MAX_GLOBAL_PIN_FAILS = 20;

export function normalizeIp(raw: string | undefined): string {
  return String(raw ?? '').replace(/^::ffff:/, '').trim();
}

/** Разрешены только частные адреса LAN/localhost (или Tailscale 100.64/10 по флагу) */
export function isPrivateIp(raw: string | undefined): boolean {
  if (process.env.ADMIN_ALLOW_PUBLIC === '1') return true;
  const ip = normalizeIp(raw);
  if (!ip) return false;
  if (ip === '::1' || ip === 'localhost') return true;
  if (/^127\./.test(ip)) return true;
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  if (/^169\.254\./.test(ip)) return true;
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (process.env.ADMIN_ALLOW_TAILSCALE === '1') {
    const m100 = /^100\.(\d+)\./.exec(ip);
    if (m100 && Number(m100[1]) >= 64 && Number(m100[1]) <= 127) return true;
  }
  if (/^(fc|fd|fe80)/i.test(ip)) return true;
  return false;
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

function safeEq(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export class AdminAuth {
  private devices: StoredDevice[] = [];
  private pairCodes: PairCode[] = [];
  private ipFails = new Map<string, { count: number; lockUntil: number }>();
  private globalPinFails: number[] = [];
  private pinDisabled = false;
  private file: string;

  constructor(adminDir: string) {
    this.file = join(adminDir, 'devices.json');
    this.load();
  }

  private load() {
    if (!existsSync(this.file)) { this.devices = []; return; }
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8'));
      this.devices = Array.isArray(raw) ? raw : [];
    } catch { this.devices = []; }
  }

  private save() {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.devices, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  createPairCode(role: AdminRole = 'owner'): PairCode {
    this.prunePairs();
    this.pinDisabled = false;
    const code: PairCode = {
      token: randomBytes(16).toString('hex'),
      pin: String(randomInt(0, 1_000_000)).padStart(6, '0'),
      role,
      expiresAt: Date.now() + PAIR_TTL_MS,
      used: false,
    };
    this.pairCodes.push(code);
    return code;
  }

  private prunePairs() {
    const now = Date.now();
    this.pairCodes = this.pairCodes.filter(c => !c.used && c.expiresAt > now);
  }

  pair(codeInput: string, deviceName: string, ip: string): { ok: true; cookieToken: string; csrf: string; device: DeviceInfo } | { ok: false; status: number; message: string } {
    const clean = codeInput.replace(/[\s-]+/g, '').trim();
    const isPin = /^\d{6}$/.test(clean);
    const now = Date.now();
    const nip = normalizeIp(ip);

    if (isPin) {
      if (this.pinDisabled) {
        return { ok: false, status: 429, message: 'Вход по 6 цифрам временно отключён — создайте новый код на ПК хоста или используйте QR.' };
      }
      const st = this.ipFails.get(nip);
      if (st && st.lockUntil > now) {
        const min = Math.ceil((st.lockUntil - now) / 60_000);
        return { ok: false, status: 429, message: `Слишком много неверных кодов. Повторите через ${min} мин.` };
      }
    }

    this.prunePairs();
    const match = this.pairCodes.find(c => (isPin ? safeEq(c.pin, clean) : safeEq(c.token, clean)));
    if (!match) {
      if (isPin) {
        const st = this.ipFails.get(nip) ?? { count: 0, lockUntil: 0 };
        st.count++;
        if (st.count >= MAX_IP_FAILS) { st.lockUntil = now + IP_LOCK_MS; st.count = 0; }
        this.ipFails.set(nip, st);
        this.globalPinFails = this.globalPinFails.filter(t => now - t < IP_LOCK_MS);
        this.globalPinFails.push(now);
        if (this.globalPinFails.length >= MAX_GLOBAL_PIN_FAILS) this.pinDisabled = true;
      }
      return { ok: false, status: 401, message: 'Неверный или истёкший код сопряжения.' };
    }

    match.used = true;
    this.ipFails.delete(nip);

    const cookieToken = randomBytes(32).toString('hex');
    const csrf = randomBytes(16).toString('hex');
    const dev: StoredDevice = {
      id: randomBytes(6).toString('hex'),
      name: (deviceName || 'Устройство').trim().slice(0, 40) || 'Устройство',
      role: match.role,
      tokenHash: sha256(cookieToken),
      csrf,
      createdAt: now,
      lastSeenAt: now,
      lastIp: nip,
    };
    this.devices.push(dev);
    this.save();

    return { ok: true, cookieToken, csrf, device: this.toPublic(dev, true) };
  }

  authenticate(cookieToken: string | null, ip: string): StoredDevice | null {
    if (!cookieToken || !/^[a-f0-9]{64}$/i.test(cookieToken)) return null;
    const h = sha256(cookieToken);
    const dev = this.devices.find(d => safeEq(d.tokenHash, h));
    if (!dev) return null;
    const now = Date.now();
    const nip = normalizeIp(ip);
    if (now - dev.lastSeenAt > 60_000 || dev.lastIp !== nip) {
      dev.lastSeenAt = now;
      dev.lastIp = nip;
      this.save();
    }
    return dev;
  }

  listDevices(currentId?: string): DeviceInfo[] {
    return this.devices.map(d => this.toPublic(d, d.id === currentId));
  }

  revoke(idOrName: string): StoredDevice | null {
    const idx = this.devices.findIndex(d => d.id === idOrName || d.name.toLowerCase() === idOrName.toLowerCase());
    if (idx < 0) return null;
    const [removed] = this.devices.splice(idx, 1);
    this.save();
    return removed;
  }

  private toPublic(d: StoredDevice, current = false): DeviceInfo {
    return { id: d.id, name: d.name, role: d.role, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, lastIp: d.lastIp, ...(current ? { current: true } : {}) };
  }
}
