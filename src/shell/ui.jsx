import { useEffect, useLayoutEffect, useState, createContext, useContext, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { IconBack, IconAddSquare, IconPlus, IconGrip, IconTrash, IconCheck } from './icons.jsx';
import { todayISO, addDays } from '../core/dates.js';
import { useStep, leaveClone } from '../core/motion.js';

// The app being shown (registry entry), so AppFrame can put its icon in the header.
export const CurrentApp = createContext(null);
// Inside Mizan an app is a tab: no header bar or bottom bar of its own (Mizan draws the hero and the nav).
export const EmbedCtx = createContext(false);

// ---------- App frame: header + content + bottom bar with centre "+" ----------
export function AppFrame({ title, subtitle, accent, accentSoft, onBack, tabs, tab, onTab, onAdd, right, below, swipe = true, hideNav = false, children }) {
  const touch = useRef(null);
  const current = useContext(CurrentApp);
  const style = { '--accent': accent, '--accent-soft': accentSoft, '--cols': tabs.length + 1 };
  // Sheets render outside the frame, so share the app's accent with the whole page.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--accent', accent);
    root.setProperty('--accent-soft', accentSoft);
    return () => {
      root.removeProperty('--accent');
      root.removeProperty('--accent-soft');
    };
  }, [accent, accentSoft]);
  const embedded = useContext(EmbedCtx);
  const half = Math.ceil(tabs.length / 2);
  // Switching tabs slides the page in from the side of the tab you picked (or swiped to).
  const step = useStep(tabs.findIndex((t) => t.id === tab));
  const renderTab = (t) => (
    <button key={t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => onTab(t.id)} aria-current={tab === t.id}>
      {t.icon}
      <span className="tab-label">{t.label}</span>
    </button>
  );
  if (embedded) {
    return (
      <div className="app-shell embedded" style={style}>
        {(right || tabs.length > 1) && (
          <div className="emb-bar">
            {tabs.length > 1 ? (
              <div className="emb-tabs" role="tablist">
                {tabs.map((t) => (
                  <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => onTab(t.id)}>{t.label}</button>
                ))}
              </div>
            ) : <div className="emb-title"><b>{title}</b>{subtitle && <span>{subtitle}</span>}</div>}
            {right}
          </div>
        )}
        {below}
        <main className="screen emb-screen" key={tab}>
          <div className={step} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
        </main>
        {!hideNav && onAdd && (
          <button className="fab-float emb-fab" onClick={onAdd} aria-label="Add"><IconPlus /></button>
        )}
      </div>
    );
  }
  return (
    <div className="app-shell" style={style}>
      <header className="topbar">
        <button className="back-btn" onClick={onBack} aria-label="Back to Assist home">
          <IconBack />
        </button>
        {current?.Icon && <div className="tb-icon"><current.Icon animate={false} /></div>}
        <div className="tb-text">
          <h1>{title}</h1>
          {subtitle && <div className="sub">{subtitle}</div>}
        </div>
        {right}
      </header>
      {below}
      <main
        className={'screen' + (tabs.length ? '' : ' no-bar')}
        key={tab}
        onTouchStart={(e) => {
          const t = e.target;
          touch.current = swipe && e.touches.length === 1 && !t.closest('input, textarea, .no-swipe')
            ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (!start || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            const i = tabs.findIndex((t) => t.id === tab);
            const next = tabs[i + (dx < 0 ? 1 : -1)];
            if (next) onTab(next.id);
          }
        }}
      >
        <div className={step} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
      </main>
      {tabs.length ? (
        <nav className="bottombar" hidden={hideNav}>
          {tabs.slice(0, half).map(renderTab)}
          <button className="tab add" onClick={onAdd} aria-label="Add">
            <IconAddSquare />
            <span className="tab-label">Add</span>
          </button>
          {tabs.slice(half).map(renderTab)}
        </nav>
      ) : (
        // No tabs: just a floating + in the corner instead of a whole bar.
        !hideNav && (
          <button className="fab-float" onClick={onAdd} aria-label="Add">
            <IconPlus />
          </button>
        )
      )}
    </div>
  );
}

// ---------- Bottom sheet ----------
// Sheets render into <body> and stack; Escape / Android back closes only the top one.
const sheetStack = [];
export const hasOpenSheet = () => sheetStack.length > 0;

// actions: optional buttons shown on the right of the title (e.g. a Save icon).
export function Sheet({ title, actions, onClose, children }) {
  const id = useRef(Symbol('sheet'));
  // However a sheet closes (✓, backdrop, back button, its app closing), it slides back down.
  const backdrop = useRef(null);
  useLayoutEffect(() => {
    const el = backdrop.current;
    return () => leaveClone(el, 240);
  }, []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const me = id.current;
    sheetStack.push(me);
    const onKey = (e) => {
      if (e.key === 'Escape' && sheetStack[sheetStack.length - 1] === me) {
        e.stopImmediatePropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = sheetStack.indexOf(me);
      if (i >= 0) sheetStack.splice(i, 1);
    };
  }, []);
  return createPortal(
    <div className="sheet-backdrop" ref={backdrop} onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {title && (actions ? <div className="sheet-head"><h2>{title}</h2><div className="sheet-actions">{actions}</div></div> : <h2>{title}</h2>)}
        {children}
      </div>
    </div>,
    document.body
  );
}

// ---------- Sheet header buttons: 🗑 (optional) + ✓ ----------
export function SheetActions({ onSave, onDelete, saveLabel = 'Save', deleteLabel = 'Delete', saveDisabled = false }) {
  return (
    <>
      {onDelete && <button type="button" className="sheet-icon" onClick={onDelete} aria-label={deleteLabel}><IconTrash /></button>}
      <button type="button" className="sheet-icon primary" onClick={onSave} aria-label={saveLabel} disabled={saveDisabled}><IconCheck /></button>
    </>
  );
}

// ---------- Reorder sheet: drag the handle. items = [{ id, icon?, label }] ----------
export function ReorderSheet({ title = 'Reorder', items, onClose, onDone }) {
  const [order, setOrder] = useState(items);
  const [dragging, setDragging] = useState(null);
  const listRef = useRef(null);
  const onMove = (e) => {
    if (!dragging) return;
    const over = [...listRef.current.children].findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (over < 0) return;
    setOrder((cur) => {
      const from = cur.findIndex((d) => d.id === dragging);
      if (from === over) return cur;
      const next = [...cur];
      const [m] = next.splice(from, 1);
      next.splice(over, 0, m);
      return next;
    });
  };
  return (
    <Sheet title={title} onClose={onClose} actions={<SheetActions onSave={() => onDone(order.map((d) => d.id))} saveLabel="Done" />}>
      <p className="small muted" style={{ marginTop: -8, marginBottom: 12 }}>Drag the handle to move</p>
      <ul className="list" ref={listRef} style={{ padding: 0, margin: 0 }}>
        {order.map((d) => (
          <li key={d.id} className={'item reorder' + (dragging === d.id ? ' dragging' : '')} style={{ alignItems: 'center' }}>
            {d.icon && <span style={{ fontSize: 18 }}>{d.icon}</span>}
            <b className="grow" style={{ flex: 1 }}>{d.label}</b>
            <span className="drag-handle" aria-label="Drag to reorder"
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDragging(d.id); }}
              onPointerMove={onMove} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}><IconGrip /></span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

// ---------- Date field: Today / Yesterday shortcuts + a date picker ----------
export function DateField({ label = 'Date', value, onChange, max = todayISO() }) {
  const today = todayISO();
  const yesterday = addDays(today, -1);
  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="date-row">
        <button type="button" className={'chip' + (value === today ? ' on' : '')} onClick={() => onChange(today)}>Today</button>
        <button type="button" className={'chip' + (value === yesterday ? ' on' : '')} onClick={() => onChange(yesterday)}>Yesterday</button>
        <input type="date" className="input" value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} aria-label={label} style={{ flex: 1, minWidth: 0 }} />
      </div>
    </div>
  );
}

export function Seg({ options, value, onChange }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label, disabled]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} disabled={!!disabled} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// ---------- Toasts ----------
function Toast({ text }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    return () => leaveClone(el, 200);
  }, []);
  return <div className="toast" role="status" ref={ref}>{text}</div>;
}

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
const ConfirmCtx = createContext(async () => false);
// const confirm = useConfirm(); if (await confirm('Delete this?')) ...
export const useConfirm = () => useContext(ConfirmCtx);

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null);
  const confirm = useCallback((text, { okLabel = 'Delete', cancelLabel = 'Cancel', danger = true, desc = '' } = {}) =>
    new Promise((resolve) => {
      setMsg(null);
      setAsk({ text, okLabel, cancelLabel, danger, desc, resolve });
    }), []);
  const answer = (value) => {
    ask?.resolve(value);
    setAsk(null);
  };
  const show = useCallback((text) => {
    setMsg({ text, at: Date.now() });
  }, []);
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <ToastCtx.Provider value={show}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        {ask && (
          <Sheet title={ask.text} onClose={() => answer(false)}>
            {ask.desc && <p className="small muted" style={{ marginTop: -6, marginBottom: 16, lineHeight: 1.5 }}>{ask.desc}</p>}
            <div className="grid2">
              <button className="btn ghost" onClick={() => answer(false)}>{ask.cancelLabel}</button>
              <button className={'btn' + (ask.danger ? ' danger-solid' : '')} onClick={() => answer(true)} autoFocus>{ask.okLabel}</button>
            </div>
          </Sheet>
        )}
        {msg && <Toast key={msg.at} text={msg.text} />}
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  );
}
