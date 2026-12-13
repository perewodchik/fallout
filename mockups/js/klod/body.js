// Тело Клода в пустоши макета: исполнение намерений (как компаньонский ИИ) и «глаза» — снимок мира для модели.
import * as THREE from 'three';
import { audio } from '../audio.js';

const DIRS = ['впереди', 'впереди-справа', 'справа', 'сзади-справа', 'сзади', 'сзади-слева', 'слева', 'впереди-слева'];
const v3 = () => new THREE.Vector3();

export class KlodWorld {
  /**
   * ents: Map id → { id, kind: 'party'|'threat'|'container'|'cover'|'landmark', name, obj (Object3D|getter), alive?, items?, note? }
   * opts: { klod (character), camera, height(x,z), renderer, onEvent(text), feed(html) }
   */
  constructor(ents, opts) {
    Object.assign(this, opts); this.ents = ents;
    this.task = { mode: 'follow', target: 'p1', distance: 3 }; this.stance = 'defensive';
    this.inventory = { 'Патроны 10мм': 36, 'Стимулятор': 2, 'Отмычка': 3 };
    this.events = []; this.pings = []; this.anim = ''; this.shootT = 0; this.emoteT = 0; this.flash = this.makeFlash();
    this.hp = 140;
  }
  pos(id) { const e = this.ents.get(id); if (!e) return null; const o = typeof e.obj === 'function' ? e.obj() : e.obj; return o.getWorldPosition ? o.getWorldPosition(v3()) : o.clone(); }
  me() { return this.klod.root.position; }
  rel(p) {
    const d = p.clone().sub(this.me()); const dist = Math.hypot(d.x, d.z);
    const f = this.camera.getWorldDirection(v3()), yaw = Math.atan2(f.x, f.z), a = Math.atan2(d.x, d.z) - yaw;   // направления — от взгляда игрока
    const sector = ((Math.round(-a / (Math.PI / 4)) % 8) + 8) % 8;   // по часовой стрелке
    return { dist, dir: DIRS[sector] };
  }
  visible(e) { if (e.alive === false) return false; const p = this.pos(e.id); return p && p.distanceTo(this.me()) < 60; }
  log(t) { this.events.unshift({ t: performance.now(), text: t }); this.events.length = Math.min(this.events.length, 6); }

  // ---------- восприятие ----------
  lookingAt() {
    const cam = this.camera, f = cam.getWorldDirection(v3()); let best = null, ba = 0.2;
    for (const e of this.ents.values()) { if (e.kind === 'party' || e.alive === false) continue; const p = this.pos(e.id); if (!p) continue; p.y += 1;
      const d = p.clone().sub(cam.position); const a = d.normalize().angleTo(f); if (a < ba) { ba = a; best = e.id; } }
    return best;
  }
  nearest(kind) { let best = null, bd = 1e9; for (const e of this.ents.values()) { if (e.kind !== kind || !this.visible(e)) continue; const d = this.pos(e.id).distanceTo(this.me()); if (d < bd) { bd = d; best = e; } } return best; }
  snapshot() {
    const me = this.me(), L = [], at = this.lookingAt();
    const ent = (tag, e, extra = '') => { const r = this.rel(this.pos(e.id)); return `    <${tag} id="${e.id}" ${tag === 'member' ? 'name' : 'kind'}="${e.name}" dist="${Math.round(r.dist)}м" dir="${r.dir}"${extra}/>`; };
    const doing = { follow: `следует за: ${this.ents.get(this.task.target)?.name ?? '?'}`, goto: 'идёт к цели', hold: 'держит позицию', attack: 'атакует', loot: 'обыскивает', cover: 'в укрытии', emote: 'жестикулирует' }[this.task.mode] || this.task.mode;
    L.push(`<world t="17:42" weather="пыльно, закат" zone="Шоссе 7 у Солнечных Холмов" frame="направления — относительно взгляда Васи, расстояния — от тебя">`);
    L.push(`  <self hp="${this.hp}/160" ammo="10мм:${this.inventory['Патроны 10мм'] || 0}" stance="${this.stance}" doing="${doing}"/>`);
    L.push('  <party>');
    for (const e of this.ents.values()) if (e.kind === 'party') L.push(ent('member', e, `${e.status ? ` status="${e.status()}"` : ''}${e.id === 'p1' && at ? ` looking_at="${at} (${this.ents.get(at)?.name})"` : ''}`));
    L.push('  </party>\n  <threats>');
    [...this.ents.values()].filter(e => e.kind === 'threat' && this.visible(e)).sort((a, b) => this.pos(a.id).distanceTo(me) - this.pos(b.id).distanceTo(me)).slice(0, 8)
      .forEach(e => L.push(ent('e', e, ` state="${e.state?.() ?? 'идёт к нам'}"`)));
    L.push('  </threats>\n  <objects>');
    [...this.ents.values()].filter(e => ['container', 'cover', 'landmark'].includes(e.kind) && this.visible(e)).slice(0, 10)
      .forEach(e => L.push(ent('o', e, e.note ? ` note="${e.note}"` : '')));
    L.push('  </objects>');
    if (this.pings.length) L.push(`  <pings>${this.pings.map(p => `<ping by="${p.by}" kind="${p.kind}" target="${p.target}"/>`).join('')}</pings>`);
    L.push(`  <quest active="Пожарный пикап" step="Бензин — заправка «Атом-Ойл», 140 м"/>`);
    L.push(`  <events>${this.events.map(e => `[-${Math.round((performance.now() - e.t) / 1000)}с] ${e.text}`).join(' · ') || 'тихо'}</events>`);
    L.push('</world>');
    return L.join('\n');
  }
  brief() {
    const th = [...this.ents.values()].filter(e => e.kind === 'threat' && this.visible(e));
    return th.length ? `Вижу гулей: ${th.length}. Ближайший — ${this.rel(this.pos(th[0].id)).dir}, ${Math.round(this.rel(this.pos(th[0].id)).dist)} метров.` : 'Чисто. Только пыль и ржавчина.';
  }
  capture() {
    const src = this.renderer.domElement, c = document.createElement('canvas'); c.width = 640; c.height = 360;
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72).split(',')[1];
  }

  // ---------- исполнение намерений ----------
  exec(name, i) {
    const name2 = id => this.ents.get(id)?.name;
    const need = id => { const e = this.ents.get(id); if (!e) return `нет такой цели (${id})`; if (!this.visible(e)) return 'цель вне видимости'; return null; };
    switch (name) {
      case 'follow': { const err = need(i.target); if (err) return { ok: false, text: err }; this.task = { mode: 'follow', target: i.target, distance: THREE.MathUtils.clamp(i.distance || 3, 2, 10) }; return { ok: true, text: `принято: следую за ${name2(i.target)}` }; }
      case 'move_to': { const err = need(i.target); if (err) return { ok: false, text: err }; this.task = { mode: 'goto', target: i.target }; return { ok: true, text: `принято: иду к ${name2(i.target)}, ${Math.round(this.rel(this.pos(i.target)).dist)} м` }; }
      case 'hold_position': this.task = { mode: 'hold', at: this.me().clone() }; return { ok: true, text: 'принято: держу позицию' };
      case 'take_cover': { const c = i.near && this.ents.get(i.near) ? this.ents.get(i.near) : this.nearest('cover'); if (!c) return { ok: false, text: 'рядом нет укрытий' }; this.task = { mode: 'cover', target: c.id }; return { ok: true, text: `принято: укрываюсь за «${c.name}»` }; }
      case 'attack': { const e = this.ents.get(i.target); if (!e || e.kind !== 'threat') return { ok: false, text: 'это не враг — по своим и мирным не стреляю' }; const err = need(i.target); if (err) return { ok: false, text: err };
        if (this.stance === 'passive') this.stance = 'defensive'; this.task = { mode: 'attack', target: i.target, rate: i.mode === 'suppress' ? 0.25 : i.mode === 'burst' ? 0.35 : 0.7 }; return { ok: true, text: `принято: атакую ${e.name}, ${Math.round(this.rel(this.pos(i.target)).dist)} м` }; }
      case 'set_stance': this.stance = i.stance; return { ok: true, text: `стойка: ${i.stance}` };
      case 'loot': { const e = this.ents.get(i.target); if (!e || e.kind !== 'container') return { ok: false, text: 'это нельзя обыскать' }; const err = need(i.target); if (err) return { ok: false, text: err };
        if (!e.items?.length) return { ok: false, text: 'уже пусто' }; this.task = { mode: 'loot', target: i.target, filter: i.filter, t: 0 }; return { ok: true, text: `принято: иду обыскивать ${e.name}` }; }
      case 'revive': { const e = this.ents.get(i.target); if (!e || e.kind !== 'party') return { ok: false, text: 'поднимать можно только своих' }; if (!e.down?.()) return { ok: false, text: `${e.name} не в нокдауне — помощь не нужна` }; this.task = { mode: 'goto', target: i.target }; return { ok: true, text: `принято: бегу поднимать ${e.name}` }; }
      case 'give_item': { const have = this.inventory[i.item] ?? Object.entries(this.inventory).find(([k]) => k.toLowerCase().includes(String(i.item).toLowerCase()))?.[1];
        const key = Object.keys(this.inventory).find(k => k === i.item || k.toLowerCase().includes(String(i.item).toLowerCase()));
        if (!key || !have) return { ok: false, text: `у меня нет «${i.item}»` }; const n = Math.min(have, i.count || 1); this.inventory[key] -= n; this.feed?.(`Клод передал ${name2(i.target)}: <b>${key} ×${n}</b>`); return { ok: true, text: `передал ${key} ×${n}` }; }
      case 'emote': this.task = { mode: 'emote', name: i.name, prev: this.task, t: 0 }; return { ok: true, text: `жест: ${i.name}` };
      case 'ping': { const err = need(i.target); if (err) return { ok: false, text: err }; this.pings = [{ by: 'Клод', kind: i.kind, target: i.target }]; this.feed?.(`Клод пинг: <b>${name2(i.target)}</b>`); return { ok: true, text: 'метка поставлена' }; }
      case 'find': { const q = String(i.query || '').toLowerCase(); const found = [...this.ents.values()].filter(e => this.visible(e) && (e.name.toLowerCase().includes(q) || q.split(/\s+/).some(w => w.length > 3 && e.name.toLowerCase().includes(w.slice(0, 5)))));
        return { ok: true, text: found.length ? found.map(e => `${e.id}: ${e.name}, ${Math.round(this.rel(this.pos(e.id)).dist)} м ${this.rel(this.pos(e.id)).dir}`).join('; ') : 'ничего похожего не вижу' }; }
      case 'choose_dialogue': return { ok: false, text: 'сейчас нет диалога с NPC' };
      case 'inventory': return { ok: true, text: Object.entries(this.inventory).map(([k, n]) => `${k} ×${n}`).join(', ') };
      default: return { ok: false, text: `тело пока не умеет «${name}»` };
    }
  }
  ack() { this.nod = 0.6; }

  // ---------- кадр за кадром ----------
  makeFlash() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd27a' }));
    const l = new THREE.PointLight('#ffb347', 0, 6, 2); m.add(l); m.visible = false; return m;
  }
  play(a, opts) { if (this.anim !== a) { this.anim = a; this.klod.play(a, opts); } }
  update(t, dt) {
    const me = this.me(), k = this.klod, task = this.task;
    const goTo = (p, stop, run = true) => {
      const d = p.clone().sub(me); d.y = 0; const dist = d.length();
      if (dist > stop) { const sp = run && dist > 4 ? 3.6 : 1.6; me.addScaledVector(d.normalize(), Math.min(dist - stop, sp * dt)); k.root.rotation.y = Math.atan2(d.x, d.z); this.play(run && dist > 4 ? 'jog' : 'walk'); return false; }
      return true;
    };
    if (task.mode === 'follow') { const p = this.pos(task.target); if (p) { const back = p.clone().add(new THREE.Vector3(-1.6, 0, 1.4)); if (goTo(back, task.distance * 0.5)) this.play(this.stance === 'aggressive' ? 'pistolIdle' : 'idle'); } }
    else if (task.mode === 'goto') { const p = this.pos(task.target); if (p && goTo(p, 1.6)) { this.play('idle'); const e = this.ents.get(task.target); if (e?.down?.()) { e.revive?.(); this.log(`поднял ${e.name}`); this.onEvent?.(`Поднял ${e.name}`); } this.task = { mode: 'hold', at: me.clone() }; this.log(`пришёл к ${e?.name}`); } }
    else if (task.mode === 'hold') { this.play(this.stance === 'aggressive' ? 'pistolIdle' : 'idle'); }
    else if (task.mode === 'cover') { const p = this.pos(task.target); if (p && goTo(p.clone().add(new THREE.Vector3(1.4, 0, 1.6)), 0.4)) this.play('crouch'); }
    else if (task.mode === 'attack') {
      const e = this.ents.get(task.target), p = this.pos(task.target);
      if (!e || e.alive === false) { this.log(`${e?.name ?? 'цель'} уничтожен`); this.onEvent?.(`Цель уничтожена: ${e?.name}`); this.task = { mode: 'follow', target: 'p1', distance: 3 }; }
      else if (p.distanceTo(me) > 22) goTo(p, 20);
      else { const d = p.clone().sub(me); k.root.rotation.y = Math.atan2(d.x, d.z); this.play('aim');
        if ((this.shootT += dt) > task.rate && (this.inventory['Патроны 10мм'] || 0) > 0) { this.shootT = 0; this.inventory['Патроны 10мм']--; this.muzzle(); if (Math.random() < 0.55) e.hit?.(1); } }
    }
    else if (task.mode === 'loot') {
      const e = this.ents.get(task.target), p = this.pos(task.target);
      if (goTo(p, 1.1)) { this.play('interact'); task.t += dt; const d = p.clone().sub(me); k.root.rotation.y = Math.atan2(d.x, d.z);
        if (task.t > 2.2) { const got = e.items.splice(0); got.forEach(([n, c]) => this.inventory[n] = (this.inventory[n] || 0) + c); const txt = `обыскал ${e.name}: ${got.map(([n, c]) => `${n} ×${c}`).join(', ')}`; this.log(txt); this.feed?.(`Клод: <b>${txt}</b>`); this.onEvent?.(txt); e.note = 'пусто'; this.task = { mode: 'follow', target: 'p1', distance: 3 }; } }
    }
    else if (task.mode === 'emote') { this.play(task.name === 'dance' ? 'dance' : task.name === 'wave' || task.name === 'salute' ? 'talk' : 'idle'); if ((task.t += dt) > (task.name === 'dance' ? 5 : 2)) this.task = task.prev?.mode === 'emote' ? { mode: 'follow', target: 'p1', distance: 3 } : task.prev; }
    // рефлекс без модели: предупредить о новой угрозе ближе 25 м
    for (const e of this.ents.values()) if (e.kind === 'threat' && e.alive !== false) {
      const d = this.pos(e.id).distanceTo(me);
      if (d < 25 && !e.warned && (this.warnT ?? 0) <= 0) { const near = [...this.ents.values()].filter(x => x.kind === 'threat' && x.alive !== false && this.pos(x.id).distanceTo(me) < 35); near.forEach(x => x.warned = true); this.warnT = 30; const r = this.rel(this.pos(e.id)); this.onReflex?.(near.length > 1 ? `Гули, ${near.length} штуки! Ближайший ${r.dir}, ${Math.round(d)} метров.` : `Гуль ${r.dir}, ${Math.round(d)} метров!`); }
      if (d > 32) e.warned = false;
    }
    this.warnT = (this.warnT ?? 0) - dt;
    this.inCombat = this.task.mode === 'attack';
    // защитная стойка: отвечаем на угрозы в 14 м без команды
    if (this.stance !== 'passive' && task.mode !== 'attack' && task.mode !== 'loot' && task.mode !== 'emote') {
      const th = this.nearest('threat'); if (th && this.pos(th.id).distanceTo(me) < (this.stance === 'aggressive' ? 24 : 14)) { this.task = { mode: 'attack', target: th.id, rate: 0.6, auto: true }; this.log(`отстреливаюсь от ${th.name}`); }
    }
    if (this.nod > 0) { this.nod -= dt; const h = k.root.getObjectByName('Head'); if (h) h.rotation.x += Math.sin(this.nod * 12) * 0.25; }
    me.y = this.height(me.x, me.z);
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { this.flash.visible = false; this.flash.children[0].intensity = 0; } }
  }
  muzzle() {
    const hand = this.klod.root.getObjectByName('hand_r'); if (!hand) return;
    if (this.flash.parent !== hand) hand.add(this.flash); this.flash.position.set(0, 0.32, 0.05);
    this.flash.visible = true; this.flash.children[0].intensity = 12; this.flashT = 0.05;
    audio.shot(this.me().distanceTo(this.camera.position));
  }
}
