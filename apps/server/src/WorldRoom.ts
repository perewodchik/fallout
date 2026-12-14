// Авторитетная комната мира: принимает вводы, считает движение, рассылает снимки. См. docs/03-networking.md
import { Room, type Client } from 'colyseus';
import { MAX_PLAYERS, SERVER_HZ, SNAP_HZ, MAX_INPUTS_PER_TICK, INPUT_DT, TRIM_COLORS, step, spawnState, sanitize, animOf, sanitizeLook, validateProfile, randomProfile,
  type PState, type Input, type MsgSnap, type MsgHello, type MsgRoster, type Look, type Profile } from '@db/shared';

interface Player { id: string; name: string; color: string; slot: number; s: PState; queue: Input[]; ack: number; crouch: boolean; look: Look; profile: Profile; level: number }
const LAG = Number(process.env.LAG_MS || 0);   // искусственный пинг (RTT) для проверки сетевого кода: по LAG/2 в каждую сторону
const later = (fn: () => void) => (LAG ? setTimeout(fn, LAG / 2) : fn());

export class WorldRoom extends Room {
  maxClients = MAX_PLAYERS;
  players = new Map<string, Player>();
  tick = 0;
  snapAcc = 0;
  static urls: string[] = [];
  static code = String(1000 + Math.floor(Math.random() * 9000));

  onCreate() {
    this.setPatchRate(null);                       // состояние шлём своими снимками, без схемы Colyseus
    this.onMessage('in', (client: Client, msg: any) => later(() => {
      const p = this.players.get(client.sessionId); if (!p || !Array.isArray(msg?.inputs)) return;
      for (const raw of msg.inputs.slice(0, 30)) { const i = sanitize(raw); if (i && i.seq > p.ack && !p.queue.some(q => q.seq === i.seq)) p.queue.push(i); }
      p.queue.sort((a, b) => a.seq - b.seq); if (p.queue.length > 60) p.queue.splice(0, p.queue.length - 60);
    }));
    this.onMessage('ping', (client: Client, msg: any) => later(() => { const st = Date.now(); later(() => client.send('pong', { t: msg?.t, st })); }));   // туда и обратно — по LAG/2
    this.setSimulationInterval(() => this.update(), 1000 / SERVER_HZ);
  }

  onJoin(client: Client, options: any) {
    const used = new Set([...this.players.values()].map(p => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const name = String(options?.name || '').replace(/\s+/g, ' ').trim().slice(0, 20) || `Житель ${slot + 1}`;
    const look = sanitizeLook(options?.look);
    // окантовка = цвет игрока; если такой уже занят — первый свободный (и сообщаем, чтобы не было путаницы на компасе)
    let note = '';
    const taken = new Set([...this.players.values()].map(p => p.color));
    if (taken.has(look.trim)) { const was = look.trim; look.trim = TRIM_COLORS.find(c => !taken.has(c))!; note = `${name}: окантовка ${was} занята — выдана ${look.trim}`; }
    // неверный ПРОФИЛЬ (подделка или старая версия клиента) — не отказываем во входе, выдаём случайный корректный
    const profile = validateProfile(options?.profile) ?? randomProfile();
    const p: Player = { id: client.sessionId, name, color: look.trim, slot, s: spawnState(slot), queue: [], ack: -1, crouch: false, look, profile, level: 1 };
    this.players.set(client.sessionId, p);
    const hello: MsgHello = { id: client.sessionId, urls: WorldRoom.urls, code: WorldRoom.code };
    client.send('hello', hello);
    this.sendRoster(note);
    console.log(`[мир] вошёл ${name} (${client.sessionId}), игроков: ${this.players.size}`);
  }

  onLeave(client: Client) {
    const p = this.players.get(client.sessionId); this.players.delete(client.sessionId); this.sendRoster();
    console.log(`[мир] вышел ${p?.name ?? client.sessionId}, игроков: ${this.players.size}`);
  }

  sendRoster(note = '') {
    const msg: MsgRoster = { players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, look: p.look, level: p.level })), ...(note ? { note } : {}) };
    this.broadcast('roster', msg);
  }

  update() {
    this.tick++;
    // каждый тик сервера (1/30 с) — до MAX_INPUTS_PER_TICK вводов по 1/60 с: нормальный клиент присылает ~2
    for (const p of this.players.values()) {
      for (let n = 0; n < MAX_INPUTS_PER_TICK && p.queue.length; n++) { const i = p.queue.shift()!; p.s = step(p.s, i, INPUT_DT); p.ack = i.seq; p.crouch = i.crouch; }
    }
    this.snapAcc += SNAP_HZ; if (this.snapAcc < SERVER_HZ) return; this.snapAcc -= SERVER_HZ;   // ровно SNAP_HZ снимков в секунду
    const snap: MsgSnap = { t: this.tick, acks: {}, p: [] };
    for (const p of this.players.values()) {
      snap.acks[p.id] = p.ack;
      snap.p.push([p.id, r3(p.s.x), r3(p.s.y), r3(p.s.z), r3(p.s.yaw), animOf(p.s.vx, p.s.vz, p.s.ground, p.crouch), r3(p.s.vx), r3(p.s.vy), r3(p.s.vz), p.s.ground ? 1 : 0]);
    }
    later(() => this.broadcast('snap', snap));
  }
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;
