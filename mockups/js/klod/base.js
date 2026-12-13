// Клод на базе банды: снимок лагеря, строительные намерения (план → подтверждение → стройка), запасной режим.
import * as THREE from 'three';
import { BuildZone, BLUEPRINTS, ITEM, RES, CELL } from '../building.js';

const KIND = { wall_door: 'дверной проём (ворота дома)', beacon: 'маяк банды', generator: 'генератор', turret: 'турель', chest: 'сундук банды', workbench: 'верстак', neon: 'неоновая вывеска', bed: 'кровать' };
const v3 = () => new THREE.Vector3();

export class BaseWorld {
  /** opts: { zone, klod (character), players: [{id,name,obj}], camera, renderer, onBuilt(), feed(html), height } */
  constructor(opts) { Object.assign(this, opts); this.task = { mode: 'idle' }; this.plan = null; this.planGhost = null; this.events = []; this.nPlan = 0; this.anim = ''; }
  log(t) { this.events.unshift({ t: performance.now(), text: t }); this.events.length = Math.min(this.events.length, 6); }
  local(p) { return this.zone.group.worldToLocal(p.clone()); }
  pieceCenter(p) { if (p.kind === 'free') return new THREE.Vector3(p.x, p.y, p.z); const c = this.zone.cellCenter(p.gx, p.gz); if (p.kind === 'edge') { if (p.dir === 0) c.z -= CELL / 2; else c.x -= CELL / 2; } return c; }
  anchors() {
    const out = [];
    for (const p of this.zone.pieces.values()) if (KIND[p.type] && p.type !== 'bed') out.push({ id: `b:${p.id}`, kind: KIND[p.type], pos: this.pieceCenter(p), piece: p });
    const f = [...this.zone.pieces.values()].filter(p => p.type === 'foundation');
    if (f.length) out.push({ id: 'b:house', kind: 'дом банды (центр)', pos: f.reduce((a, p) => a.add(this.pieceCenter(p)), v3()).multiplyScalar(1 / f.length) });
    return out;
  }
  resolveAnchor(a) {
    const s = String(a || '').toLowerCase(), list = this.anchors();
    let hit = list.find(x => x.id === a);
    if (!hit && /ворот|двер|вход/.test(s)) hit = list.find(x => x.piece?.type === 'wall_door');
    if (!hit && /маяк/.test(s)) hit = list.find(x => x.piece?.type === 'beacon');
    if (!hit && /генерат/.test(s)) hit = list.find(x => x.piece?.type === 'generator');
    if (!hit && /турел/.test(s)) hit = list.find(x => x.piece?.type === 'turret');
    if (!hit && /дом|здан|хат/.test(s)) hit = list.find(x => x.id === 'b:house');
    if (!hit && /угол/.test(s)) { const h = this.zone.size * CELL / 2 - 1; const me = this.local(this.klod.root.position); hit = { id: 'corner', kind: 'угол зоны', pos: new THREE.Vector3(Math.sign(me.x || 1) * h, 0, Math.sign(me.z || 1) * h) }; }
    return hit || { id: 'center', kind: 'центр лагеря', pos: v3() };
  }
  outward(hit) {
    const house = this.anchors().find(x => x.id === 'b:house');
    if (!house || hit.id === 'b:house' || hit.id === 'center') return null;
    const d = hit.pos.clone().sub(house.pos); d.y = 0; return d.lengthSq() > 0.01 ? d.normalize() : null;
  }

  // ---------- восприятие ----------
  lookingAt() { return null; }
  nearest() { return null; }
  snapshot() {
    const z = this.zone, counts = {};
    for (const p of z.pieces.values()) { const n = ITEM[p.type].name; counts[n] = (counts[n] || 0) + 1; }
    const L = [`<world zone="${z.name}" mode="строительство" frame="координаты не нужны: называй места словами (у ворот, за домом, в углу)">`];
    L.push(`  <self doing="${{ idle: 'ждёт', walk: 'идёт', build: 'строит', emote: 'жестикулирует' }[this.task.mode] || this.task.mode}"/>`);
    L.push('  <party>' + this.players.map(p => `<member id="${p.id}" name="${p.name}" status="${p.status}"/>`).join('') + '</party>');
    L.push(`  <base budget="${z.used}/${z.budget}" power="${z.powerBalance() >= 0 ? '+' : ''}${z.powerBalance()}" pieces="${Object.entries(counts).map(([k, n]) => `${k} ×${n}`).join(', ')}"/>`);
    L.push(`  <stash>${Object.entries(z.stash).map(([r, n]) => `${RES[r]} ${n}`).join(', ')}</stash>`);
    L.push('  <anchors>' + this.anchors().map(a => `<a id="${a.id}" kind="${a.kind}"/>`).join('') + '</anchors>');
    L.push(`  <blueprints>${Object.entries(BLUEPRINTS).map(([k, b]) => `${k} — ${b.name}`).join('; ')}</blueprints>`);
    if (this.plan) L.push(`  <plan id="${this.plan.pid}" blueprint="${this.plan.name}" cost="${fmtCost(this.plan.cost)}" status="показан банде, ждёт подтверждения"/>`);
    L.push(`  <events>${this.events.map(e => `[-${Math.round((performance.now() - e.t) / 1000)}с] ${e.text}`).join(' · ') || 'тихо'}</events>`);
    L.push('</world>');
    return L.join('\n');
  }
  brief() { return `Бюджет ${this.zone.used} из ${this.zone.budget}. Могу построить: ${Object.values(BLUEPRINTS).map(b => b.name.toLowerCase()).join(', ')}.`; }
  capture() { const c = document.createElement('canvas'); c.width = 640; c.height = 360; c.getContext('2d').drawImage(this.renderer.domElement, 0, 0, 640, 360); return c.toDataURL('image/jpeg', 0.72).split(',')[1]; }

  // ---------- намерения ----------
  async showPlan(plan) {
    this.clearPlan();
    const g = new THREE.Group();
    for (const q of plan.list) { const gh = await this.zone.makeGhost(q.type, q.material, { text: 'БАР' }); BuildZone.setGhostStatus(gh, 'ok', '#58e1ff'); this.zone.transformFor({ ...q.p, kind: q.kind }, gh); g.add(gh); }
    this.zone.group.add(g); this.planGhost = g;
  }
  clearPlan() { this.planGhost?.removeFromParent(); this.planGhost = null; }
  exec(name, i) {
    const z = this.zone;
    switch (name) {
      case 'plan_build': {
        const hit = this.resolveAnchor(i.anchor), dir = i.side === 'outside' ? this.outward(hit) : i.side === 'inside' && this.outward(hit) ? this.outward(hit).negate() : null;
        const plan = z.planBlueprint(i.blueprint, { anchor: hit.pos, dir, material: i.material || 'metal', keepClear: hit.piece?.type === 'wall_door' });
        if (plan.error) return { ok: false, text: `не могу: ${plan.error}` };
        plan.pid = `plan_${++this.nPlan}`; this.plan = plan; this.showPlan(plan);
        this.task = { mode: 'walk', to: plan.center.clone() };
        this.feed?.(`Клод показал план: <b>${plan.name}</b> · ${fmtCost(plan.cost)}`);
        return { ok: true, text: `план ${plan.pid}: ${plan.name} у «${hit.kind}», стоимость ${fmtCost(plan.cost)}, нагрузка ${plan.load} (свободно ${z.budget - z.used}). Призрак показан банде голубым. Спроси, так ли нормально, и жди ответа.` };
      }
      case 'confirm_build': {
        if (!this.plan || (i.plan_id && i.plan_id !== this.plan.pid)) return { ok: false, text: 'нет показанного плана с таким id' };
        const plan = this.plan; this.plan = null; this.clearPlan();
        this.task = { mode: 'build', to: plan.center.clone() };
        z.buildPlan(plan, q => this.onBuilt?.(q)).then(() => { this.log(`построил: ${plan.name}`); this.feed?.(`Клод построил: <b>${plan.name}</b>`); this.task = { mode: 'idle' }; this.onBuilt?.(); });
        return { ok: true, text: `строю ${plan.name}: ${plan.list.length} деталей, займёт несколько секунд` };
      }
      case 'cancel_build': this.plan = null; this.clearPlan(); return { ok: true, text: 'план отменён' };
      case 'deconstruct': { const id = +String(i.target).replace('b:', ''); const p = z.pieces.get(id); if (!p) return { ok: false, text: 'нет такой детали' }; z.remove(id); this.onBuilt?.(); this.log(`разобрал ${ITEM[p.type].name}`); return { ok: true, text: `разобрал ${ITEM[p.type].name}, материалы вернул на склад` }; }
      case 'repair': return { ok: true, text: 'деталь цела, ремонт не нужен' };
      case 'move_to': { const hit = this.resolveAnchor(i.target); this.task = { mode: 'walk', to: hit.pos.clone() }; return { ok: true, text: `иду к «${hit.kind}»` }; }
      case 'emote': this.task = { mode: 'emote', name: i.name, t: 0 }; return { ok: true, text: `жест: ${i.name}` };
      case 'find': { const q = String(i.query || '').toLowerCase(); const f = this.anchors().filter(a => a.kind.includes(q.slice(0, 5))); return { ok: true, text: f.length ? f.map(a => `${a.id}: ${a.kind}`).join('; ') : 'не нашёл' }; }
      case 'inventory': return { ok: true, text: 'общий склад: ' + Object.entries(z.stash).map(([r, n]) => `${RES[r]} ${n}`).join(', ') };
      default: return { ok: false, text: `здесь «${name}» не работает` };
    }
  }
  ack() { this.nod = 0.6; }

  /** Запасной режим на базе: ключевые слова → план, «да» → стройка. */
  offline(who, t, say) {
    const bp = /вышк/.test(t) ? 'watchtower' : /спальн|кроват/.test(t) ? 'bedroom' : /бар/.test(t) ? 'bar' : /баррикад|забор|периметр|огради/.test(t) ? 'perimeter' : /сарай|склад/.test(t) ? 'shed' : null;
    if (this.plan && /^(да|давай|строй|ок|норм|годится|ага|конечно)/.test(t.trim())) { const r = this.exec('confirm_build', { plan_id: this.plan.pid }); return say(r.ok ? 'Принято, строю.' : r.text); }
    if (this.plan && /^(нет|не надо|отмен|стоп)/.test(t.trim())) { this.exec('cancel_build', {}); return say('Отменил. Скажи, как лучше.'); }
    if (bp) {
      const anchor = /ворот|двер|вход/.test(t) ? 'ворота' : /маяк/.test(t) ? 'маяк' : /угол/.test(t) ? 'угол' : /генерат/.test(t) ? 'генератор' : 'дом';
      const r = this.exec('plan_build', { blueprint: bp, anchor, side: /внутр/.test(t) ? 'inside' : 'outside', material: /дерев/.test(t) ? 'wood' : /бетон/.test(t) ? 'concrete' : 'metal' });
      return say(r.ok ? `Вот так: ${BLUEPRINTS[bp].name.toLowerCase()}, ${fmtCost(this.plan.cost)}. Так нормально?` : `Не выходит: ${r.text.replace('не могу: ', '')}.`);
    }
    if (/разбер|снеси/.test(t)) return say('Скажи точнее, что разобрать, — в автономном режиме я сношу только по чертежу.');
    say('Я в автономном режиме. На базе понимаю: построй вышку у ворот, спальню, бар, сарай или баррикады — и «да» или «нет» на мой план.');
  }

  update(t, dt) {
    const k = this.klod, me = k.root.position, task = this.task;
    const play = a => { if (this.anim !== a) { this.anim = a; k.play(a); } };
    if (task.to) {
      const tw = this.zone.group.localToWorld(task.to.clone()); tw.add(new THREE.Vector3(1.6, 0, 1.8));
      const d = tw.sub(me); d.y = 0; const dist = d.length();
      if (dist > 0.5) { me.addScaledVector(d.normalize(), Math.min(dist, (dist > 4 ? 3.4 : 1.6) * dt)); k.root.rotation.y = Math.atan2(d.x, d.z); play(dist > 4 ? 'jog' : 'walk'); }
      else { play(task.mode === 'build' ? 'fix' : 'idle'); if (task.mode === 'walk') this.task = { mode: 'idle', to: task.to }; }
    } else if (task.mode === 'emote') { play(task.name === 'dance' ? 'dance' : 'talk'); if ((task.t += dt) > 4) this.task = { mode: 'idle' }; }
    else play('idle');
    if (this.nod > 0) { this.nod -= dt; const h = k.root.getObjectByName('Head'); if (h) h.rotation.x += Math.sin(this.nod * 12) * 0.25; }
    me.y = this.zone.origin.y;
    if (this.planGhost) this.planGhost.children.forEach(g => { g.userData.gm.opacity = 0.32 + Math.sin(t * 3) * 0.1; });
  }
}
export const fmtCost = c => Object.entries(c).map(([r, n]) => `${RES[r]} ${n}`).join(', ');
