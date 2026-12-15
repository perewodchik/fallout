// Интерфейс механик M6.5:
// — Выбор действия у лючка «Изделия № 7» (L01)
// — Механика 1: «Обезвреживание вдвоём» (асимметричный экран: техник видит провода, чтец — инструкцию, соло — оба)
// — Механика 5: «Разводка питания» («Солнце-2» и др.)
// — Голосование отряда перед необратимым подрывом Изделия (L01-Б)
import { useEffect, useState } from 'react';
import { WIRE_LABELS } from '@db/shared';
import { net } from './net';
import { sfx } from './sfx';

export function LegendsHud() {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force(n => n + 1), 150);
    return () => clearInterval(t);
  }, []);

  const bombPanel = net.panel?.kind === 'bomb';
  const def = net.defuse;
  const pwr = net.power;
  const vote = net.blowVote;

  useEffect(() => {
    if (!bombPanel && !def.open && !pwr.open && !vote.open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (bombPanel) { net.panel = null; net.questVersion++; }
      else if (pwr.open) net.legendsCmd({ do: 'power_close' });
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [bombPanel, def.open, pwr.open, vote.open]);

  if (def.open) {
    const isArm = def.mode === 'arm';
    const act = isArm ? 'ПОДКЛЮЧИТЬ' : 'ПЕРЕРЕЗАТЬ';
    const canCut = def.role === 'tech' || def.role === 'solo';
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>{isArm ? 'ДЕТОНАТОР «ИЗДЕЛИЯ № 7»' : 'ОБЕЗВРЕЖИВАНИЕ · «ИЗДЕЛИЕ № 7»'}</b>
            <span>ЭТАП {def.stage + 1} / {def.total} · ОШИБКИ {def.errors}/{def.maxErrors} · ⏱ {def.timeLeft} с</span>
          </div>
          <div className={`legbody${def.role === 'solo' ? ' split' : ''}`}>
            {def.wires && (
              <div className="legcol">
                <div className="legtitle">ПРОВОДА В ЛЮЧКЕ ({def.role === 'solo' ? 'СОЛО' : `ТЕХНИК: ${def.techName}`})</div>
                {def.role === 'tech' && <p className="legsub">Опишите цвета и клеммы напарнику ({def.readerName ?? 'чтецу'}) — инструкция только у него на браслете!</p>}
                <div className="wires">
                  {def.wires.map(w => {
                    const info = WIRE_LABELS[w.color];
                    return (
                      <div key={w.id} className="wirerow">
                        <span className="wirecol" style={{ background: info.hex }} />
                        <span className="wirename">{info.name.toUpperCase()} → КЛЕММА {w.terminal}</span>
                        <button className="pbtn" disabled={!canCut} onClick={() => { net.legendsCmd({ do: 'defuse_cut', wire: w.id }); sfx('ui'); }}>
                          [{act}]
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {def.manual && (
              <div className="legcol">
                <div className="legtitle">ИНСТРУКЦИЯ «ПУЛЬС-3» ({def.role === 'solo' ? 'ТАЙМЕР ×0,5' : `ЧТЕЦ: ${def.readerName ?? 'вы'}`})</div>
                {def.role === 'reader' && <p className="legsub">Продиктуйте правило напарнику ({def.techName}) вслух или в чат — он видит только провода!</p>}
                <div className="legmanual">{def.manual}</div>
              </div>
            )}
            {def.role === 'spectator' && (
              <div className="legcol"><p>Напарники работают у лючка «Изделия № 7»… Следите за ополчением и колокольчиками.</p></div>
            )}
          </div>
          {def.note && <div className="legnote">{def.note}</div>}
          <div className="legfoot">
            <span>{def.role === 'solo' ? 'Соло-режим: инструкция и провода вместе (таймер вдвое короче)' : 'Кооп-режим: у каждого свой экран'}</span>
            {(def.role === 'tech' || def.role === 'reader' || def.role === 'solo') && (
              <button className="pbtn" onClick={() => net.legendsCmd({ do: 'defuse_abort' })}>[ОТСТУПИТЬ]</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (pwr.open) {
    const pct = Math.min(100, Math.round((pwr.used / Math.max(1, pwr.budget)) * 100));
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>{pwr.title}</b>
            <span>НАГРУЗКА {pwr.used} / {pwr.budget} {pwr.unit} · ⏱ {pwr.timeLeft} с</span>
          </div>
          <div className="pwrbar"><b style={{ width: `${pct}%` }} /></div>
          <p className="legsub">Отключите лишние старые линии и включите контуры «Солнца-2» строго по порядку 1 → 2 → 3 → 4 в пределах {pwr.budget} {pwr.unit}.</p>
          <div className="pwrgrid">
            {pwr.nodes.map(n => (
              <button key={n.id} className={`pwrnode${n.on ? ' on' : ''}${n.required ? ' req' : ''}`} onClick={() => { net.legendsCmd({ do: 'power_toggle', node: n.id }); sfx('tick'); }}>
                <span>{n.name}</span>
                <b>{n.draw} {pwr.unit} · {n.on ? 'ВКЛ' : 'ВЫКЛ'}</b>
              </button>
            ))}
          </div>
          {pwr.error && <div className="legnote bad">{pwr.error}</div>}
          <div className="legfoot">
            <span>Включено по порядку: {pwr.orderDone.length} / 4</span>
            <button className="pbtn" onClick={() => net.legendsCmd({ do: 'power_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  if (vote.open) {
    const myVote = vote.votes[net.id];
    const entries = Object.entries(vote.votes);
    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead"><b>ГОЛОСОВАНИЕ ОТРЯДА · ВЗОРВАТЬ ИЗДЕЛИЕ?</b></div>
          <p className="legsub">Это необратимо уничтожит посёлок «Изделие» и всех его жителей. Нужен голос «ЗА» от каждого игрока в отряде.</p>
          <div className="votelist">
            {entries.map(([id, v]) => (
              <div key={id}><span>{net.roster.get(id)?.name ?? id}</span><b>{v === 'yes' ? 'ЗА' : v === 'no' ? 'ПРОТИВ' : 'ДУМАЕТ…'}</b></div>
            ))}
          </div>
          <div className="give">
            <button className="pbtn" disabled={myVote === 'yes'} onClick={() => { net.legendsCmd({ do: 'l01_vote', yes: true }); sfx('ui'); }}>[ДА — АКТИВИРОВАТЬ]</button>
            <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'l01_vote', yes: false }); sfx('ui'); }}>[НЕТ — ОТМЕНА]</button>
          </div>
        </div>
      </div>
    );
  }

  if (bombPanel) {
    const f = net.legends.flags;
    const hasPermit = !!f.izdelie_permit;
    const hasFitil = !!f.fitil_offer;
    const hasCard = (net.inv.items.reactor_card ?? 0) > 0;
    const close = () => { net.panel = null; net.questVersion++; };
    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead"><b>ЛЮЧОК «ИЗДЕЛИЯ № 7»</b><span>L01 · ТИШИНА НАД ИЗДЕЛИЕМ</span></div>
          <p className="legsub">Внутри слабо тикает заклинивший взрыватель 2077 года. Что делать с «Изделием № 7»?</p>
          <div className="legacts">
            {hasPermit && (
              <button className="pbtn" onClick={() => { close(); net.legendsCmd({ do: 'l01_defuse' }); sfx('ui'); }}>
                [ПУТЬ А: ОБЕЗВРЕДИТЬ БОМБУ ВДВОЁМ / СОЛО]
              </button>
            )}
            {hasFitil && (
              <button className="pbtn" onClick={() => { close(); net.legendsCmd({ do: 'l01_blow_vote' }); sfx('ui'); }}>
                [ПУТЬ Б: УСТАНОВИТЬ ДЕТОНАТОР ФИТИЛЯ (ГОЛОСОВАНИЕ)]
              </button>
            )}
            {hasCard ? (
              <p className="legnote">У вас есть пропуск «Солнце-2» — идите к восточному люку у края воронки, чтобы запустить реактор (Путь В)!</p>
            ) : (
              <p className="legsub">Подсказка: рядом у края воронки лежит повреждённая плёнка инженера Зотова. Почините её в браслете (ГОЛОСА), чтобы узнать третий путь.</p>
            )}
          </div>
          <div className="legfoot">
            <span>{f.izdelie_board ? 'Плата контактов Ёлки готова' : 'Совет: загляните к Ёлке в мастерскую за платой'}</span>
            <button className="pbtn" onClick={close}>[ОТОЙТИ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
