// 5. Браслет «Пульс-3»: настоящая 3D-голограмма героя и предметов, карта, отрисованная из реального мира, вкладка дуэта.
import * as THREE from 'three';
import { hero, P1, P2, KLOD, MiniView, holoMaterial } from '../cast.js';
import { propPick, prop, renderer } from '../core.js';
import { roadX } from '../world/wasteland.js';

const ITEMS = [
  { n: 'Пистолет охраны 10мм', q: '■', w: '2.5', v: 120, kind: 'pistol', st: [['Урон', '18 ▲+3'], ['Скорострельность', '3.0'], ['Магазин', '12'], ['Патроны', '10мм · 84'], ['Состояние', '▮▮▮▮▮▮▯▯ 74%'], ['Моды', 'глушитель']], d: '«Собственность Купол-Строй. Вернуть на пост охраны». Не вернули.' },
  { n: 'Противогаз ГП-5М', q: '', w: '1.0', v: 120, kind: 'mask', st: [['Радиация', '+15'], ['Газ', 'иммунитет'], ['Состояние', '▮▮▮▮▮▯▯▯ 61%']], d: 'Пахнет 2077 годом. Маша говорит, что вам идёт.' },
  { n: 'Канистра (бензин)', q: '', w: '4.5', v: 40, kind: 'jerry', st: [['Топливо', '20 л'], ['Для', 'пикап «Фермер-56»']], d: 'Квестовый предмет: «Пожарный пикап». Не стрелять рядом.' },
  { n: 'Полевая рация', q: '', w: '3.0', v: 260, kind: 'radio', st: [['Дальность', '2 км'], ['Частоты', '5'], ['Связь с напарником', 'да']], d: 'Работает, когда вы с напарником в разных зданиях.' },
  { n: 'Телевизор «Рубин-77»', q: '', w: '9.0', v: 15, kind: 'tv', st: [['Хлам', 'стекло 2, медь 1, электроника 2'], ['Метатель хлама', 'урон 36']], d: 'Идеальный снаряд для Метателя хлама.' },
];
const SUBS = { stat: ['СОСТОЯНИЕ', 'ПРОФИЛЬ', 'ПЕРКИ'], inv: ['ОРУЖИЕ', 'БРОНЯ', 'ПОМОЩЬ', 'ХЛАМ', 'КВЕСТ'], data: ['КАРТА', 'КВЕСТЫ', 'КАССЕТЫ'], duo: ['НАПАРНИК', 'КЛОД', 'ДОСКА ПОЗОРА'], radio: ['СТАНЦИИ'] };

export default function pipScreen(ctx) {
  let sub_ = 0, holo, holoMat, me, buddy, klodHolo, klodGroup = new THREE.Group(), itemRoot = new THREE.Group(), meGroup = new THREE.Group(), duoGroup = new THREE.Group(), mapURL = '', tab = 'stat', sel = 0, waveCtx = null;
  const itemCache = {};
  const body = document.getElementById('pBody'), sub = document.getElementById('pSub');

  async function itemModel(kind) {
    if (itemCache[kind]) return itemCache[kind];
    const o = kind === 'pistol' ? await propPick('service_pistol', ['service_pistol_pistol_a', 'service_pistol_slide_a', 'service_pistol_hammer_a', 'service_pistol_trigger_a'])
      : kind === 'mask' ? await prop('old_gas_mask') : kind === 'jerry' ? await prop('metal_jerrycan') : kind === 'radio' ? await prop('vintage_radio_transceiver') : await prop('Television_01');
    const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const wrap = new THREE.Group(); o.position.sub(c); wrap.add(o); wrap.scale.setScalar(1.6 / Math.max(s.x, s.y, s.z));
    return (itemCache[kind] = wrap);
  }

  function renderMap() {
    const w = ctx.wasteland, cx = roadX(-40) - 2, cz = -42, S = 105;
    const cam = new THREE.OrthographicCamera(-S, S, S, -S, 1, 600); cam.position.set(cx, 300, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz);
    const rt = new THREE.WebGLRenderTarget(1024, 1024); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const fog = w.scene.fog, bg = w.scene.background; w.scene.fog = null; w.scene.background = new THREE.Color('#000');
    renderer.setRenderTarget(rt); renderer.render(w.scene, cam); renderer.setRenderTarget(null);
    w.scene.fog = fog; w.scene.background = bg;
    const px = new Uint8Array(1024 * 1024 * 4); renderer.readRenderTargetPixels(rt, 0, 0, 1024, 1024, px); rt.dispose();
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); const img = g.createImageData(1024, 1024);
    for (let y = 0; y < 1024; y++) img.data.set(px.subarray((1023 - y) * 4096, (1024 - y) * 4096), y * 4096);
    g.putImageData(img, 0, 0); mapURL = c.toDataURL('image/jpeg', 0.85);
    // перевод мировых координат в проценты карты
    return (x, z) => [((x - cx) / (2 * S) + 0.5) * 100, ((z - cz) / (2 * S) + 0.5) * 100];
  }
  let mapXY;

  function mountHolo(el) { el.appendChild(holo.renderer.domElement); holo.el = el; holo._w = 0; }
  function showGroup(g) { [meGroup, duoGroup, itemRoot, klodGroup].forEach(x => x.visible = x === g); }

  async function setItem(i) {
    sel = i; itemRoot.clear(); itemRoot.add(await itemModel(ITEMS[i].kind));
  }

  function render() {
    document.querySelectorAll('#pTabs span').forEach(s => s.classList.toggle('on', s.dataset.t === tab));
    if (tab !== 'duo') sub_ = 0;
    sub.innerHTML = SUBS[tab].map((s, i) => `<span data-i="${i}" class="${i === sub_ ? 'on' : ''}">${s}</span>`).join('');
    sub.querySelectorAll('span').forEach(s => s.onclick = () => { if (tab === 'duo') { sub_ = +s.dataset.i; render(); } });
    body.className = 'pbody' + (tab === 'data' ? ' wide' : '');
    if (tab === 'stat') {
      body.innerHTML = `<div class="holo"><div class="view3d"></div>
        <div class="limb" style="left:6%;top:8%">ГОЛОВА<i><b style="width:100%"></b></i></div><div class="limb" style="right:6%;top:30%">ЛЕВАЯ РУКА · ПОКАЛЕЧЕНА<i><b style="width:22%"></b></i></div>
        <div class="limb" style="left:4%;top:34%">ПРАВАЯ РУКА<i><b style="width:90%"></b></i></div><div class="limb" style="left:8%;top:72%">ПРАВАЯ НОГА<i><b style="width:80%"></b></i></div>
        <div class="limb" style="right:8%;top:72%">ЛЕВАЯ НОГА<i><b style="width:100%"></b></i></div><div class="limb" style="right:10%;top:8%">ТОРС<i><b style="width:85%"></b></i></div></div>
        <div class="pinfo"><div class="big">ВАСЯ «РУЛЬ» · УР 7</div><table>
        <tr><td>Радиация</td><td>120 РАД ▮▯▯▯▯</td></tr><tr><td>Эффекты</td><td>Ядер-Кола: +ОД (2:40)</td></tr><tr><td>Зависимости</td><td>нет</td></tr>
        <tr><td>Карма</td><td>«Хулиган» −120</td></tr><tr><td>Розыск</td><td>Синдикат ☠☠</td></tr><tr><td>Тандем с Машей</td><td>▮▮▮▮▮▮▮▯▯▯ 70%</td></tr></table>
        <p>Левая рука покалечена: разброс +50%. Стимулятор в руку или попросите Машу — у неё перк «Санитар».</p>
        <p>▸ [Enter] Стимулятор (×5) &nbsp; ▸ [R] Попросить Машу</p></div>`;
      mountHolo(body.querySelector('.view3d')); showGroup(meGroup);
      holo.camera.position.set(0, 1.0, 4.6); holo.camera.lookAt(0, 0.92, 0);
    } else if (tab === 'inv') {
      body.innerHTML = `<div style="display:grid;grid-template-rows:auto 1fr;gap:10px"><div class="plist">${ITEMS.map((it, i) => `<div class="${i === sel ? 'sel' : ''}" data-i="${i}"><span>${i === 0 ? '■ ' : ''}${it.n}</span><span>${it.w} кг</span></div>`).join('')}</div>
        <div class="holo"><div class="view3d"></div></div></div><div class="pinfo" id="itemInfo"></div>`;
      body.querySelectorAll('.plist div').forEach(d => d.onclick = () => { body.querySelectorAll('.plist div').forEach(x => x.classList.remove('sel')); d.classList.add('sel'); setItem(+d.dataset.i); info(); });
      const info = () => { const it = ITEMS[sel]; document.getElementById('itemInfo').innerHTML = `<div class="big">${it.n.toUpperCase()}</div><table>${it.st.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}<tr><td>Вес / цена</td><td>${it.w} / ${it.v}</td></tr></table><p>${it.d}</p><p>▸ [Enter] Экипировать &nbsp; ▸ [R] Передать Маше &nbsp; ▸ [X] Выбросить</p>`; };
      info(); mountHolo(body.querySelector('.view3d')); showGroup(itemRoot); setItem(sel);
      holo.camera.position.set(0, 0.5, 3.2); holo.camera.lookAt(0, 0, 0);
    } else if (tab === 'data') {
      const mk = (x, z, t, cls = '') => { const [l, tp] = mapXY(x, z); return `<span class="mk ${cls}" style="left:${l}%;top:${tp}%">${t}</span>`; };
      body.innerHTML = `<div class="pmap"><img src="${mapURL}">${mk(roadX(0) - 1, 0, 'ВЫ')}${mk(roadX(-14) + 5, -14, 'МАША', 'p2')}${mk(roadX(-42) + 17, -42, 'АТОМ-ОЙЛ · бензин')}${mk(roadX(-18) - 16, -18, 'Лачуги · костёр')}${mk(roadX(-75) - 26, -75, 'Руины')}${mk(roadX(-6) - 6, -7, '☢')}</div>
        <div class="pinfo"><div class="big">СОЛНЕЧНЫЕ ХОЛМЫ · ШОССЕ 7</div><table><tr><td>Пожарный пикап</td><td>СЮЖЕТ</td></tr><tr><td>Пропавший брамин</td><td>ПОБОЧ.</td></tr><tr><td>Жуки едят склад</td><td>ЗАКАЗ ×2</td></tr></table>
        <p>Карта отрисована сверху из реальной сцены. Метки напарника и врагов синхронизируются по сети.</p><p>▸ [Z] Поставить метку — Маша увидит её на компасе.</p></div>`;
      if (holo.renderer.domElement.parentNode) holo.renderer.domElement.remove();
    } else if (tab === 'duo' && sub_ === 1) {
      const k = ctx.screens.hud.klod, st = k?.settings || {};
      const chat = (k?.log || []).slice(-6).map(l => `<div><span>${l.who}:</span> ${l.text.replace(/</g, '&lt;')}</div>`).join('') || '<div>пока тихо</div>';
      body.innerHTML = `<div class="holo"><div class="view3d"></div></div><div class="pinfo"><div class="big">К.Л.О.Д. · ${k?.online ? 'ЯДРО CLAUDE ОНЛАЙН' : 'АВТОНОМНЫЙ РЕЖИМ'}</div>
        <table><tr><td>Модель</td><td>${st.model || '—'}</td></tr><tr><td>Потрачено / лимит</td><td>$${(k?.usd || 0).toFixed(3)} / $${st.limitUsd}</td></tr>
        <tr><td>Болтливость</td><td class="pset">${['молчун', 'обычный', 'трещотка'].map((n, i) => `<span data-c="${i}" class="${st.chatty === i ? 'on' : ''}">${n}</span>`).join(' ')}</td></tr>
        <tr><td>Клод решает споры</td><td class="pset"><span data-d="1" class="${st.decidesDisputes ? 'on' : ''}">да</span> <span data-d="0" class="${st.decidesDisputes ? '' : 'on'}">нет</span></td></tr></table>
        <p>ПАМЯТЬ О БАНДЕ</p><div class="pmem">${(k?.memory || []).map((m, i) => `<div>${m.replace(/</g, '&lt;')} <span data-m="${i}">[стереть]</span></div>`).join('') || '<div>пусто</div>'}</div>
        <p>ПОСЛЕДНИЕ РЕПЛИКИ</p><div class="pchat">${chat}</div></div>`;
      body.querySelectorAll('[data-c]').forEach(e => e.onclick = () => { k.settings.chatty = +e.dataset.c; render(); });
      body.querySelectorAll('[data-d]').forEach(e => e.onclick = () => { k.settings.decidesDisputes = e.dataset.d === '1'; render(); });
      body.querySelectorAll('[data-m]').forEach(e => e.onclick = () => { k.memory.splice(+e.dataset.m, 1); render(); });
      mountHolo(body.querySelector('.view3d')); showGroup(klodGroup);
      holo.camera.position.set(0, 1.0, 4.6); holo.camera.lookAt(0, 0.92, 0);
    } else if (tab === 'duo') {
      body.innerHTML = `<div class="holo"><div class="view3d"></div></div><div class="pinfo"><div class="big">ВАСЯ + МАША · «СИНИЕ ПИЖАМЫ»</div><table>
        <tr><td>Общий кошелёк</td><td>3 420 крышек</td></tr><tr><td>Тандем-залпов</td><td>41</td></tr><tr><td>Подъёмов из нокдауна</td><td>Маша 23 · Вася 4</td></tr><tr><td>Машин в гараже</td><td>2 / 4</td></tr><tr><td>Репутация банды</td><td>«Отморозки» ▮▮▮▯▯</td></tr></table>
        <p>ДОСКА ПОЗОРА<br>☠ Вася — 9 раз задавил Машу. Снова.<br>☠ Маша — 14 смертей от своих гранат<br>☠ Вася — проиграл в «Девятку» 800 крышек</p></div>`;
      mountHolo(body.querySelector('.view3d')); showGroup(duoGroup);
      holo.camera.position.set(0, 1.0, 5.0); holo.camera.lookAt(0, 0.92, 0);
    } else if (tab === 'radio') {
      body.innerHTML = `<div class="plist"><div class="sel"><span>■ Волна Пустоши · DJ Кривой Лёня</span><span>96.6</span></div><div><span>Радио «Купол»</span><span>101.1</span></div><div><span>Сигнал бедствия (морзе)</span><span>77.7</span></div><div><span>Пиратская волна «Синих пижам»</span><span>—</span></div></div>
        <div><canvas class="wave" width="520" height="140"></canvas><div class="pinfo"><p>Сейчас: «Атомный твист» — оркестр Убежища 12, 2076</p><p>Далее: новости о вас. Лёня уже знает про бочку.</p></div></div>`;
      waveCtx = body.querySelector('canvas').getContext('2d');
      if (holo.renderer.domElement.parentNode) holo.renderer.domElement.remove();
    }
    if (tab !== 'radio') waveCtx = null;
  }

  document.querySelectorAll('#pTabs span').forEach(s => s.onclick = () => { tab = s.dataset.t; render(); });

  return {
    id: 'pip', background: 'hud', look: { bloom: 0.2, exposure: 0.9, vignette: 0.6 },
    async init() {
      holo = new MiniView(document.createElement('div'), { fov: 28, env: false });
      holoMat = holoMaterial(); holo.scene.overrideMaterial = holoMat;
      holo.scene.add(new THREE.AmbientLight('#fff', 0.2));
      me = await hero(P1, { anim: 'idle', weapon: true }); meGroup.add(me.root);
      const m2 = await hero(P1, { anim: 'pistolIdle', weapon: true }); m2.root.position.x = -0.55; m2.root.rotation.y = 0.3;
      buddy = await hero(P2, { anim: 'talk' }); buddy.root.position.x = 0.55; buddy.root.rotation.y = -0.3;
      duoGroup.add(m2.root, buddy.root); this._m2 = m2;
      klodHolo = await hero(KLOD, { anim: 'idle', weapon: true }); klodGroup.add(klodHolo.root);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.012, 6, 80), new THREE.MeshBasicMaterial()); ring.rotation.x = Math.PI / 2; meGroup.add(ring);
      holo.scene.add(meGroup, duoGroup, itemRoot, klodGroup);
      mapXY = renderMap();
      render();
    },
    enter() { tab = tab || 'stat'; render(); },
    leave() {},
    keydown(e) {
      const order = ['stat', 'inv', 'data', 'duo', 'radio'];
      if (e.key === 'q' || e.key === 'Q') { tab = order[(order.indexOf(tab) + 4) % 5]; render(); }
      if (e.key === 'e' || e.key === 'E') { tab = order[(order.indexOf(tab) + 1) % 5]; render(); }
    },
    update(t, dt) {
      ctx.screens.hud.update(t, dt);
      holoMat.userData.u.uTime.value = t;
      me.update(dt); buddy.update(dt); this._m2.update(dt); klodHolo?.update(dt); klodGroup.rotation.y = Math.sin(t * 0.4) * 0.6;
      meGroup.rotation.y = Math.sin(t * 0.4) * 0.6; itemRoot.rotation.y = t * 0.6; duoGroup.rotation.y = Math.sin(t * 0.3) * 0.25;
      if (holo.renderer.domElement.parentNode) holo.render();
      if (waveCtx) {
        const c = waveCtx, W = 520, H = 140; c.clearRect(0, 0, W, H); c.strokeStyle = '#ffb000'; c.lineWidth = 2; c.shadowColor = '#ffb000'; c.shadowBlur = 8; c.beginPath();
        for (let x = 0; x < W; x++) { const y = H / 2 + Math.sin(x * 0.05 + t * 6) * 22 * Math.sin(t * 1.3 + x * 0.008) + Math.sin(x * 0.23 + t * 11) * 8; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      }
    },
  };
}
