// Окно баг-репорта по F1: полноценный автоскриншот игры (3D + весь интерфейс), поле описания с мгновенным фокусом (Enter — сохранить на диск) и общий список багов с чекбоксами.
import { useEffect, useRef, useState } from 'react';
import { domToPng } from 'modern-screenshot';
import { useUI } from './store';
import { paintFrame } from './lights';
import { net, serverAddress } from './net';
import { look, markPanel, release, relock } from './input';

interface BugEntry {
  id: string;
  fixed: boolean;
  date: string;
  summary: string;
  hasReport: boolean;
  hasScreenshot: boolean;
  screenshotCount?: number;
}

const apiBase = () => `${location.protocol}//${serverAddress()}/api/bugs`;

/** Синхронно снять текущий 3D-кадр из WebGL до смены кадра */
function captureWebGL(): { canvas: HTMLCanvasElement; dataUrl: string } | null {
  try {
    const w = window as any;
    if (w.__gl && w.__scene && w.__cam && w.__gl.domElement?.isConnected) {
      paintFrame(w.__gl, w.__scene, w.__cam);
      const dataUrl = w.__gl.domElement.toDataURL('image/png');
      if (dataUrl && dataUrl !== 'data:,') return { canvas: w.__gl.domElement, dataUrl };
    }
  } catch { /* нет активного WebGL-контекста */ }
  return null;
}

/** Застывшая копия интерфейса на момент нажатия. Сборка картинки идёт 1–2 секунды, а игра за это время живёт дальше: подсказки, карточки
 *  заданий и полоски врагов успевали погаснуть, и на снимке их не было. Копия стоит за краем экрана, движение в ней выключено */
function freezeUI(webgl: { canvas: HTMLCanvasElement; dataUrl: string } | null): HTMLElement {
  const root = document.getElementById('root') ?? document.body, copy = root.cloneNode(true) as HTMLElement;
  const from = [root, ...root.querySelectorAll<HTMLElement>('*')], to = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  const moving = new Set(document.getAnimations().map(a => (a.effect as KeyframeEffect | null)?.target)), scrolled: [HTMLElement, number, number][] = [];
  from.forEach((a, i) => {
    const b = to[i];
    if (moving.has(a) && b.style) { const s = getComputedStyle(a); b.style.opacity = s.opacity; b.style.transform = s.transform; b.style.filter = s.filter; }
    if (b.style) { b.style.setProperty('animation', 'none', 'important'); b.style.setProperty('transition', 'none', 'important'); }
    if (a.scrollTop || a.scrollLeft) scrolled.push([b, a.scrollLeft, a.scrollTop]);
    if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) (b as HTMLInputElement).value = a.value;
    if (a instanceof HTMLCanvasElement) {   // копия холста пустая: 3D — уже снятый кадр, карта и рисунки — их содержимое
      const img = document.createElement('img'), s = getComputedStyle(a); img.className = a.className; img.style.cssText = (a.getAttribute('style') ?? '') + `;display:${s.display};width:${s.width};height:${s.height}`;
      try { img.src = webgl && a === webgl.canvas ? webgl.dataUrl : a.toDataURL(); } catch { /* чужой холст — останется пустым */ } b.replaceWith(img);
    }
  });
  copy.querySelectorAll('.bugwrap, .bug-toast').forEach(e => e.remove());
  // transform у обёртки делает её точкой отсчёта для position: fixed внутри — копия целиком уезжает за край
  copy.style.cssText += `;position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;overflow:hidden;transform:translateX(-300vw);pointer-events:none`;
  copy.inert = true; document.body.appendChild(copy);
  for (const [e, x, y] of scrolled) { e.scrollLeft = x; e.scrollTop = y; }
  return copy;
}

/** Полный скриншот игровой области: 3D-сцена + весь HTML/CSS интерфейс (HUD, окна, диалоги, браслет), кроме самой модалки багов */
async function captureFullViewport(webgl?: { canvas: HTMLCanvasElement; dataUrl: string } | null): Promise<string | null> {
  const fresh = webgl === undefined ? captureWebGL() : webgl;
  let still: HTMLElement | null = null;
  try {
    still = freezeUI(fresh);
    const png = await domToPng(still, {
      style: { transform: 'none' },
      width: window.innerWidth,
      height: window.innerHeight,
      scale: Math.min(window.devicePixelRatio || 1, 1.5),
      timeout: 5000,
    });
    if (png && png !== 'data:,') return png;
  } catch {
    /* фоллбэк на чистый WebGL ниже */
  } finally {
    still?.remove();
  }
  return fresh?.dataUrl ?? null;
}

function collectMeta() {
  const screen = useUI.getState().screen;
  const meta: Record<string, unknown> = { screen, url: location.href };
  if (screen === 'game') {
    meta.x = Number(net.me.x.toFixed(2));
    meta.y = Number(net.me.y.toFixed(2));
    meta.z = Number(net.me.z.toFixed(2));
    meta.yaw = Number(look.yaw.toFixed(2));
    meta.pitch = Number(look.pitch.toFixed(2));
    if (net.self?.name) meta.hero = net.self.name;
    if (net.vitals?.weapon) meta.weapon = net.vitals.weapon;
  }
  return meta;
}

export function BugReport() {
  const open = useUI(s => s.bug);
  const [tab, setTab] = useState<'new' | 'list'>('new');
  const [text, setText] = useState('');
  const [shots, setShots] = useState<string[]>([]);
  const [activeShot, setActiveShot] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const [meta, setMeta] = useState<Record<string, unknown>>({});
  const [bugs, setBugs] = useState<BugEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wasLocked = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const pendingShot = useRef<Promise<string | null> | null>(null);
  const sessionRef = useRef(0);

  const flashToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  };

  const loadList = async () => {
    setLoading(true);
    try {
      const r = await fetch(apiBase());
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json() as { bugs?: BugEntry[] };
      setBugs(Array.isArray(data.bugs) ? data.bugs : []);
    } catch {
      /* сервер может быть не запущен — покажем ошибку только при попытке сохранить */
    } finally {
      setLoading(false);
    }
  };

  const closeModal = (restoreLock: boolean) => {
    sessionRef.current++;
    pendingShot.current = null;
    release.modalAt = performance.now();
    useUI.getState().set({ bug: false });
    setPreviewId(null);
    setCapturing(false);
    if (restoreLock && wasLocked.current && useUI.getState().screen === 'game') {
      void relock();
    }
    wasLocked.current = false;
  };

  const takeExtraShot = async () => {
    if (capturing || shots.length >= 6) return;
    const sid = sessionRef.current;
    setCapturing(true);
    const p = captureFullViewport();
    pendingShot.current = p;
    const png = await p;
    if (sessionRef.current !== sid) return;
    pendingShot.current = null;
    setCapturing(false);
    if (png) {
      setShots(prev => {
        const next = [...prev, png];
        setActiveShot(next.length - 1);
        return next;
      });
    }
    inputRef.current?.focus();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'F1' && !e.repeat) {
        e.preventDefault();
        e.stopPropagation();
        if (useUI.getState().bug) {
          closeModal(true);
          return;
        }
        const sid = ++sessionRef.current;
        const freshWebgl = captureWebGL();
        const currentMeta = collectMeta();
        wasLocked.current = !!document.pointerLockElement;
        markPanel();
        release.modalAt = performance.now();
        if (document.pointerLockElement) document.exitPointerLock();

        setMeta(currentMeta);
        setText('');
        setErr('');
        setTab('new');
        setPreviewId(null);
        setShots(freshWebgl ? [freshWebgl.dataUrl] : []);
        setActiveShot(0);
        setCapturing(true);
        useUI.getState().set({ bug: true });
        void loadList();

        // Снимаем полноценный снимок всей игровой области (3D + весь HUD/UI поверх)
        const p = captureFullViewport(freshWebgl);
        pendingShot.current = p;
        void p.then((fullPng) => {
          if (sessionRef.current !== sid) return;
          pendingShot.current = null;
          setCapturing(false);
          if (fullPng) {
            setShots(prev => prev.length ? [fullPng, ...prev.slice(1)] : [fullPng]);
          }
        });
        return;
      }
      if (e.code === 'Escape' && useUI.getState().bug) {
        e.preventDefault();
        e.stopPropagation();
        closeModal(true);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => {
    if (!open) return;
    // Игра и браслет слушают клавиши на window — до них ввод из окна не доходит (#033). Ловим на document, а не на самом окне:
    // React слушает корень страницы, он ниже document, поэтому Enter в поле по-прежнему сохраняет. Отпускания клавиш пропускаем — иначе игра решит, что W всё ещё зажата
    const block = (e: KeyboardEvent) => { if (e.code !== 'F1' && e.code !== 'Escape') e.stopPropagation(); };
    document.addEventListener('keydown', block);
    return () => document.removeEventListener('keydown', block);
  }, [open]);

  useEffect(() => {
    if (!open || tab !== 'new') return;
    const focusNow = () => inputRef.current?.focus();
    focusNow();
    const raf = requestAnimationFrame(focusNow);
    const t = window.setTimeout(focusNow, 40);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(t); };
  }, [open, tab]);

  const submit = async () => {
    if (saving) return;
    const clean = text.trim();
    if (!clean) {
      setErr('Опишите проблему перед сохранением.');
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    setErr('');
    try {
      // Если пользователь нажал Enter раньше, чем завершился полный снимок экрана — дождёмся его
      let finalShots = [...shots];
      if (pendingShot.current) {
        const ready = await pendingShot.current;
        if (ready) {
          finalShots = finalShots.length ? [ready, ...finalShots.slice(1)] : [ready];
        }
      }
      const r = await fetch(apiBase(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, screenshots: finalShots, meta }),
      });
      const data = await r.json() as { bug?: BugEntry; error?: string };
      if (!r.ok || !data.bug) throw new Error(data.error || `HTTP ${r.status}`);
      setBugs(prev => [...prev, data.bug!]);
      setText('');
      closeModal(true);
      flashToast(`Баг #${data.bug.id} сохранён в bugs/BUGS.md`);
    } catch (e: any) {
      setErr(`Не удалось сохранить баг: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (item: BugEntry) => {
    const nextFixed = !item.fixed;
    setBugs(prev => prev.map(b => b.id === item.id ? { ...b, fixed: nextFixed } : b));
    try {
      const r = await fetch(`${apiBase()}/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixed: nextFixed }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json() as { bug?: BugEntry };
      if (data.bug) setBugs(prev => prev.map(b => b.id === item.id ? data.bug! : b));
    } catch (e: any) {
      setBugs(prev => prev.map(b => b.id === item.id ? { ...b, fixed: item.fixed } : b));
      setErr(`Не удалось обновить статус #${item.id}: ${e?.message || e}`);
    }
  };

  const removeShot = (idx: number) => {
    setShots(prev => {
      const next = prev.filter((_, i) => i !== idx);
      setActiveShot(cur => Math.max(0, Math.min(cur, next.length - 1)));
      return next;
    });
  };

  const openCount = bugs.filter(b => !b.fixed).length;
  const fixedCount = bugs.length - openCount;
  const currentShot = shots[activeShot] ?? shots[0] ?? null;

  return (
    <>
      {toast && <div className="bug-toast">{toast}</div>}
      {open && (
        <div
          className="bugwrap hackwrap"
          onMouseDown={e => { if (e.target === e.currentTarget) closeModal(true); }}
        >
          <div className="panel bugmodal">
            <header>
              <span>БАГ-РЕПОРТ <kbd>F1</kbd></span>
              <div className="bugtabs">
                <button type="button" className={tab === 'new' ? 'on' : ''} onClick={() => setTab('new')}>Новый баг</button>
                <button type="button" className={tab === 'list' ? 'on' : ''} onClick={() => { setTab('list'); void loadList(); }}>
                  Список ({openCount}/{bugs.length})
                </button>
                <button type="button" className="bugclose" onClick={() => closeModal(true)} title="Закрыть (Esc)">✕</button>
              </div>
            </header>

            {tab === 'new' ? (
              <div className="body">
                {currentShot ? (
                  <div className="bugshot">
                    <img src={currentShot} alt="Скриншот экрана игры" />
                    <div className="bugshot-bar">
                      <span>
                        {capturing
                          ? 'Снимаю полный экран игры…'
                          : shots.length > 1
                            ? `Скриншот ${activeShot + 1} из ${shots.length} (3D + интерфейс)`
                            : 'Скриншот экрана игры (3D + интерфейс)'}
                      </span>
                      <div className="bugshot-btns">
                        {shots.length < 6 && (
                          <button type="button" disabled={capturing} onClick={() => void takeExtraShot()}>
                            + Ещё скрин
                          </button>
                        )}
                        <button type="button" className="del" onClick={() => removeShot(activeShot)}>Убрать</button>
                      </div>
                    </div>
                    {shots.length > 1 && (
                      <div className="bugthumbs">
                        {shots.map((s, i) => (
                          <button
                            key={i}
                            type="button"
                            className={i === activeShot ? 'on' : ''}
                            onClick={() => setActiveShot(i)}
                            title={`Скриншот ${i + 1}`}
                          >
                            <img src={s} alt={`Миниатюра ${i + 1}`} />
                            <span>#{i + 1}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bugshot-empty">
                    <span className="muted small">{capturing ? 'Снимаю полный экран игры…' : 'Скриншот не прикреплён.'}</span>
                    {!capturing && (
                      <button type="button" className="buglink" onClick={() => void takeExtraShot()}>Сделать скрин</button>
                    )}
                  </div>
                )}

                {meta.screen === 'game' && typeof meta.x === 'number' && (
                  <div className="bugmeta muted small">
                    Координаты: x={String(meta.x)}, y={String(meta.y)}, z={String(meta.z)}
                    {meta.weapon ? ` · оружие: ${String(meta.weapon)}` : ''}
                  </div>
                )}

                <textarea
                  ref={inputRef}
                  className="txt bugtext"
                  rows={3}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void submit();
                    }
                  }}
                  placeholder="Опишите проблему и нажмите Enter..."
                  autoFocus
                />

                {err && <div className="err">{err}</div>}

                <div className="bugactions">
                  <span className="muted small"><kbd>Enter</kbd> сохранить · <kbd>Shift+Enter</kbd> перенос · <kbd>Esc</kbd> закрыть</span>
                  <div className="bugbtns">
                    <button type="button" className="btn" onClick={() => closeModal(true)}>Отмена</button>
                    <button type="button" className="btn primary" disabled={saving} onClick={() => void submit()}>
                      {saving ? 'Сохраняю…' : 'Сохранить'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="body buglist-body">
                <div className="bugstats muted small">
                  <span>Открыто: <b>{openCount}</b> · Исправлено: <b>{fixedCount}</b></span>
                  <code>bugs/BUGS.md</code>
                </div>
                {err && <div className="err">{err}</div>}
                {loading && bugs.length === 0 ? (
                  <div className="muted small">Загрузка списка…</div>
                ) : bugs.length === 0 ? (
                  <div className="muted small">Список багов пока пуст.</div>
                ) : (
                  <ul className="buglist">
                    {[...bugs].reverse().map(b => {
                      const count = b.screenshotCount ?? (b.hasScreenshot ? 1 : 0);
                      return (
                        <li key={b.id} className={b.fixed ? 'fixed' : ''}>
                          <label>
                            <input
                              type="checkbox"
                              checked={b.fixed}
                              onChange={() => void toggle(b)}
                            />
                            <span className="bugid">#{b.id}</span>
                            <span className="bugsum">{b.summary}</span>
                          </label>
                          <div className="bugrow-meta">
                            {b.date && <span className="muted small">{b.date}</span>}
                            {count > 0 && (
                              <button
                                type="button"
                                className="buglink"
                                onClick={() => setPreviewId(previewId === b.id ? null : b.id)}
                              >
                                {previewId === b.id ? 'скрыть скрин' : count > 1 ? `скриншоты (${count})` : 'скриншот'}
                              </button>
                            )}
                          </div>
                          {previewId === b.id && count > 0 && (
                            <div className="bugshot-inline">
                              {Array.from({ length: count }, (_, i) => (
                                <img
                                  key={i}
                                  src={`${apiBase()}/${b.id}/screenshot?n=${i + 1}`}
                                  alt={`Баг #${b.id} (${i + 1})`}
                                />
                              ))}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
