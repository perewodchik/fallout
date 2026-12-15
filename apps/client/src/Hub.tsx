// Окна хаба Ржавый Брод (M5): торговец, доска заказов, верстак. Открываются по E (сервер присылает 'panel'),
// закрываются Esc или если отойти. Все цены и проверки — на сервере (packages/shared/src/economy.ts), здесь только вид и кнопки.
import { useEffect, useState } from 'react';
import { ITEMS, CAT_NAMES, SHOPS, JOBS, SALVAGE, RECIPES, MODS, slotName, gunMods, weaponOf, WEAPONS, WEAPON_IDS, INTERACT, buyPrice, sellPrice, canSellTo, lotSize, hasItems, skillValue, radCurePrice,
  type ItemCat, type Inv } from '@db/shared';
import { net } from './net';
import { kb, nativeCode } from './input';
import { myProfile } from './prog';
import { NeonPanel, StockPanel } from './baseView';
import { MirrorPanel } from './Mirror';
import { useHero } from './hero';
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
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape' && net.panel) { net.closePanel(); e.preventDefault(); } };
    window.addEventListener('keydown', k);
    return () => { clearInterval(t); window.removeEventListener('keydown', k); };
  }, []);
  useEffect(() => { if (net.panel && document.pointerLockElement) document.exitPointerLock(); }, [net.panel]);
  const p = net.panel; if (!p) return null;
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
          <p>{it.desc}</p>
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

function BoardPanel() {
  const jobs = net.quest.jobs ?? [], inv = net.inv.items;
  return (
    <div className="panel hub board">
      <header>ДОСКА ЗАКАЗОВ · РЖАВЫЙ БРОД<span className="tag">награда — каждому в отряде</span></header>
      <div className="hublist jobs">{JOBS.map(def => {
        const st = jobs.find(j => j.id === def.id)?.state ?? 'open';
        return <div key={def.id} className={`job ${st}`}>
          <div><b>{def.title}</b><span>{def.caps} кр. · {def.xp} ОП</span></div>
          <p>{def.text}</p>
          {st === 'open' && <button onClick={() => net.job(def.id, 'take')}>ВЗЯТЬ</button>}
          {st === 'active' && (def.need
            ? <button disabled={!hasItems(inv, def.need)} onClick={() => net.job(def.id, 'turnin')}>СДАТЬ: {costText(def.need)} (у вас {Object.entries(def.need).map(([k]) => inv[k] ?? 0).join('/')})</button>
            : <em>В работе{def.kind === 'deliver' ? ' — посылка у взявшего' : ''}</em>)}
          {st === 'done' && <em>Выполнено. Новый заказ появится позже</em>}
        </div>;
      })}</div>
      <footer><span className="muted">Заказы общие на отряд. Зачистка засчитывается, когда убит последний.</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div>
  );
}

type BTab = 'salvage' | 'chem' | 'mods';
function BenchPanel() {
  const [tab, setTab] = useState<BTab>('mods');
  const inv = net.inv.items, prof = myProfile(), mods = net.inv.mods ?? {};
  const guns = WEAPON_IDS.filter(w => inv[w]), [pickGun, setGun] = useState(net.vitals.weapon || 'pistol10');
  const gid = guns.includes(pickGun) ? pickGun : guns[0] ?? 'pistol10', gun = weaponOf(gid, mods), list = gunMods(gid), slots = [...new Set(list.map(m => m.slot))];
  const skillOk = (s: [string, number]) => skillValue(prof, s[0]) >= s[1];
  const need = (s: [string, number]) => `${s[0]} ${s[1]} · у вас ${skillValue(prof, s[0])}`;
  return (
    <div className="panel hub bench">
      <header>ВЕРСТАК<span className="tags">{([['mods', 'МОДЫ ОРУЖИЯ'], ['chem', 'ХИМИЯ И ПРИПАСЫ'], ['salvage', 'РАЗБОР ХЛАМА']] as [BTab, string][]).map(([t, n]) =>
        <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{n}</button>)}</span></header>
      {tab === 'mods' && <div className="hubcols">
        <div>
          {guns.length > 1 && <div className="gunpick">{guns.map(w => <button key={w} className={w === gid ? 'on' : ''} onClick={() => setGun(w)}>{WEAPONS[w].name}</button>)}</div>}
          <h4>{gun.name}</h4>
          <table className="gun"><tbody>
            {slots.map(sl => <tr key={sl}><td>{slotName(sl)}</td><td>{mods[sl] ? MODS[mods[sl]!].name : '— заводской —'}</td>
              <td>{mods[sl] && <button onClick={() => net.unmod(sl)}>СНЯТЬ</button>}</td></tr>)}
            <tr><td>Урон</td><td colSpan={2}>{gun.dmg.toFixed(1)}</td></tr>
            <tr><td>Магазин</td><td colSpan={2}>{gun.mag}</td></tr>
            <tr><td>Разброс</td><td colSpan={2}>{(gun.spread * 1000).toFixed(1)} мрад</td></tr>
            <tr><td>Перезарядка</td><td colSpan={2}>{gun.reload.toFixed(1)} с</td></tr>
          </tbody></table>
          <p className="muted small">Снятый мод не возвращается — компоненты уходят в дело. Проверка навыка — у того, кто ставит: попросите напарника с Ремонтом.</p>
        </div>
        <div className="hublist">{list.map(m => {
          const on = mods[m.slot] === m.id, ok = skillOk(m.skill), have = hasItems(inv, m.cost);
          return <div key={m.id} className={`recipe${on ? ' on' : ''}`}>
            <div><b>{m.name}</b><span>{slotName(m.slot)}</span></div>
            <p>{m.desc}</p>
            <p className={ok ? 'ok' : 'bad'}>{need(m.skill)}</p><p className={have ? 'ok' : 'bad'}>{costText(m.cost)}</p>
            <button disabled={on || !ok || !have} onClick={() => net.craft(m.id)}>{on ? 'СТОИТ' : 'ПОСТАВИТЬ'}</button>
          </div>;
        })}</div>
      </div>}
      {tab === 'chem' && <div className="hublist grid">{RECIPES.map(r => {
        const ok = skillOk(r.skill), have = hasItems(inv, r.cost);
        return <div key={r.id} className="recipe">
          <div><b>{r.name}</b><span>→ {costText(r.out)}</span></div>
          <p>{r.desc}</p>
          <p className={ok ? 'ok' : 'bad'}>{need(r.skill)}</p><p className={have ? 'ok' : 'bad'}>{costText(r.cost)}</p>
          <button disabled={!ok || !have} onClick={() => net.craft(r.id)}>СДЕЛАТЬ</button>
        </div>;
      })}</div>}
      {tab === 'salvage' && <div className="hublist">{sortIds(Object.keys(inv).filter(k => SALVAGE[k] && inv[k] > 0)).map(k =>
        <div key={k} className="hrow2"><span>{ITEMS[k].name} <em>· {inv[k]} шт</em></span><b>→ {costText(SALVAGE[k])}</b>
          <button onClick={() => net.salvage(k)}>РАЗОБРАТЬ</button></div>)}
        {!Object.keys(inv).some(k => SALVAGE[k] && inv[k] > 0) && <div className="muted">Нечего разбирать. Хлам — тостеры, часы, машинки, трубы — лежит в домах пригорода и у рейдеров.</div>}
      </div>}
      <footer><span className="muted">Компоненты: {sortIds(Object.keys(inv).filter(k => ITEMS[k]?.cat === 'part' && inv[k] > 0)).map(k => `${ITEMS[k].name} ${inv[k]}`).join(' · ') || 'нет'}</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div>
  );
}
