// Окна хаба Ржавый Брод (M5): торговец, доска заказов, верстак. Открываются по E (сервер присылает 'panel'),
// закрываются Esc или если отойти. Все цены и проверки — на сервере (packages/shared/src/economy.ts), здесь только вид и кнопки.
import { Fragment, useEffect, useState } from 'react';
import { ITEMS, CAT_NAMES, SHOPS, JOBS, SALVAGE, RECIPES, MODS, slotName, gunMods, weaponOf, WEAPONS, WEAPON_IDS, INTERACT, buyPrice, sellPrice, canSellTo, lotSize, hasItems, skillValue, radCurePrice,
  type ItemCat, type Inv } from '@db/shared';
import { net } from './net';
import { kb, keyText, nativeCode } from './input';
import { myProfile } from './prog';
import { NeonPanel, StockPanel } from './baseView';
import { MirrorPanel } from './Mirror';
import { ItemIcon } from './icons';
import { sfx } from './sfx';

const CATS: ItemCat[] = ['weapon', 'ammo', 'aid', 'part', 'junk', 'money'];
const sortIds = (ids: string[]) => ids.filter(id => ITEMS[id]).sort((a, b) => CATS.indexOf(ITEMS[a].cat) - CATS.indexOf(ITEMS[b].cat) || ITEMS[a].name.localeCompare(ITEMS[b].name));
const costText = (c: Inv) => Object.entries(c).map(([id, n]) => `${ITEMS[id]?.name ?? id}${n > 1 ? ` ×${n}` : ''}`).join(', ');

/** Точка, у которой открыто окно: для торгобота — событие */
function panelPoint(): [number, number] | null {
  const p = net.panel; if (!p) return null;
  if (p.kind === 'loot') return net.lootBox ? [net.lootBox.x, net.lootBox.z] : [net.me.x, net.me.z];
  if (p.kind === 'shop' && p.id === 'robot') return net.quest.ev ? [net.quest.ev.x, net.quest.ev.z] : null;
  // предметы базы: сундук, свой верстак, вывеска
  if (p.kind === 'neon' || p.kind === 'stock' || p.kind === 'bench') { let best: [number, number] | null = null, bd = 4.5; for (const q of net.base.pieces.values()) { const d = Math.hypot(q.x - net.me.x, q.z - net.me.z); if ((p.kind === 'neon' ? q.id === +p.id : q.t === (p.kind === 'stock' ? 'chest' : 'bench')) && d < bd) { bd = d; best = [q.x, q.z]; } } if (best) return best; }
  const it = INTERACT.find(i => p.kind === 'shop' ? i.shop === p.id : i.id === p.id);
  return it ? [it.x, it.z] : null;
}

export function HubPanel() {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      force(n => n + 1);
      const pt = panelPoint();
      if (net.panel && (!pt || Math.hypot(net.me.x - pt[0], net.me.z - pt[1]) > 4.5)) net.closePanel();   // отошли — окно закрылось
    }, 200);
    // Esc или E, как у обыска; E, набранная в поле ввода, — просто буква. Перехват — чтобы то же нажатие не открыло окно снова
    const k = (e: KeyboardEvent) => {
      if (!net.panel || e.repeat) return; const typing = !!(e.target as HTMLElement)?.closest?.('input, textarea');
      if (e.code === 'Escape' || (nativeCode(e) === 'KeyE' && !typing)) { net.closePanel(); e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', k, true);
    return () => { clearInterval(t); window.removeEventListener('keydown', k, true); };
  }, []);
  useEffect(() => { if (net.panel && document.pointerLockElement) document.exitPointerLock(); }, [net.panel]);
  const p = net.panel; if (!p || p.kind === 'zavtra') return null;   // у окон «Прогресса» своя подложка (ZavtraPanel.tsx): вторая затемняла игру под плашкой ставки
  return (
    <div className={p.kind === 'mirror' ? 'hubwrap left' : 'hubwrap'}>
      {p.kind === 'mirror' && <MirrorPanel />}
      {p.kind === 'loot' && <LootPanel />}
      {p.kind === 'shop' && <ShopPanel id={p.id} />}
      {p.kind === 'board' && <BoardPanel />}
      {p.kind === 'bench' && <BenchPanel />}
      {p.kind === 'stock' && <StockPanel />}
      {p.kind === 'neon' && <NeonPanel id={p.id} />}
    </div>
  );
}

/** Обыск: слева — что лежит, по строке на предмет; клик — забрать всю стопку, «1» — одну штуку */
function LootPanel() {
  const b = net.lootBox, left = b ? sortIds(Object.keys(b.items)).concat(Object.keys(b.items).filter(k => !ITEMS[k])) : [];
  const total = left.reduce((s, k) => s + (ITEMS[k]?.w ?? 0) * b!.items[k], 0), over = net.inv.weight + total > net.inv.limit;
  const all = () => { if (b) { net.loot(b.id); sfx('pickup'); } net.closePanel(); }, take = (k: string, n = 0) => { net.lootTake(b!.id, k, n); sfx('pickup'); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const c = nativeCode(e); if (c === 'KeyZ') { e.preventDefault(); all(); } else if (c === 'KeyE' && !e.repeat) net.closePanel(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  useEffect(() => { if (b && !left.length) { const t = setTimeout(() => net.closePanel(), 350); return () => clearTimeout(t); } }, [b, left.length]);
  if (!b) return null;
  return (
    <div className="panel hub lootbox">
      <header>{b.name.toUpperCase()}{b.foreign && <span className="tag warn">ЧУЖОЕ</span>}</header>
      {b.note && <p className="lootnote">{b.note}</p>}
      <div className="hublist">
        {left.map(k => <div key={k} className="hrow2 lootrow" onClick={() => take(k)} title={ITEMS[k]?.desc}>
          <span className="lootname"><ItemIcon id={k} size={34} /><span>{ITEMS[k]?.name ?? k}<em>{ITEMS[k]?.w ? `${(ITEMS[k].w * b.items[k]).toFixed(1)} кг` : 'без веса'}{(net.inv.items[k] ?? 0) > 0 ? ` · у вас ${net.inv.items[k]}` : ''}</em></span></span>
          <b>×{b.items[k]}</b>
          <span className="two">{b.items[k] > 1 && <button onClick={e => { e.stopPropagation(); take(k, 1); }}>1 ШТ.</button>}<button onClick={e => { e.stopPropagation(); take(k); }}>ВЗЯТЬ</button></span>
        </div>)}
        {!left.length && <p className="muted">Пусто.</p>}
      </div>
      <footer><button className="on" disabled={!left.length} onClick={all}>Взять всё<kbd>{kb('KeyZ')}</kbd></button><button onClick={() => net.closePanel()}>Закрыть<kbd>{kb('KeyE')}</kbd></button><span className={over ? 'muted bad' : 'muted'}>Вес: {net.inv.weight.toFixed(1)} из {net.inv.limit}{total ? ` · здесь ${total.toFixed(1)}` : ''}</span></footer>
    </div>
  );
}

/** Лавка: слева — товар или ваши вещи строками, справа — карточка выбранного: что это, сколько брать и во что встанет */
function ShopPanel({ id }: { id: string }) {
  const def = SHOPS[id], s = net.shop, prof = myProfile(), inv = net.inv.items;
  const [sell, setSell] = useState(false), [cat, setCat] = useState<ItemCat | ''>(''), [sel, setSel] = useState(''), [want, setWant] = useState(1);
  if (!def) return null;
  const caps = inv.caps ?? 0, till = s?.caps ?? 0, disc = s?.disc ?? 0, rads = net.vitals.rads, cureCost = radCurePrice(rads, prof, disc);
  const stock = sell ? inv : s?.items ?? {}, price = (k: string) => (sell ? sellPrice(k, prof, def) : buyPrice(k, prof, disc)) * lotSize(k), count = (k: string) => Math.floor((stock[k] ?? 0) / lotSize(k));
  const all = sortIds(Object.keys(stock).filter(k => count(k) > 0 && (!sell || canSellTo(def, k)))), cats = CATS.filter(c => all.some(k => ITEMS[k].cat === c)), list = all.filter(k => !cat || !cats.includes(cat) || ITEMS[k].cat === cat);
  const cur = list.includes(sel) ? sel : list[0], purse = sell ? till : caps, max = cur ? Math.max(0, Math.min(50, count(cur), price(cur) ? Math.floor(purse / price(cur)) : 50)) : 0, n = Math.max(1, Math.min(want, Math.max(1, max)));
  const deal = (k: string, q: number) => { net.trade(id, k, q, sell); sfx('ui'); }, side = (v: boolean) => { setSell(v); setCat(''); setSel(''); setWant(1); };
  const junk = all.filter(k => ITEMS[k].cat === 'junk'), junkSum = junk.reduce((q, k) => q + price(k) * count(k), 0), it = cur ? ITEMS[cur] : null, lot = cur ? lotSize(cur) : 1;
  const heavy = !sell && it && net.inv.weight + it.w * n * lot > net.inv.limit;
  return (
    <div className="panel hub shop">
      <header>{def.name.toUpperCase()}<span className="purses"><span>у вас <b>{caps}</b></span><span>в кассе <b>{s ? till : '…'}</b></span></span></header>
      {id === 'bint' && <div className="docbar"><span>Вывод радиации · у вас {rads} из 1000 рад</span><button disabled={rads <= 0 || caps < cureCost} onClick={() => net.docCure()}>{rads <= 0 ? 'Вы чисты' : `Прокапать за ${cureCost} кр.`}</button></div>}
      <div className="shopbar">
        <button className={sell ? '' : 'on'} onClick={() => side(false)}>Купить</button><button className={sell ? 'on' : ''} onClick={() => side(true)}>Продать</button>
        {cats.length > 1 && <span className="shopcats"><button className={cat ? '' : 'on'} onClick={() => setCat('')}>всё</button>{cats.map(c => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{CAT_NAMES[c].toLowerCase()}</button>)}</span>}
      </div>
      <div className="shopcols">
        <div className="hublist">
          {list.map(k => <div key={k} className={`shoprow${k === cur ? ' on' : ''}${price(k) > purse ? ' poor' : ''}`} onClick={() => { if (k !== cur) setWant(1); setSel(k); }} onDoubleClick={() => deal(k, 1)}>
            <ItemIcon id={k} size={30} /><span>{ITEMS[k].name}{lotSize(k) > 1 ? ` ×${lotSize(k)}` : ''}</span><em>{count(k)} шт.</em><b>{price(k)} кр.</b></div>)}
          {!list.length && <p className="muted">{!s ? 'Загрузка…' : sell ? `Этому торговцу нечего предложить. Берёт: ${def.buys.map(c => CAT_NAMES[c as ItemCat]?.toLowerCase()).join(', ')}.` : 'Всё раскупили. Товар подвезут завтра.'}</p>}
        </div>
        {it && cur ? <div className="shopcard">
          <div className="shophead"><ItemIcon id={cur} size={72} /><div><h3>{it.name}</h3><span>{CAT_NAMES[it.cat].toLowerCase()} · {it.w ? `${it.w} кг` : 'без веса'}</span></div></div>
          <p>{keyText(it.desc)}</p>
          <dl><dt>{sell ? 'У вас' : 'На прилавке'}</dt><dd>{count(cur) * lot} шт.</dd>{!sell && <><dt>У вас уже есть</dt><dd>{inv[cur] ?? 0} шт.</dd></>}<dt>Цена{lot > 1 ? ` за ${lot} шт.` : ''}</dt><dd>{price(cur)} кр.{!sell && disc > 0 ? ` · скидка ${Math.round(disc * 100)}%` : ''}</dd></dl>
          <div className="shopqty"><button disabled={n <= 1} onClick={() => setWant(n - 1)}>−</button><input type="range" min={1} max={Math.max(1, max)} value={n} disabled={max < 2} onChange={e => setWant(+e.target.value)} /><button disabled={n >= max} onClick={() => setWant(n + 1)}>+</button><b>{n * lot} шт.</b></div>
          <button className="deal" disabled={!s || max < 1} onClick={() => deal(cur, n)}>{max < 1 ? (sell ? 'В кассе не хватает крышек' : `Не хватает ${price(cur) - caps} кр.`) : `${sell ? 'Продать' : 'Купить'} за ${price(cur) * n} кр.`}</button>
          <p className="muted small">{heavy ? 'Будет перегруз: побежите медленнее.' : max >= 1 ? `Останется ${sell ? caps + price(cur) * n : caps - price(cur) * n} кр.` : ''}</p>
        </div> : <div className="shopcard" />}
      </div>
      <footer>{sell && junk.length > 0 && <button disabled={till < 1} onClick={() => { for (const k of junk) net.trade(id, k, count(k), true); sfx('ui'); }}>Продать весь хлам · {junkSum} кр.</button>}
        <span className="muted">Торговля {skillValue(prof, 'Торговля')}, ХАР {prof.stats['ХАР']} — чем выше, тем лучше цены</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div>
  );
}

/** Что нужно: картинка, название, сколько есть и сколько надо */
function Needs({ cost, title }: { cost: Inv; title: string }) {
  const inv = net.inv.items;
  return <div className="needs"><h4>{title}</h4>{Object.entries(cost).map(([id, n]) => <div key={id} className={(inv[id] ?? 0) >= n ? '' : 'lack'}><ItemIcon id={id} size={26} /><span>{ITEMS[id]?.name ?? id}</span><b>{(inv[id] ?? 0) >= n ? `${n} шт.` : `${inv[id] ?? 0} из ${n}`}</b></div>)}</div>;
}
const JOB_KIND: Record<string, string> = { clear: 'зачистка', deliver: 'доставка', fetch: 'сбор', bounty: 'награда за голову' };
const JOB_ICON: Record<string, string> = { clear: 'pistol10', deliver: 'parcel', fetch: 'fuse', bounty: 'caps' };
const WINDS = ['на север', 'на северо-восток', 'на восток', 'на юго-восток', 'на юг', 'на юго-запад', 'на запад', 'на северо-запад'];
/** Куда идти по заказу, от места игрока */
function jobWhere(def: (typeof JOBS)[number]) {
  if (def.kind === 'fetch') return 'сдать здесь, у доски';
  const sp = def.spawn, hermit = INTERACT.find(i => i.id === 'hermit' || i.npc === 'hermit'), [x, z] = sp ? [sp.reduce((s, q) => s + q[1], 0) / sp.length, sp.reduce((s, q) => s + q[2], 0) / sp.length] : hermit ? [hermit.x, hermit.z] : [417, 141];
  const dx = x - net.me.x, dz = z - net.me.z; return `${Math.round(Math.hypot(dx, dz) / 10) * 10} м ${WINDS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8]}`;
}
/** Доска заказов: слева — листки, справа — выбранный: что сделать, куда идти, что дадут */
function BoardPanel() {
  const jobs = net.quest.jobs ?? [], inv = net.inv.items, [sel, setSel] = useState('');
  const state = (id: string) => jobs.find(j => j.id === id)?.state ?? 'open', rank = { active: 0, open: 1, done: 2 } as Record<string, number>, list = [...JOBS].sort((a, b) => rank[state(a.id)] - rank[state(b.id)]);
  const def = list.find(j => j.id === sel) ?? list[0], st = state(def.id), ready = !def.need || hasItems(inv, def.need);
  const [text, from] = def.text.split(' — '), act = (a: 'take' | 'turnin') => { net.job(def.id, a); sfx('ui'); };
  return (
    <div className="panel hub shop board">
      <header>ДОСКА ЗАКАЗОВ<span className="purses"><span>Ржавый Брод</span><span>в работе <b>{jobs.filter(j => j.state === 'active').length}</b></span></span></header>
      <div className="shopcols">
        <div className="hublist">{list.map(j => { const q = state(j.id); return <div key={j.id} className={`shoprow${j === def ? ' on' : ''}${q === 'done' ? ' poor' : ''}`} onClick={() => setSel(j.id)}>
          <ItemIcon id={JOB_ICON[j.kind]} size={30} /><span>{j.title.replace(/^[^:]+: /, '').replace(/^./, c => c.toUpperCase())}</span><em>{q === 'active' ? 'в работе' : q === 'done' ? 'сделано' : JOB_KIND[j.kind]}</em><b>{j.caps} кр.</b></div>; })}</div>
        <div className="shopcard">
          <div className="shophead"><ItemIcon id={JOB_ICON[def.kind]} size={72} /><div><h3>{def.title.replace(/^[^:]+: /, '').replace(/^./, c => c.toUpperCase())}</h3><span>{JOB_KIND[def.kind]}{from ? ` · просит ${from.replace(/\.$/, '')}` : ''}</span></div></div>
          <p>{text}</p>
          {def.need && <Needs cost={def.need} title="Принести" />}
          <dl><dt>Куда</dt><dd>{jobWhere(def)}</dd><dt>Награда каждому</dt><dd>{def.caps} кр. и {def.xp} опыта</dd></dl>
          <button className="deal" disabled={st === 'done' || (st === 'active' && (!def.need || !ready))} onClick={() => act(st === 'open' ? 'take' : 'turnin')}>
            {st === 'open' ? 'Взять заказ' : st === 'done' ? 'Выполнено' : def.need ? (ready ? 'Сдать и получить награду' : 'Ещё не всё собрано') : 'Заказ в работе'}</button>
          <p className="muted small">{st === 'open' ? 'Место появится на компасе и карте у всего отряда.' : st === 'done' ? 'Новый заказ повесят минут через десять.' : def.kind === 'deliver' ? 'Посылка у того, кто взял заказ.' : def.need ? 'Сдать может любой из отряда.' : 'Засчитается, когда не останется ни одного врага. Возвращаться к доске не нужно.'}</p>
        </div>
      </div>
      <footer><span className="muted">Заказы общие на отряд, награду получает каждый</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div>
  );
}

type BTab = 'salvage' | 'chem' | 'mods';
/** Верстак: слева — моды, рецепты или хлам, справа — выбранное: что изменится, что нужно и одна кнопка */
function BenchPanel() {
  const [tab, setTab] = useState<BTab>('mods'), [sel, setSel] = useState('');
  const inv = net.inv.items, prof = myProfile(), mods = net.inv.mods ?? {};
  const guns = WEAPON_IDS.filter(w => inv[w]), [pickGun, setGun] = useState(net.vitals.weapon || 'pistol10');
  const gid = guns.includes(pickGun) ? pickGun : guns[0] ?? 'pistol10', gun = weaponOf(gid, mods);
  const skillOk = (s: [string, number]) => skillValue(prof, s[0]) >= s[1], can = (r: { skill: [string, number]; cost: Inv }) => skillOk(r.skill) && hasItems(inv, r.cost);
  const modList = gunMods(gid), junk = sortIds(Object.keys(inv).filter(k => SALVAGE[k] && inv[k] > 0)), parts = sortIds(Object.keys(inv).filter(k => ITEMS[k]?.cat === 'part' && inv[k] > 0));
  const ids = tab === 'mods' ? modList.map(m => m.id) : tab === 'chem' ? RECIPES.map(r => r.id) : junk, cur = ids.includes(sel) ? sel : ids[0];
  const mod = tab === 'mods' ? modList.find(m => m.id === cur) : undefined, rec = tab === 'chem' ? RECIPES.find(r => r.id === cur) : undefined, on = !!mod && mods[mod.slot] === mod.id;
  const skill = (s: [string, number]) => <dl><dt>Навык «{s[0]}»</dt><dd className={skillOk(s) ? '' : 'bad'}>{s[1] ? `нужно ${s[1]}, у вас ${skillValue(prof, s[0])}` : 'не нужен'}</dd></dl>;
  const go = (f: () => void) => { f(); sfx('ui'); }, next = mod ? weaponOf(gid, { ...mods, [mod.slot]: on ? undefined : mod.id } as typeof mods) : gun;
  const stats: [string, number, number, (v: number) => string, 1 | -1][] = [['Урон', gun.dmg, next.dmg, v => v.toFixed(1), 1], ['Магазин', gun.mag, next.mag, v => `${v}`, 1], ['Разброс', gun.spread, next.spread, v => `${(v * 1000).toFixed(0)}`, -1], ['Перезарядка', gun.reload, next.reload, v => `${v.toFixed(1)} с`, -1]];
  const why = (r: { skill: [string, number]; cost: Inv }, ok: string) => !skillOk(r.skill) ? `Нужен навык «${r.skill[0]}» ${r.skill[1]}` : !hasItems(inv, r.cost) ? 'Не хватает деталей' : ok;
  return (
    <div className="panel hub shop bench">
      <header>ВЕРСТАК<span className="purses"><span>деталей <b>{parts.reduce((s, k) => s + inv[k], 0)}</b></span></span></header>
      <div className="shopbar">{([['mods', 'Оружие'], ['chem', 'Припасы'], ['salvage', 'Разбор хлама']] as [BTab, string][]).map(([t, n]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => { setTab(t); setSel(''); }}>{n}</button>)}
        {tab === 'mods' && guns.length > 1 && <span className="shopcats">{guns.map(w => <button key={w} className={w === gid ? 'on' : ''} onClick={() => { setGun(w); setSel(''); }}>{WEAPONS[w].name}</button>)}</span>}</div>
      <div className="shopcols">
        <div className="hublist">
          {tab === 'mods' && modList.map(m => <div key={m.id} className={`shoprow${m.id === cur ? ' on' : ''}${can(m) || mods[m.slot] === m.id ? '' : ' poor'}`} onClick={() => setSel(m.id)}><ItemIcon id={Object.keys(m.cost)[0]} size={30} /><span>{m.name}</span><em>{slotName(m.slot).toLowerCase()}</em><b>{mods[m.slot] === m.id ? 'стоит' : can(m) ? 'можно' : ''}</b></div>)}
          {tab === 'chem' && RECIPES.map(r => { const out = Object.keys(r.out)[0]; return <div key={r.id} className={`shoprow${r.id === cur ? ' on' : ''}${can(r) ? '' : ' poor'}`} onClick={() => setSel(r.id)}><ItemIcon id={out} size={30} /><span>{r.name}</span><em>у вас {inv[out] ?? 0}</em><b>{can(r) ? 'можно' : ''}</b></div>; })}
          {tab === 'salvage' && junk.map(k => <div key={k} className={`shoprow${k === cur ? ' on' : ''}`} onClick={() => setSel(k)} onDoubleClick={() => go(() => net.salvage(k))}><ItemIcon id={k} size={30} /><span>{ITEMS[k].name}</span><em>{inv[k]} шт.</em><b /></div>)}
          {!ids.length && <p className="muted">{tab === 'mods' ? 'Для этого оружия модов нет.' : 'Разбирать нечего. Тостеры, часы и машинки лежат в домах пригорода и у рейдеров.'}</p>}
        </div>
        <div className="shopcard">
          {mod && <><div className="shophead"><ItemIcon id={gid} size={72} /><div><h3>{mod.name}</h3><span>{slotName(mod.slot).toLowerCase()} · {WEAPONS[gid as keyof typeof WEAPONS].name}</span></div></div><p>{mod.desc}</p>
            <dl className="stats">{stats.map(([n, a, b, f, s]) => <Fragment key={n}><dt>{n}</dt><dd>{f(a)}{Math.abs(a - b) > 1e-6 && <b className={(b - a) * s > 0 ? 'up' : 'bad'}> → {f(b)}</b>}</dd></Fragment>)}</dl>
            {!on && <><Needs cost={mod.cost} title="Понадобится" />{skill(mod.skill)}</>}
            <button className="deal" disabled={!on && !can(mod)} onClick={() => go(() => on ? net.unmod(mod.slot) : net.craft(mod.id))}>{on ? 'Снять' : why(mod, 'Поставить')}</button>
            <p className="muted small">{on ? 'Снятый мод не вернётся: детали уходят в дело.' : mods[mod.slot] ? `Заменит «${MODS[mods[mod.slot]!].name}», старый мод пропадёт.` : ''}</p></>}
          {rec && <><div className="shophead"><ItemIcon id={Object.keys(rec.out)[0]} size={72} /><div><h3>{rec.name}</h3><span>получится: {costText(rec.out)}</span></div></div><p>{rec.desc}</p>
            <Needs cost={rec.cost} title="Понадобится" />{skill(rec.skill)}
            <button className="deal" disabled={!can(rec)} onClick={() => go(() => net.craft(rec.id))}>{why(rec, 'Сделать')}</button></>}
          {tab === 'salvage' && cur && <><div className="shophead"><ItemIcon id={cur} size={72} /><div><h3>{ITEMS[cur].name}</h3><span>у вас {inv[cur]} шт.</span></div></div><p>{ITEMS[cur].desc}</p>
            <div className="needs"><h4>Получится из одной штуки</h4>{Object.entries(SALVAGE[cur]).map(([id, n]) => <div key={id}><ItemIcon id={id} size={26} /><span>{ITEMS[id]?.name ?? id}</span><b>{n} шт.</b></div>)}</div>
            <button className="deal" onClick={() => go(() => net.salvage(cur))}>Разобрать одну</button></>}
        </div>
      </div>
      <footer>{tab === 'salvage' && junk.length > 0 && <button onClick={() => go(() => { for (const k of junk) for (let i = 0; i < inv[k]; i++) net.salvage(k); })}>Разобрать весь хлам</button>}
        <span className="muted parts">{parts.map(k => `${ITEMS[k].name} ${inv[k]}`).join(' · ') || 'Деталей пока нет: разберите хлам'}</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div>
  );
}
