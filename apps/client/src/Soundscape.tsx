// Звуковая картина: события боя → звуки с расстоянием и стороной, шаги (свои, напарников, врагов), фон места, сердцебиение, сирена и гермодверь.
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ENEMIES, ES, RIDES, CAB_DOOR, PS, S, alarmOn, levelAt, inCave, sheltered, inHub, radRate, radEffects, RAD_FRIEND_TIER, RAD_FRIEND_R, RAD_VOICE, FIRE_BARRELS, FIRE_Z, PLATEAU_X0, inPlateau } from '@db/shared';
import { net } from './net';
import { useUI } from './store';
import { look } from './input';
import { SKY } from './Sky';
import { grunt } from './voice';
import { sfx, chime, ambience, gustSound, type Sfx } from './sfx';
import { tickGeiger, radBeep } from './geiger';
import { updateCivilSiren } from './siren';
import { updateCampAudio } from './campAudio';

/** Звук из точки мира */
export function at(name: Sfx, x: number, z: number, vol = 1) {
  const dx = x - net.me.x, dz = z - net.me.z, d = Math.hypot(dx, dz);
  sfx(name, d, d > 0.4 ? (dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / d : 0, vol);
}
const stepOf = (x: number, z: number): Sfx => levelAt(x) === 4 || levelAt(x) === 9 ? 'stepSand' : levelAt(x) === 16 ? 'stepMetal' : levelAt(x) === 3 ? 'stepMetal' : inCave(z) && levelAt(x) === 1 ? 'stepSand' : 'step';
const foe = (id: number) => net.enemies.get(id);

export function Soundscape() {
  const walk = useRef(new Map<string | number, { x: number; z: number; d: number }>()), ground = useRef(true), heart = useRef(0), siren = useRef(0), door = useRef(0), lastDoor = useRef(0), stage = useRef(-1), amb = useRef(0);
  const radWarnAt = useRef(-99), lastRadTier = useRef(0);
  useEffect(() => net.onFx(f => {
    const me = net.id;
    if (f.k === 'hit') {
      const e = foe(f.eid), d = ENEMIES[e?.type ?? '']; if (!e) return; const { x, z } = e.view;
      at(f.w === 'kick' ? 'kickHit' : f.w === 'baton' ? 'baton' : f.w ? 'punch' : d?.robot ? 'metalHit' : 'flesh', x, z); if (d?.robot && f.w) at('metalHit', x, z, 0.7);
      if (d?.robot) { if (f.kill) at('clank', x, z, 0.7); return; }
      at(e.type === 'ghoul' ? f.kill ? 'ghoulDie' : 'ghoulHit' : d?.beast ? e.type === 'dog' ? 'yelp' : 'beast' : f.kill ? 'manDie' : 'manHit', x, z, f.kill ? 1 : 0.8);
      if (f.kill) setTimeout(() => at('fall', x, z), 550);   // тело падает не сразу
    }
    if (f.k === 'atk') { const e = foe(f.eid), d = ENEMIES[e?.type ?? '']; if (e) { const { x, z } = e.view; setTimeout(() => at('whoosh', x, z), Math.max(0, (d?.windup ?? 0.3) * 1000 - 120)); if (e.type === 'ghoul') at('growl', x, z); else if (e.type === 'dog') at('bark', x, z); else if (d?.beast) at('beast', x, z); if (d?.robot) at('metalHit', x, z, 0.5); } }
    if ((f.k === 'kick' || f.k === 'melee') && f.by !== me) { const p = net.remotes.get(f.by)?.view; if (p) at(f.k === 'kick' ? 'whooshBig' : 'whoosh', p.x, p.z); }
    if (f.k === 'bump') { const p = f.id === me ? net.me : net.remotes.get(f.id)?.view; if (p) at('kickHit', p.x, p.z); }
    if (f.k === 'ride') {   // переход: ступени, скобы, мотор кабины, крышка люка
      const own = f.by === me, p = own ? net.me : net.remotes.get(f.by)?.view, R = RIDES[f.id]; if (!p || !R) return; const { x, z } = p;
      const s = (name: Sfx, t: number, vol = 1) => setTimeout(() => own ? sfx(name, 0, 0, vol) : at(name, x, z, vol), t * 1000);
      if (R.cab) { const walk = R.in - (R.stay ?? 0); s('doorOpen', walk, 0.55); s('lift', walk + CAB_DOOR, 0.75); setTimeout(() => chime(1175, own ? 0 : Math.hypot(x - net.me.x, z - net.me.z), 0, 0.7), (R.in - 0.25) * 1000); s('doorOpen', R.in + 0.05, 0.55); }   // лифт Шпиля: двери, мотор, звонок этажа, двери
      else if (f.id.startsWith('stairs')) { for (let t = 0.25; t < R.in + R.out - 0.2; t += 0.36) s('stepMetal', t, 0.8); s('doorOpen', R.in - 0.3, 0.7); }
      else if (/^(lift|cargo)/.test(f.id)) { s('doorOpen', 0.15); s('lift', 0.8); s('doorOpen', R.in); }
      else { s('grate', 0.1); s('creak', 1, 0.7); s('land', R.in + 0.55); }
    }
    if (f.k === 'hurt' && net.roster.has(f.id)) { const l = net.roster.get(f.id)!.look, v = net.remotes.get(f.id)?.view; if (f.id === me) grunt(l); else if (v) grunt(l, Math.hypot(v.x - net.me.x, v.z - net.me.z), 0, 0.8); }
    if (f.k === 'down') sfx('down', f.id === me ? 0 : 8);
    if (f.k === 'up') sfx('stim');
    if (f.k === 'boom') at('boom', f.x, f.z, 1.4);
    if (f.k === 'got' && f.id === me) sfx('pickup');
    if (f.k === 'heal' && f.id === me) sfx('stim');
    if (f.k === 'rad' && (f.id === me || f.by === me)) sfx(f.what === 'dead' ? 'down' : 'stim');
    if (f.k === 'deny') sfx('deny');
    if (f.k === 'used') sfx('granted');
    if (f.k === 'level' && f.id === me) sfx('level');
    if (f.k === 'pulse' && f.by === me) sfx('pulse');
  }), []);
  useEffect(() => useUI.subscribe((s, p) => { if (s.pip !== p.pip) sfx(s.pip ? 'open' : 'close'); }), []);
  useEffect(() => () => { ambience(''); updateCivilSiren(false, 0, 0, false); }, []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, m = net.me, v = net.vitals;
    // шаги: звук через каждый пройденный шаг
    const tread = (id: string | number, x: number, z: number, stride: number, vol: number, own = false) => {
      const w = walk.current.get(id); if (!w) { walk.current.set(id, { x, z, d: 0 }); return; }
      const dd = Math.hypot(x - w.x, z - w.z); w.x = x; w.z = z; if (dd > 2) return; w.d += dd;
      if (w.d > stride) { w.d = 0; if (own) sfx(stepOf(x, z), 0, 0, vol); else at(stepOf(x, z), x, z, vol); }
    };
    if (m.ground && v.state === PS.Ok) { const sp = Math.hypot(m.vx, m.vz); tread('me', m.x, m.z, sp > 4.6 ? 1.9 : sp > 2 ? 1.45 : 1.1, sp > 4.6 ? 1.1 : sp > 2 ? 0.75 : 0.22, true); }
    if (m.ground !== ground.current) { if (v.state === PS.Ok) sfx(m.ground ? 'land' : 'jump', 0, 0, 0.7); ground.current = m.ground; }
    for (const [id, r] of net.remotes) if (r.view.state === PS.Ok) tread(id, r.view.x, r.view.z, 1.5, 0.8);
    for (const [id, e] of net.enemies) { const d = ENEMIES[e.type]; if (e.view.state !== ES.Dead && !d?.fly && !d?.static && Math.hypot(e.view.x - m.x, e.view.z - m.z) < 18) tread(id, e.view.x, e.view.z, 1.5, 0.9); }
    if (walk.current.size > 80) walk.current.clear();
    if (v.state === PS.Down || (v.state === PS.Ok && v.hp < 0.3)) { if (t > heart.current) { heart.current = t + (v.state === PS.Down ? 1.1 : 0.85); sfx('heart'); } }
    // тревога: сирена, пока бегут с техуровня или реактор в разносе; дверь — гул механизма, пока едет
    const q = net.quest;
    if (t > siren.current && !q.done && (alarmOn(q.stage, q.flags) || net.reactor != null)) { siren.current = t + 6; sfx('siren', 9); }
    if (Math.abs(net.door - lastDoor.current) > 0.001) { if (t > door.current) { door.current = t + 4; at('door', 0, -11, 1.6); } if (net.door >= 1 && lastDoor.current < 1) at('clank', 0, -11, 1.8); lastDoor.current = net.door; }
    if (q.stage !== stage.current) { if (stage.current >= 0) sfx('quest'); stage.current = q.stage; }
    if (t > amb.current) { amb.current = t + 0.5; const l = levelAt(m.x); if (l === 4 || l === 16) gustSound(0.55 + SKY.gust * 0.22); ambience(l === 4 || l === 9 || l === 16 ? 'waste' : l === 3 ? m.z > 16 ? 'reactor' : 'tech' : inCave(m.z) ? 'cave' : 'vault'); }
    // счётчик Гейгера: локальный фон + «фон» облучённого напарника рядом (только звук, без дозы)
    const lv = levelAt(m.x);
    let rate = radRate(m.x, m.z, { storm: q.ev?.kind === 'storm', sheltered: sheltered(m.x, m.z) || inHub(m.x, m.z), level: lv, reactor: net.reactor != null });
    let pan = 0;
    for (const r of net.remotes.values()) {
      const rw = r.view;
      if ((rw.rads ?? 0) >= RAD_FRIEND_TIER) {
        const dx = rw.x - m.x, dz = rw.z - m.z, d = Math.hypot(dx, dz);
        if (d < RAD_FRIEND_R) {
          rate += 3.5 * (1 - d / RAD_FRIEND_R);
          if (d > 0.3) pan = (dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / d;
        }
      }
    }
    tickGeiger(dt, rate, lv === 4, pan);
    updateCivilSiren(net.routine.siren, m.x, m.z, lv === 4);
    // привал у костра: треск огня, далёкий вой и гармошка на два голоса
    let nearF = Infinity, harmN = 0;
    for (const f of net.camp.fires) {
      const d = Math.hypot(f.x - m.x, f.z - m.z);
      if (d < nearF) { nearF = d; harmN = f.harmonica.length; }
    }
    if (lv === 4 && inPlateau(m.x)) for (const x of FIRE_BARRELS) nearF = Math.min(nearF, Math.hypot(PLATEAU_X0 + x - m.x, FIRE_Z - m.z) * 1.4);   // жаровни Сто первого трещат, как костёр, но тише
    const mf = net.myFire(), dud = lv === 9 && !net.quest.flags.v163_empty;
    updateCampAudio(dt, lv === 4 ? nearF : lv === 3 && alarmOn(q.stage, q.flags) && !q.flags.fireOut ? Math.hypot(m.x - 80, m.z - 5.5) * 0.8 : 99, !!mf && mf.phase !== 'idle', harmN, dud ? Math.hypot(3031 - m.x, 27 - m.z) : 99);   // во сне 163 играет баян Дудкина
    // голос браслета о радиации (не чаще раза в 30 с)
    const tier = radEffects(v.rads).tier;
    if (t - radWarnAt.current > 30) {
      let msg = '', urgent = false;
      if (tier >= 3 && lastRadTier.current < 3) { msg = RAD_VOICE.tier3; urgent = true; }
      else if (tier >= 2 && lastRadTier.current < 2) { msg = RAD_VOICE.tier2; urgent = true; }
      else if (tier >= 1 && lastRadTier.current < 1) { msg = RAD_VOICE.tier1; }
      else if (rate >= 2.2) { msg = RAD_VOICE.elevated; }
      if (msg) {
        radWarnAt.current = t; radBeep(urgent);
        useUI.getState().set({ note: `Браслет: ${msg}` });
        setTimeout(() => { if (useUI.getState().note === `Браслет: ${msg}`) useUI.getState().set({ note: '' }); }, 5000);
      }
    }
    lastRadTier.current = tier;
  });
  return null;
}
