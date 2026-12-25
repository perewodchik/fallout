// HUD: отряд с ХП, здоровье и патроны, нокдаун/ревайв, лента событий, маркер попадания, опыт; Tab — пригласить, F3 — сеть.
import { freeze } from './hitStop';
import { Piano, nearChair } from './Chairs';
import { seatPrompt } from './PlateauPark';
import { useEffect, useState, useRef } from 'react';
import { useUI } from './store';
import { net } from './net';
import { haul, hauling } from './haulView';
import { look, locked, onKey, kb, release } from './input';
import { Compass } from './Compass';
import { MarkLayer } from './Marks';
import { EmoteWheel } from './Emotes';
import { Hints } from './hints';
import { PlaceBanner } from './Places';
import { Pause, modalOpen } from './Pause';
import { Chat, KlodRow } from './chat';
import { TargetBar } from './TargetBar';
import { Invite } from './Invite';
import { combatUI } from './combat';
import { nearSuit } from './Arsenal';
import { nearPiece } from './build';
import { MissionHud, nearFire as fireNear, nearInteract, nearLoot } from './MissionHud';
import { nearCar } from './cars';
import { LegendsHud } from './LegendsHud';
import { Credits14 } from './Credits14';
import { LuckyShowHud } from './LuckyShow';
import { QuestsP46Hud } from './QuestsP46';
import { MednogorskHud } from './MednogorskWorld';
import { HomesHud } from './HomesInteriors';
import { UnionHud } from './UnionPanel';
import { ZavtraHud } from './ZavtraPanel';
import { Transit } from './Transit';
import { VaultsHud } from './VaultsExtra';
import { BaseBoardModal, nearBaseBoard, nearCollectible } from './Collectibles';
import { Bracelet } from './Bracelet';
import { Toasts } from './Toasts';
import { chime, sfx } from './sfx';
import { ES, floorAt, INPUT_HZ, SERVER_HZ, SNAP_HZ, PS, WEAPONS, REVIVE_DIST, ITEMS, COOK, radEffects, clockLabel, type Fx } from '@db/shared';

interface Feed { id: number; text: string; cls: string; at: number }
interface AchToast { id: number; kind: 'ach' | 'shame' | 'find'; title: string; desc: string; reward: string; line: string; by: string; duo?: boolean; at: number }
let feedId = 0;
let toastId = 0;

export function Overlay() {
  const { net3, pip, note, set } = useUI();
  const [, force] = useState(0);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [achQueue, setAchQueue] = useState<AchToast[]>([]);
  const [hitAt, setHitAt] = useState({ t: 0, kill: false });
  const [hurtAt, setHurtAt] = useState(0), hits = useRef<{ x: number; z: number; at: number }[]>([]);
  const push = (text: string, cls = '') => setFeed(f => [...f.slice(-5), { id: ++feedId, text, cls, at: performance.now() }]);
  const nameOf = (id: string) => id === 'lisa' ? 'Лиза' : id === 'klod' ? 'Клод' : net.roster.get(id)?.name ?? '?';
  useEffect(() => {
    const off = onKey((c) => {
      if (c === 'F3') set({ net3: !useUI.getState().net3 });
      if (c === 'Tab' && !net.hasPip) { combatUI.flash = { text: 'Браслета ещё нет: он на столе в вашей комнате на жилом уровне', at: performance.now() }; return; }
      if (c === 'Tab') { set({ pip: !useUI.getState().pip }); if (document.pointerLockElement) document.exitPointerLock(); }
      if (c === 'Escape' && (net.panel?.kind === 'trophies' || net.panel?.kind === 'shame')) { net.closePanel(); return; }
      if (c === 'KeyE' && locked() && !useUI.getState().pip && !modalOpen() && !net.myFire() && !net.sits[net.id] && !fireNear() && !nearInteract() && !nearSuit() && !nearLoot() && !nearCar() && !nearPiece()) {
        const col = nearCollectible();
        if (col) { net.achCmd({ do: 'pickup', id: col.id }); return; }
        const board = nearBaseBoard();
        if (board) { net.achCmd({ do: 'inspect', kind: board.kind }); if (document.pointerLockElement) document.exitPointerLock(); return; }
      }
    });
    const offFx = net.onFx((f: Fx) => {
      const me = net.id;
      if (f.k === 'hit' && f.by === me) { setHitAt({ t: performance.now(), kill: f.kill }); if (f.kill && f.eid !== undefined) freeze(f.eid); }
      if (f.k === 'hit' && f.kill) push(`${nameOf(f.by)} → ${f.name}${f.part === 'голова' ? ' · в голову' : ''}${f.crit ? ' · крит' : ''}`, f.by === me ? 'mine' : '');
      if (f.k === 'level' && f.id !== me) push(`${nameOf(f.id)} — уровень ${f.level}!`, 'lvl');
      if (f.k === 'perk') push(f.text, 'lvl');
      if (f.k === 'down') push(f.id === me ? 'Вы ранены! Напарник может поднять вас' : `${nameOf(f.id)} ранен(а) — поднимите! [${kb('KeyE')}]`, 'bad');
      if (f.k === 'up') push(`${nameOf(f.by)} поднимает ${nameOf(f.id)}`, 'ok');
      if (f.k === 'respawn') push(`${nameOf(f.id)} снова в строю (у входа)`, '');
      if (f.k === 'hurt' && f.id === me) { setHurtAt(performance.now()); const e = f.from >= 0 ? net.enemies.get(f.from)?.view : null; if (e) hits.current = [...hits.current.slice(-2), { x: e.x, z: e.z, at: performance.now() }]; }
      if (f.k === 'carry' && f.on) push(`${nameOf(f.by)} взваливает ${nameOf(f.id)} на плечо`, 'ok');
      if (f.k === 'bump') push(`${nameOf(f.by)} пинает ${nameOf(f.id)}!`, f.id === me ? 'bad' : '');
      if (f.k === 'sync') push(`СИНХРОННЫЙ ЗАЛП: ${f.by.map(nameOf).join(' + ')} · урон +30%`, 'lvl');
      if (f.k === 'got' && f.id !== me && net.roster.get(f.id)) { /* чужой лут — не показываем */ }
      if (f.k === 'got' && f.id === me) push(`${f.from && net.roster.size > 1 && [...net.roster.values()].some(p => p.name === f.from) ? `${f.from} передаёт: ` : '+ '}${Object.entries(f.items).map(([i, n]) => `${ITEMS[i]?.name ?? i}${n > 1 ? ` ×${n}` : ''}`).join(', ')}`, 'ok');
      if (f.k === 'heal' && f.id === me) push(`${ITEMS[f.item]?.name}: лечение`, 'ok');
      if (f.k === 'rad') {
        if (f.what === 'shield' && f.id === me) push('Рад-Щит: +40% защиты на 3 мин', 'ok');
        if (f.what === 'cure' && f.id === me) push('Рад-Вон: выводит радиацию', 'ok');
        if (f.what === 'inject') push(`${nameOf(f.by ?? '')} вколол(а) Рад-Вон → ${nameOf(f.id)}`, 'ok');
        if (f.what === 'doc' && f.id === me) push('Фельдшер Бинт: радиация выведена', 'ok');
        if (f.what === 'dead') push(`${nameOf(f.id)}: смертельная доза радиации!`, 'bad');
      }
      if (f.k === 'boom' && f.hits > 1) push(`${nameOf(f.by)}: граната задела ${f.hits}`, f.by === me ? 'mine' : '');
      if (f.k === 'ach') {
        chime(f.shame ? 520 : 880, 0, 0, 0.9);
        sfx(f.shame ? 'deny' : 'granted');
        push(`${f.shame ? 'ДОСКА ПОЗОРА' : 'ЗАСЛУГА'}: ${f.name} (${f.by})`, f.shame ? 'bad' : 'lvl');
        setAchQueue(q => [...q.slice(-3), { id: ++toastId, kind: f.shame ? 'shame' : 'ach', title: f.name, desc: f.desc, reward: f.reward, line: f.line, by: f.by, duo: f.duo, at: performance.now() }]);
      }
      if (f.k === 'find') {
        chime(1174, 0, 0, 0.8);
        sfx('pickup');
        push(`НАХОДКА: ${f.name} · ${f.setName} (${f.count}/${f.total})`, 'ok');
        setAchQueue(q => [...q.slice(-3), { id: ++toastId, kind: 'find', title: f.name, desc: `${f.setName} · ${f.count}/${f.total}`, reward: f.complete ? 'Набор собран полностью! Трофей на базе' : `Нашёл: ${f.by}`, line: '', by: f.by, at: performance.now() }]);
      }
    });
    const t = setInterval(() => {
      force(n => n + 1);
      const nowMs = performance.now();
      setFeed(f => f.filter(x => nowMs - x.at < 7000));
      setAchQueue(q => q.filter(x => nowMs - x.at < 5200));
    }, 150);
    if (pip || myFire || modalOpen()) release.modalAt = performance.now();
  return () => { off(); offFx(); clearInterval(t); };
  }, [set]);
  const s = net.stats, me = net.self, v = net.vitals, gun = WEAPONS[v.weapon] ?? WEAPONS.pistol10, mods = v.weapon === 'pistol10' ? Object.values(net.inv.mods ?? {}).filter(Boolean).length : 0;
  const players = [...net.roster.values()].map(p => {
    const self = p.id === net.id, r = net.remotes.get(p.id)?.view;
    return { ...p, self, hp: self ? v.hp : r?.hp ?? 1, state: self ? v.state : r?.state ?? PS.Ok };
  }).sort((a, b) => Number(b.self) - Number(a.self));
  // лежащий рядом напарник — подсказка ревайва
  let downed: { name: string; rv: number } | null = null;
  if (v.state === PS.Ok) for (const r of net.remotes.values()) {
    const w = r.view; if (w.state !== PS.Down) continue;
    if (Math.hypot(w.x - net.me.x, w.z - net.me.z) < REVIVE_DIST) downed = { name: nameOf(r.id), rv: w.rv };
  }
  const lw = net.lisa?.view;
  if (v.state === PS.Ok && lw && lw.state === PS.Down && lw.y - floorAt(lw.x, lw.z) < 0.9 && Math.hypot(lw.x - net.me.x, lw.z - net.me.z) < REVIVE_DIST) downed = { name: 'Лизу', rv: lw.rv };
  const kw = net.klod?.view; if (v.state === PS.Ok && kw && kw.state === PS.Down && kw.y - floorAt(kw.x, kw.z) < 0.9 && Math.hypot(kw.x - net.me.x, kw.z - net.me.z) < REVIVE_DIST) downed = { name: 'Клода', rv: kw.rv };
  const q = s.rtt < 30 ? 'ok' : s.rtt < 80 ? 'warn' : 'bad';
  const now = performance.now();
  const baseMax = me?.maxHp ?? 100, radEff = radEffects(v.rads), effMax = Math.max(1, Math.round(baseMax * radEff.maxHpMul));
  const hpPct = Math.round(v.hp * 100), radTailPct = Math.round((1 - radEff.maxHpMul) * 100), hpAbs = Math.round(v.hp * baseMax);
  const radCls = radEff.tier >= 3 ? 'r3' : radEff.tier === 2 ? 'r2' : radEff.tier === 1 ? 'r1' : 'r0';
  const myFire = net.myFire(), nearFire = !myFire ? fireNear() : null;
  const resting = !!myFire && myFire.phase !== 'idle';
  const restedLeft = net.camp.rested[net.id] ?? 0;
  const rawFood = Object.keys(COOK).filter(k => (net.inv.items[k] ?? 0) > 0);
  const prog = net.inv.prog, pts = prog?.skillPts ?? 0, perk = prog?.perkPts ?? 0;
  const busy = !locked() || pip || v.state !== PS.Ok || !!myFire || !!downed || !!net.dlg.node;
  const nearCol = !busy && !nearFire && !net.sits[net.id] && !nearInteract() && !nearSuit() && !nearLoot() && !nearCar() && !nearPiece() ? nearCollectible() : null;
  const nearBoard = !busy && !nearFire && !nearCol && !net.sits[net.id] && !nearInteract() && !nearSuit() && !nearLoot() && !nearCar() && !nearPiece() ? nearBaseBoard() : null;
  const activeToast = achQueue[0] ?? null;
  return (
    <div className={`hud${resting ? ' camp-rest' : ''}`}>
      {myFire?.phase === 'wait' && <div className="camp-veil"><b>ПЕРЕЖИДАЕМ…</b><span>ДЕНЬ {net.clock.day} · {clockLabel(net.worldTimeNow())}</span></div>}
      {myFire?.question && <div className="camp-question"><small>ВОПРОС У КОСТРА</small><div>«{myFire.question}»</div></div>}
      <div className={`hurt${now - hurtAt < 350 ? ' on' : ''}`} />
      {/* откуда ранили: дуга вокруг прицела со стороны врага, гаснет за секунду */}
      {v.state === PS.Ok && hits.current.filter(h => now - h.at < 1000).map(h => { const a = Math.atan2(h.x - net.me.x, -(h.z - net.me.z)) + look.yaw; return <i key={h.at} className="hitfrom" style={{ transform: `rotate(${a}rad)`, opacity: 1 - (now - h.at) / 1000 }} />; })}
      <div className={`pulsefx${v.pulse || (combatUI.pulseTarget >= 0 && now < combatUI.pulseUntil) ? ' on' : ''}`} />
      {now - combatUI.syncAt < 1600 && <div className="banner">СИНХРОННЫЙ ЗАЛП</div>}
      <MarkLayer /><EmoteWheel /><Hints /><PlaceBanner />
      {combatUI.loading && <><div className="ridefade" /><div className="ridelabel mid">УБЕЖИЩЕ 67<br /><small>прогреваем лампы…</small></div></>}
      {combatUI.ride && <><div className="ridefade" style={{ opacity: combatUI.fade }} /><div className="ridelabel">{combatUI.ride}</div></>}
      <Transit />
      {combatUI.flash && now - combatUI.flash.at < 1500 && <div className="flash">{combatUI.flash.text}</div>}
      {v.state !== PS.Ok && <div className="downed-bg" />}
      <div className="party">
        {players.filter(p => !p.self || p.state !== PS.Ok || !!p.title).map(p => (
          <div key={p.id} className={`member${p.state !== PS.Ok ? ' down' : ''}`}>
            <i style={{ background: p.color }} />
            <div className="mname">{p.name}<span className="lvl">ур. {p.level}</span>
              {p.title && <div className="mtitle">«{p.title}»</div>}
              <div className="mhp"><b style={{ width: `${p.hp * 100}%` }} /></div>
              {p.state === PS.Down && <div className="mstate">РАНЕН</div>}{p.state === PS.Dead && <div className="mstate">ВЫБЫЛ</div>}
            </div>
          </div>))}
        {lw && <div className={`member${lw.state !== PS.Ok ? ' down' : ''}`}>
          <i style={{ background: '#f2f2f2' }} />
          <div className="mname">Лиза<span className="lvl">медик</span>
            <div className="mhp"><b style={{ width: `${lw.hp * 100}%` }} /></div>
            {lw.state === PS.Down && <div className="mstate">{lw.y - floorAt(lw.x, lw.z) > 0.9 ? 'НА ПЛЕЧЕ' : 'РАНЕНА'}</div>}
          </div>
        </div>}
        <KlodRow />
      </div>
      <div className={`ping ${q}`} title="Задержка до хоста">{q === 'ok' ? '' : 'связь'}</div>
      <div className="feed">{feed.map(f => <div key={f.id} className={f.cls}>{f.text}</div>)}</div>
      {combatUI.scope && <div className="scope"><i /></div>}
      {locked() && v.state === PS.Ok && !combatUI.scope && <div style={{ ['--gap' as string]: `${Math.round(combatUI.gap)}px` }} className={`cross${v.armed ? '' : ' fist'}${now - hitAt.t < 180 ? ' hit' : ''}${hitAt.kill && now - hitAt.t < 300 ? ' kill' : ''}`}><i /><i /><i /><i /></div>}
      {downed && !v.carrying && <div className="prompt"><kbd>{kb('KeyE')}</kbd> Удерживайте — поднять {downed.name} · <kbd>{kb('KeyE')}</kbd><kbd>{kb('KeyE')}</kbd> на плечо<div className="bar"><b style={{ width: `${downed.rv * 100}%` }} /></div></div>}
      {nearFire && !downed && !v.carrying && v.state === PS.Ok && (
        <div className="prompt"><kbd>{kb('KeyE')}</kbd> Сесть у костра · {nearFire.name}
          {nearFire.seated.length > 0 && <button className="camp-mini" onClick={() => net.campCmd({ do: 'watch', id: nearFire.id })}>
            {nearFire.watch.includes(net.id) ? 'Сняться с часов' : 'Стоять на часах'}
          </button>}
        </div>
      )}
      {nearCol && <div className="prompt"><kbd>{kb('KeyE')}</kbd> Подобрать: <b>{nearCol.name}</b></div>}
      {nearBoard && <div className="prompt"><kbd>{kb('KeyE')}</kbd> Осмотреть: <b>{nearBoard.name}</b></div>}
      {!nearFire && !myFire && !downed && !busy && !nearCol && !nearBoard && !net.sits[net.id] && !nearInteract() && !nearLoot() && !nearCar() && (() => { const c = nearChair(); return c && <div className="prompt"><kbd>{kb('KeyE')}</kbd> {c.piano ? 'Сесть за пианино' : `Сесть${c.name ? ` · ${c.name}` : ''}`}</div>; })()}
      {net.sits[net.id] && !net.sits[net.id][5] && !pip && <div className="prompt"><kbd>{kb('KeyE')}</kbd> {seatPrompt(net.sits[net.id])}</div>}
      {myFire && (
        <div className="camp-bar">
          <div className="camp-head"><b>{myFire.name}</b>
            <span>{myFire.phase === 'idle' ? 'Ждём напарника рядом…' : myFire.phase === 'wait' ? 'Пережидаем…' : `Привал · ${Math.floor(myFire.restT)} с · сохранено`}</span>
          </div>
          <div className="camp-actions">
            {rawFood.map(k => <button key={k} disabled={myFire.cooking.length >= 3} onClick={() => net.campCmd({ do: 'cook', id: myFire.id, item: k })}>Жарить: {ITEMS[k]?.name}</button>)}
            {myFire.cooking.map((c, i) => (
              <button key={i} className={c.ready ? 'ready' : ''} disabled={!c.ready} onClick={() => net.campCmd({ do: 'take', id: myFire.id, idx: i })}>
                {c.burned ? `Сгорело: ${ITEMS[c.out]?.name}` : c.ready ? `Снять: ${ITEMS[c.out]?.name} ✓` : `${ITEMS[c.out]?.name} (${Math.max(0, Math.ceil(20 - c.t))} с)`}
              </button>
            ))}
            {myFire.phase === 'rest' && <>
              <button onClick={() => net.campCmd({ do: 'wait', id: myFire.id, to: 'morning' })}>До утра</button>
              <button onClick={() => net.campCmd({ do: 'wait', id: myFire.id, to: 'noon' })}>До полудня</button>
              <button onClick={() => net.campCmd({ do: 'wait', id: myFire.id, to: 'evening' })}>До вечера</button>
            </>}
            <button className={myFire.harmonica.includes(net.id) ? 'on' : ''} onClick={() => net.campCmd({ do: 'harmonica', id: myFire.id })}>
              <kbd>{kb('KeyH')}</kbd> {myFire.harmonica.includes(net.id) ? 'Убрать гармошку' : myFire.harmonica.length ? 'Подпевать!' : 'Гармошка'}
            </button>
            <button onClick={() => net.campCmd({ do: 'stand' })}><kbd>{kb('KeyE')}</kbd> Встать</button>
          </div>
        </div>
      )}
      {v.carrying && !(hauling() && nearCar()) && <div className="prompt">{!hauling() ? 'Несёте раненого — медленнее, без бега' : (haul(hauling()!.key)?.by.length ?? 0) > 1 ? `Несёте ${hauling()!.acc} вдвоём. Держитесь рядом, грузите в машину` : `Несёте ${hauling()!.acc}. Вдвоём легче, а ещё лучше в машине`} · <kbd>{kb('KeyE')}</kbd><kbd>{kb('KeyE')}</kbd> положить</div>}
      {v.state === PS.Down && (v.noRevive
        ? <div className="downed"><b>ЛУЧЕВАЯ БОЛЕЗНЬ</b><div>Смертельная доза радиации — поднять вас уже нельзя.</div><div className="muted">Возрождение с 500 рад через {v.timer} с</div></div>
        : <div className="downed"><b>ВЫ РАНЕНЫ</b><div>{v.carried ? 'Вас несут в безопасное место' : net.remotes.size ? <>Напарник поднимет вас — пусть подойдёт и удерживает «действие» 4 с</> : net.klod || net.lisa ? `${net.klod ? 'Клод' : 'Лиза'} рядом — держитесь, вас поднимут` : 'Помощи ждать неоткуда — очнётесь у чекпоинта'}</div>
          <div className="bar"><b style={{ width: `${v.revive * 100}%` }} /></div><div className="muted">Без помощи — выбываете через {v.timer} с</div></div>)}
      {v.state === PS.Dead && <div className="downed"><b>ВЫБЫЛИ</b><div>Возрождение у чекпоинта через {v.timer} с</div></div>}
      {net.offline && <div className="lost"><b>НЕТ СВЯЗИ</b>Возвращаемся к хосту. Житель ждёт на месте 45 секунд.</div>}
      <TargetBar />
      <div className="vitals">
        <div className="gline"><span>ХП</span><div className={`gauge${hpPct < 30 ? ' low' : ''}`}><b style={{ width: `${hpPct}%` }} />{radTailPct > 0 && <i className="radtail" style={{ width: `${radTailPct}%` }} />}</div><em>{hpAbs}/{effMax}</em>
          {(v.rads > 0 || v.radShield) && <span className={`radbadge ${radCls}`} title="Накопленная радиация">{v.rads > 0 ? `${v.rads} рад` : ''}{v.radShield ? ' · щит' : ''}</span>}
          {restedLeft > 0 && <span className="restbadge" title="Отдохнувший: +10% ОД, +5 Красноречие">отдых {Math.ceil(restedLeft / 60)}м</span>}
        </div>
      </div>
      <Compass />
      <div className="ammo">
        <div className="gline"><span>ОД</span><div className="gauge"><b style={{ width: `${v.ap * 100}%` }} /></div></div>
        {v.armed ? <>
          <div className="count"><b className={v.ammo <= Math.max(1, Math.floor(gun.mag / 4)) ? 'low' : ''}>{v.ammo}</b><span>/ {net.inv.items[gun.ammo] ?? 0}</span></div>
          <div className="wname">{v.reloading ? 'Перезарядка…' : v.ammo === 0 ? <><kbd>{kb('KeyR')}</kbd>Перезарядить</> : <>{gun.name}{mods ? ` +${mods}` : ''}</>}</div>
        </> : <><div className="count hand"><b>{(net.inv.items.baton ?? 0) > 0 ? 'ДУБИНКА' : 'КУЛАКИ'}</b></div><div className="wname"><kbd>ЛКМ</kbd>удар<kbd>{kb('KeyF')}</kbd>пинок</div></>}
        <div className="sub">{v.nades > 0 && <span>гранаты {v.nades}</span>}{(net.inv.items.stim ?? 0) > 0 && <span>стимуляторы {net.inv.items.stim}</span>}</div>
      </div>
      {(pts > 0 || perk > 0) && net.hasPip && !pip && <div className="ptsbadge" title="Браслет → СТАТ">▲ {pts > 0 ? `Очки навыков: ${pts}` : ''}{pts > 0 && perk > 0 ? ' · ' : ''}{perk > 0 ? 'можно взять перк' : ''} <kbd>{kb('Tab')}</kbd></div>}
      {pip && <Bracelet />}
      {note && <div className="note">{note}</div>}
      {net3 && (
        <div className="panel net3">
          <header>СЕТЬ · F3</header>
          <table><tbody>
            <tr><td>Пинг (RTT)</td><td>{s.rtt.toFixed(1)} мс</td></tr>
            <tr><td>Джиттер</td><td>{s.jitter.toFixed(1)} мс</td></tr>
            <tr><td>Снимков/с</td><td>{s.snapsPerSec} / {SNAP_HZ}</td></tr>
            <tr><td>Тик сервера</td><td>{s.tick} @ {SERVER_HZ} Гц</td></tr>
            <tr><td>Ввод</td><td>{INPUT_HZ} Гц · ждут ответа {s.pending}</td></tr>
            <tr><td>Поправка</td><td>{(s.corr * 100).toFixed(1)} см (пик {(s.corrMax * 100).toFixed(1)})</td></tr>
            <tr><td>Интерполяция</td><td>{Math.round(net.delay)} мс</td></tr>
            <tr><td>Врагов</td><td>{net.enemies.size}</td></tr>
            <tr><td>Позиция</td><td>{net.me.x.toFixed(2)}, {net.me.y.toFixed(2)}, {net.me.z.toFixed(2)}</td></tr>
          </tbody></table>
        </div>
      )}
      {activeToast && (
        <div key={activeToast.id} className={`ach-popup ${activeToast.kind}`}>
          <div className="ach-pop-tag">
            {activeToast.kind === 'find' ? '★ НАХОДКА!' : activeToast.kind === 'shame' ? '☠ ДОСКА ПОЗОРА!' : activeToast.duo ? '★ ЗАСЛУГА БАНДЫ!' : '★ ЗАСЛУГА!'}
            <span>{activeToast.by}</span>
          </div>
          <div className="ach-pop-title">{activeToast.title}</div>
          <div className="ach-pop-desc">{activeToast.desc}</div>
          {activeToast.reward && <div className="ach-pop-rew">{activeToast.reward}</div>}
          {activeToast.line && <div className="ach-pop-line">«{activeToast.line}»</div>}
        </div>
      )}
      <MissionHud /><Toasts />
      <BaseBoardModal />
      <LegendsHud /><Credits14 />
      <LuckyShowHud />
      <QuestsP46Hud />
      <MednogorskHud />
      <HomesHud />
      <UnionHud />
      <ZavtraHud />
      <VaultsHud />
      <Chat /><Piano />
      {!locked() && !pip && !modalOpen() && !myFire && !(window as any).__forceInput && <Pause />}
    </div>
  );
}

