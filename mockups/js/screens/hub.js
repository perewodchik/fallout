// 7. Ржавый Брод — хаб: рынок на мосту, салун, жители, мини-игра «Девятка» вдвоём (с «Сговором»).
import * as THREE from 'three';
import { hero, P1, P2, KLOD } from '../cast.js';
import { createCharacter, SKIN_TONES, HAIR_COLORS } from '../character.js';
import { buildRustford } from '../world/rustford.js';
import { Devyatka, score } from '../minigames/devyatka.js';
import { audio } from '../audio.js';

const TRADERS = [
  ['Гриша', 'оружие, патроны, моды', 'открыт'], ['Бабка Фая', 'химия, стимуляторы, Рад-Вон', 'открыт'], ['Бакалея «Сытый брамин»', 'еда, вода, Ядер-Кола', 'открыт'],
  ['Коллекционер Ося-старший', 'хлам, пластинки, снежные шары', 'открыт'], ['Портной Лев', 'одежда, маски, краска для брони', 'закрыт до 08:00'], ['Механик Михалыч', 'машины, тюнинг, вызов', 'гараж под мостом'],
];
const PRICES = [['Стимулятор', 50], ['Патроны 10мм ×20', 40], ['Рад-Вон', 80], ['Ядер-Кола', 20], ['Ремкомплект', 120]];
const CIV = [
  { sex: 'm', suit: '#5a4632', trim: '#8a7a5a', hair: 'Hair_Buzzed', beard: true, skin: SKIN_TONES[3] }, { sex: 'f', suit: '#55603a', trim: '#8a8a6a', hair: 'Hair_Long', hairColor: HAIR_COLORS[0], skin: SKIN_TONES[1] },
  { sex: 'm', suit: '#4a4e55', trim: '#7a7f88', hair: 'Hair_SimpleParted', hairColor: HAIR_COLORS[5], skin: SKIN_TONES[4] }, { sex: 'f', suit: '#6a3a32', trim: '#a07a5a', hair: 'Hair_BuzzedFemale', skin: SKIN_TONES[5] },
  { sex: 'm', suit: '#3e4a3a', trim: '#6a7a5a', hair: 'Hair_Long', hairColor: HAIR_COLORS[2], skin: SKIN_TONES[2] }, { sex: 'm', suit: '#5f5440', trim: '#9a8a60', hair: '', beard: true, skin: SKIN_TONES[6] },
];

export default function hubScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 1200);
  let town, chars = [], walkers = [], game, t0 = null;
  const $ = id => document.getElementById(id);

  const cardHTML = (c, hidden) => hidden ? '<i class="card back"></i>' : `<i class="card ${c.red ? 'red' : ''}"><b>${c.r}</b><span>${c.s}</span></i>`;
  let lastCards = 0;
  function renderGame(g) {
    const n = (g.you?.length || 0) + (g.masha?.length || 0) + (g.dealer?.length || 0); if (n !== lastCards) { for (let i = 0; i < Math.min(3, Math.abs(n - lastCards)); i++) setTimeout(() => audio.card(), i * 90); lastCards = n; }
    const done = g.phase === 'done', show = done || g.phase === 'bet';
    const row = (name, cards, cls, extra = '') => `<div class="drow ${cls}"><div class="dname">${name}${extra}</div><div class="dcards">${(cards || []).map((c, i) => cardHTML(c, cls === 'dealer' && !done && i === 1)).join('')}</div><div class="dscore">${cards && (cls !== 'dealer' || done) ? score(cards) : ''}</div></div>`;
    $('dTable').innerHTML = row('Жора «Шулер»', g.dealer, 'dealer', ' <em>банкомёт</em>') + row('Маша', g.masha, 'masha', ` <em>${g.mashaCaps} кр.</em>`) + row('Вы', g.you, 'you', ` <em>${g.caps} кр.</em>`);
    $('dBet').innerHTML = [10, 25, 50].map(b => `<button data-b="${b}" class="${g.bet === b ? 'on' : ''}">${b}</button>`).join('');
    $('dBet').querySelectorAll('button').forEach(b => b.onclick = () => { if (g.phase !== 'play') { g.bet = +b.dataset.b; renderGame(g); } });
    const play = g.phase === 'play';
    $('dHit').disabled = !play || g.you.length > 2 || score(g.you) > 5; $('dStand').disabled = !play; $('dDeal').disabled = play; $('dSignal').disabled = !play || g.signal; $('dReroll').disabled = !play || !g.rerollLeft;
    $('dReroll').textContent = `Пересдать карту (Удача 7) · ${g.rerollLeft}`;
    $('dLog').innerHTML = g.log.map(l => `<div>${l}</div>`).join('');
  }

  return {
    id: 'hub', camera, look: { bloom: 0.32, exposure: 0.85, vignette: 0.5, contrast: 1.1, tint: [1.05, 0.98, 0.92] },
    async init() {
      town = await buildRustford(); this.scene = town.scene;
      const D = town.deckY, add = c => { town.scene.add(c.root); chars.push(c); return c; };
      // за столом: Вася и Жора сидят, Маша и Клод рядом
      const a = add(await hero(P1, { anim: 'sitTalk', dirt: 0.5 })); a.root.position.set(2.2, D, -3.0); a.root.rotation.y = 0;
      const zh = add(await createCharacter({ sex: 'm', suit: '#2e2a26', trim: '#b0903a', num: '', hair: 'Hair_Long', hairColor: HAIR_COLORS[0], beard: true, skin: SKIN_TONES[2], build: 0.8, anim: 'sitTalk', bracelet: false }));
      zh.root.position.set(2.2, D, -1.0); zh.root.rotation.y = Math.PI;
      const m = add(await hero(P2, { anim: 'talk', dirt: 0.5 })); m.root.position.set(3.7, D, -2.6); m.root.rotation.y = -1.9;
      const k = add(await hero(KLOD, { anim: 'idle' })); k.root.position.set(0.6, D, -3.6); k.root.rotation.y = 0.9;
      // торговцы за прилавками
      for (let i = 0; i < town.stallSpots.length; i++) { const s = town.stallSpots[i]; const c = add(await createCharacter({ ...CIV[i % CIV.length], num: '', anim: 'talk', bracelet: false, dirt: 0.7 })); c.root.position.copy(s.pos); c.root.rotation.y = s.ry; }
      // прохожие ходят по мосту туда-обратно
      for (let i = 0; i < 4; i++) { const c = add(await createCharacter({ ...CIV[(i + 2) % CIV.length], num: '', anim: 'walk', bracelet: false, dirt: 0.8 })); c.lane = -2.5 + i * 1.6; c.z = 18 - i * 9; c.dir = i % 2 ? 1 : -1; c.speed = 1.0 + i * 0.15; walkers.push(c); }
      // «Девятка»
      game = new Devyatka({ onChange: renderGame });
      $('dDeal').onclick = () => game.deal(); $('dHit').onclick = () => game.hit(); $('dStand').onclick = () => game.stand(); $('dSignal').onclick = () => game.doSignal(); $('dReroll').onclick = () => game.reroll();
      game.say('Жора тасует колоду: «Ставки, джентльмены пустоши»'); game.deal();
      $('hTraders').innerHTML = TRADERS.map(([n, d, s]) => `<div><b>${n}</b><span>${d}</span><em class="${s === 'открыт' ? 'ok' : ''}">${s}</em></div>`).join('');
      const k_ = (1.6 - 0.004 * 22 - 0.02 * 4).toFixed(2);
      $('hPrices').innerHTML = `<div class="muted">Ваш множитель цен: ×${k_} (Торговля 22, ХАР 4). Маша торгуется лучше — ×1.31.</div>` + PRICES.map(([n, p]) => `<div><span>${n}</span><b>${Math.round(p * k_)}</b></div>`).join('');
      this.game = game;
    },
    enter() { t0 = null; },
    leave() {},
    keydown(e) {
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); game.phase === 'play' ? game.hit() : game.deal(); }
      if (k === 's' || k === 'ы') game.stand();
      if (k === 'z' || k === 'я') game.doSignal();
    },
    update(t, dt) {
      if (t0 === null) t0 = t; const s = t - t0;
      town.update(t); chars.forEach(c => c.update(dt));
      for (const w of walkers) { w.z += w.dir * w.speed * dt; if (w.z < -21 || w.z > 26) w.dir *= -1; w.root.position.set(w.lane, town.deckY, w.z); w.root.rotation.y = w.dir > 0 ? 0 : Math.PI; }
      camera.position.set(-0.6 + Math.sin(s * 0.08) * 0.3, town.deckY + 3.3, 7.5);
      camera.lookAt(2.0, town.deckY + 0.9, -6);
      const W = innerWidth, H = innerHeight; camera.setViewOffset(W, H, W / 2 - (350 + (W - 420)) / 2, 0, W, H);
    },
  };
}
