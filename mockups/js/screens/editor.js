// 2. Редактор персонажа: медотсек убежища, живой 3D-персонаж, компактная панель, напарник в мини-окне.
import * as THREE from 'three';
import { createCharacter, SKIN_TONES, HAIR_COLORS, TRIM_COLORS, HAIRSTYLES } from '../character.js';
import { P1, P2, MiniView } from '../cast.js';

const SUITS = [['#2d5fb0', 'Классика 67'], ['#33466e', 'Ночная смена'], ['#6d6a3c', 'Техотсек'], ['#7a2e2a', 'Медблок']];
const STATS = [
  ['СИЛ', 'Сила', 'Урон в ближнем бою, переносимый вес, переноска напарника бегом.'],
  ['ВОС', 'Восприятие', 'Обнаружение врагов, точность, шанс в Прицел-Пульсе.'],
  ['ВЫН', 'Выносливость', 'Здоровье, бег, сопротивление радиации.'],
  ['ИНТ', 'Интеллект', 'Очки навыков за уровень, терминалы, крафт.'],
  ['ХАР', 'Харизма', 'Цены, убеждение, бонусы напарнику рядом.'],
  ['ЛОВ', 'Ловкость', 'Очки действия, перезарядка, скрытность.'],
  ['УДЧ', 'Удача', 'Криты, лут, азартные игры, «Монетка судьбы».'],
];
const SKILLS = [['Лёгкое оружие', 'ЛОВ'], ['Тяжёлое оружие', 'ВЫН'], ['Энергооружие', 'ВОС'], ['Рукопашный бой', 'СИЛ'], ['Взрывчатка', 'ВОС'], ['Взлом', 'ВОС'], ['Наука', 'ИНТ'],
  ['Ремонт', 'ИНТ'], ['Медицина', 'ИНТ'], ['Скрытность', 'ЛОВ'], ['Красноречие', 'ХАР'], ['Торговля', 'ХАР'], ['Выживание', 'ВЫН'], ['Вождение', 'ЛОВ']];
const BACKGROUNDS = [
  ['Сын инженера', '+10 Ремонт, ключ-карта техотсека'], ['Хулиган из блока Б', '+10 Рукопашный бой, кастет'], ['Отличник', '+10 Наука, +5% опыта'],
  ['Дитя кухни', '+10 Выживание, 3 «Тушёнки Купол»'], ['Помощник охраны', '+10 Лёгкое оружие, охрана медлит'], ['Подкидыш с поверхности', '+5% сопр. радиации, пароль от терминала'],
];

export default function editorScreen(ctx) {
  const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 100);
  const st = { ...P1, suit: SUITS[0][0], num: '67', dirt: 0.15, stats: { СИЛ: 6, ВОС: 5, ВЫН: 6, ИНТ: 4, ХАР: 4, ЛОВ: 7, УДЧ: 3 }, pool: 0, tags: new Set(['Лёгкое оружие', 'Вождение', 'Ремонт']), bg: 0, tab: 'body', voice: 'mid', gait: 'swag', pose: 'idle' };
  let ch = null, buildToken = 0, yaw = 0.25, dist = 4.2, face = false, partner, pv;
  const panel = document.getElementById('edPanel');

  async function rebuild() {
    const token = ++buildToken;
    const next = await createCharacter({ ...st, anim: st.pose, dirt: st.dirt });
    if (token !== buildToken) { next.dispose(); return; }
    if (ch) ch.dispose();
    ch = next; ch.root.position.copy(ctx.vault.podium.position).setY(0.16); if (ctx.current?.id === 'editor') ctx.vault.scene.add(ch.root);
  }
  const live = p => { Object.assign(st, p); ch?.set(p); renderDerived(); };

  // ---------- построение панели ----------
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  function slider(label, key, min, max, step, fmt = v => v.toFixed(2)) {
    const f = h('div', 'field'); const l = h('label', '', `${label} <b>${fmt(st[key])}</b>`); const i = h('input'); i.type = 'range'; Object.assign(i, { min, max, step, value: st[key] });
    i.oninput = () => { live({ [key]: +i.value }); l.querySelector('b').textContent = fmt(+i.value); };
    f.append(l, i); return f;
  }
  function swatches(label, key, list, rebuildOn = false) {
    const f = h('div', 'field', `<label>${label}</label>`); const w = h('div', 'swatches');
    list.forEach(c => { const s = h('i'); s.style.background = Array.isArray(c) ? c[0] : c; const v = Array.isArray(c) ? c[0] : c; if (st[key] === v) s.className = 'on'; if (Array.isArray(c)) s.title = c[1];
      s.onclick = () => { w.querySelectorAll('i').forEach(x => x.classList.remove('on')); s.classList.add('on'); if (rebuildOn) { st[key] = v; rebuild(); } else live({ [key]: v }); }; w.append(s); });
    f.append(w); return f;
  }
  function seg(label, key, opts, onPick) {
    const f = h('div', 'field', `<label>${label}</label>`); const w = h('div', 'seg');
    opts.forEach(([v, t]) => { const b = h('button', st[key] === v ? 'on' : '', t); b.onclick = () => { w.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); onPick(v); }; w.append(b); });
    f.append(w); return f;
  }
  function chips(label, key, opts, onPick) {
    const f = h('div', 'field', `<label>${label}</label>`); const w = h('div', 'chips');
    opts.forEach(([v, t]) => { const b = h('button', st[key] === v ? 'on' : '', t); b.onclick = () => { w.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); onPick(v); }; w.append(b); });
    f.append(w); return f;
  }

  const PAGES = {
    body: () => [h('h3', '', 'ТЕЛО'),
      seg('Тип фигуры', 'sex', [['m', 'Мужской'], ['f', 'Женский']], v => { st.sex = v; st.hair = HAIRSTYLES[v][0][0]; if (v === 'f') st.beard = false; rebuild(); renderPage(); }),
      slider('Рост', 'height', 0.92, 1.08, 0.01), slider('Телосложение', 'build', 0, 1, 0.01),
      swatches('Тон кожи', 'skin', SKIN_TONES),
      h('h3', '', 'ХАРАКТЕР'),
      chips('Голос (крики, эмоции)', 'voice', [['low', 'Низкий'], ['mid', 'Средний'], ['high', 'Высокий'], ['rasp', 'Хриплый']], v => { st.voice = v; }),
      chips('Походка', 'gait', [['norm', 'Обычная'], ['swag', 'Развязная'], ['army', 'Строевая'], ['tip', 'На цыпочках']], v => { st.gait = v; }),
      chips('Поза на подиуме', 'pose', [['idle', 'Стоит'], ['pistolIdle', 'С оружием'], ['dance', 'Танец'], ['talk', 'Болтает']], v => { st.pose = v; ch?.play(v); }),
      h('div', 'statdesc', 'Голос и походка видны напарнику: по ним вас узнают издалека, даже в одинаковых комбинезонах.')],
    hair: () => [h('h3', '', 'ВОЛОСЫ'),
      chips('Причёска', 'hair', HAIRSTYLES[st.sex], v => { st.hair = v; rebuild(); }),
      swatches('Цвет', 'hairColor', HAIR_COLORS),
      ...(st.sex === 'm' ? [seg('Борода', 'beard', [[false, 'Нет'], [true, 'Есть']], v => { st.beard = v; rebuild(); })] : [])],
    suit: () => [h('h3', '', 'КОМБИНЕЗОН'),
      swatches('Ткань', 'suit', SUITS), swatches('Окантовка — ваш цвет в игре', 'trim', TRIM_COLORS),
      (() => { const f = h('div', 'field', '<label>Номер на спине</label>'); const i = h('input'); i.value = st.num; i.maxLength = 3;
        i.style.cssText = 'width:100%;font:500 15px var(--h);background:rgba(0,0,0,.35);color:var(--tx);border:1px solid var(--line2);padding:4px 8px';
        i.oninput = () => live({ num: i.value }); f.append(i); return f; })(),
      slider('Потёртость', 'dirt', 0, 1, 0.01)],
    special: () => {
      const out = [h('h3', '', 'ПРОФИЛЬ'), h('div', 'pool', `Свободные очки: ${st.pool}`)];
      const desc = h('div', 'statdesc', 'Наведите на характеристику.');
      STATS.forEach(([k, n, d]) => {
        const r = h('div', 'statrow'); r.innerHTML = `<b title="${n}">${k}</b><div class="pips">${Array.from({ length: 10 }, (_, i) => `<i class="${i < st.stats[k] ? 'on' : ''}"></i>`).join('')}</div><button>−</button><span>${st.stats[k]}</span><button>+</button>`;
        const [m, p] = r.querySelectorAll('button');
        m.onclick = () => { if (st.stats[k] > 1) { st.stats[k]--; st.pool++; renderPage(); renderDerived(); } };
        p.onclick = () => { if (st.stats[k] < 10 && st.pool > 0) { st.stats[k]++; st.pool--; renderPage(); renderDerived(); } };
        r.onmouseenter = () => desc.innerHTML = `<b style="color:var(--acc2)">${n}.</b> ${d}`;
        out.push(r);
      });
      out.push(desc); return out;
    },
    skills: () => {
      const out = [h('h3', '', `НАВЫКИ · профильные ${st.tags.size}/3`)];
      SKILLS.forEach(([n, a]) => { const v = 2 + 2 * st.stats[a] + Math.ceil(st.stats['УДЧ'] / 2) + (st.tags.has(n) ? 15 : 0);
        const r = h('div', 'skill' + (st.tags.has(n) ? ' tag2' : ''), `<span>${st.tags.has(n) ? '★ ' : ''}${n}<em>${a}</em></span><span>${v}</span>`);
        r.onclick = () => { if (st.tags.has(n)) st.tags.delete(n); else if (st.tags.size < 3) st.tags.add(n); renderPage(); }; out.push(r); });
      out.push(h('div', 'statdesc', 'Проверки навыков берутся у лучшего из вас двоих рядом — договоритесь о ролях.'));
      return out;
    },
    bg: () => [h('h3', '', 'ПРЕДЫСТОРИЯ'), ...BACKGROUNDS.map(([n, d], i) => { const c = h('div', 'bgcard' + (st.bg === i ? ' on' : ''), `<b>${n}</b><div>${d}</div>`); c.onclick = () => { st.bg = i; renderPage(); }; return c; })],
  };
  function renderPage() { panel.innerHTML = ''; panel.append(...PAGES[st.tab]()); }
  function renderDerived() {
    const s = st.stats;
    document.getElementById('edDerived').innerHTML = [['ХП', 100 + 20 * s['ВЫН']], ['ОД', 60 + 4 * s['ЛОВ']], ['Вес', 150 + 10 * s['СИЛ'] + ' кг'], ['Навыки/ур.', 10 + s['ИНТ']], ['Крит', s['УДЧ'] + '%'], ['Сопр. рад.', s['ВЫН'] * 2 + '%']]
      .map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join('');
  }
  const tabs = [...document.querySelectorAll('#edRail button')];
  tabs.forEach(b => b.onclick = () => { tabs.forEach(x => x.classList.remove('on')); b.classList.add('on'); st.tab = b.dataset.p; renderPage(); });

  // ---------- управление камерой ----------
  let drag = null;
  const canvas = () => ctx.renderer.domElement;
  const onDown = e => { if (ctx.current?.id === 'editor') drag = e.clientX; };
  const onMove = e => { if (drag !== null) { yaw += (e.clientX - drag) * 0.008; drag = e.clientX; } };
  const onUp = () => drag = null;
  const onWheel = e => { if (ctx.current?.id === 'editor' && e.target === canvas()) dist = THREE.MathUtils.clamp(dist + e.deltaY * 0.002, 1.1, 5.5); };

  return {
    id: 'editor', camera, look: { bloom: 0.3, exposure: 1.05, vignette: 0.5 },
    async init() {
      await rebuild();
      renderPage(); renderDerived();
      pv = new MiniView(document.getElementById('partnerView'), { fov: 26 });
      partner = await createCharacter({ ...P2, anim: 'idle' });
      pv.scene.add(partner.root);
      const key = new THREE.DirectionalLight('#fff', 2.2); key.position.set(1, 2, 3); pv.scene.add(key);
      pv.camera.position.set(0, 1.0, 4.3); pv.camera.lookAt(0, 0.92, 0);
      canvas().addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('wheel', onWheel, { passive: true });
    },
    enter() { ctx.vault.setMode('medbay'); this.scene = ctx.vault.scene; if (ch) ctx.vault.scene.add(ch.root); },
    leave() { ch?.root.removeFromParent(); },
    keydown(e) {
      if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') { face = !face; dist = face ? 1.15 : 4.2; }
      if (e.key === 'q' || e.key === 'Q') yaw -= 0.3;
      if (e.key === 'e' || e.key === 'E') yaw += 0.3;
      if (e.key === 'r' || e.key === 'R') {
        Object.assign(st, { sex: Math.random() < 0.5 ? 'm' : 'f', skin: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)], hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
          trim: TRIM_COLORS[Math.floor(Math.random() * TRIM_COLORS.length)], build: Math.random(), height: 0.94 + Math.random() * 0.12 });
        st.hair = HAIRSTYLES[st.sex][Math.floor(Math.random() * HAIRSTYLES[st.sex].length)][0]; st.beard = st.sex === 'm' && Math.random() < 0.5;
        rebuild(); renderPage();
      }
      if (e.key === 'Tab') { e.preventDefault(); const i = tabs.findIndex(t => t.classList.contains('on')); tabs[(i + 1) % tabs.length].click(); }
    },
    update(t, dt) {
      ch?.update(dt); partner?.update(dt); pv?.render();
      const target = ctx.vault.podium.position;
      const ty = THREE.MathUtils.lerp(1.08, 1.68, THREE.MathUtils.smoothstep(4.2 - dist, 0, 2.8));
      camera.position.set(target.x + Math.sin(yaw) * dist, ty + 0.04, target.z + Math.cos(yaw) * dist);
      camera.lookAt(target.x, ty, target.z);
      // центр свободной области между левой и правой панелями
      const W = innerWidth, H = innerHeight, cx = (420 + (W - 300)) / 2;
      camera.setViewOffset(W, H, W / 2 - cx, 0, W, H);
    },
  };
}
