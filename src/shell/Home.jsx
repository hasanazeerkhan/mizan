import { useEffect, useState } from 'react';
import { useData } from '../core/store.js';
import { APPS } from '../registry.js';
import { todayISO } from '../core/dates.js';
import { homeSummary, homeWidgets, compactInr } from '../core/home.js';
import { inr } from '../apps/holdwise/calc.js';
import { IconGear } from './icons.jsx';

// Home, top to bottom: today → bento widgets (2 columns, Portfolio first) → apps (icon grid).
// Colour is kept for meaning: red/amber severity and ▲/▼ changes.

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
const dateLine = (now = new Date()) =>
  `${now.toLocaleDateString('en-IN', { weekday: 'long' })}, ${now.getDate()} ${now.toLocaleDateString('en-IN', { month: 'short' })}`;

const appById = (id) => APPS.find((a) => a.id === id);
// Bento rows: Portfolio + Cricket side by side, then WFO, blood and Abdul Ahad three across.
const TOP_ROW = ['w-holdwise', 'w-cricket'];

// "▼ ₹1,240 today" under the Portfolio tile (₹1.2 L style once it's a lakh or more).
function changeText(w) {
  if (w.change == null) return 'Gold, silver & SIP';
  const a = Math.abs(w.change);
  if (a < 0.5) return `No change ${w.changeWhen}`;
  const c = compactInr(a);
  const amt = a < 1e5 ? inr(a) : `${c.value} ${c.unit}`;
  return `${w.change > 0 ? '▲' : '▼'} ${amt} ${w.changeWhen}`;
}


const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Sections rise in one after another on launch only; coming back from an app, the page slide is enough.
let launched = false;
const riseClass = () => (launched ? '' : ' rise');

// Small marker before a row: a status dot for tasks, the app's icon for other apps.
function RowMark({ row }) {
  if (row.app === 'tasks') return <span className={`h-dot ${row.tone}`} />;
  const app = appById(row.app);
  return <span className="h-mini-icon">{app && <app.Icon />}</span>;
}

// "Today": a short summary of the day from Tasks and the other apps.
function TodayCard({ sum, onOpen }) {
  const { counts, rows } = sum;
  const open = (row) => onOpen(row.app, row.taskId ? { taskId: row.taskId } : undefined);
  const bits = [
    counts.overdue && `${counts.overdue} overdue`,
    counts.progress && `${counts.progress} in progress`,
    counts.total - counts.done - counts.overdue - counts.progress > 0 && `${counts.total - counts.done - counts.overdue - counts.progress} to do`,
  ].filter(Boolean);
  const line = counts.total === 0 ? (rows.length ? 'No tasks today' : 'Nothing planned today') : bits.length ? bits.join(' · ') : 'All done for today';
  return (
    <section className={'h-section' + riseClass()} style={{ animationDelay: '60ms' }}>
      <div className="h-section-head">
        <h2>Today</h2>
        {counts.total > 0 && <span className="h-head-meta">{plural(counts.total, 'task')} · {counts.done} done</span>}
      </div>
      <div className="h-card h-today">
        <div className={'h-today-line' + (counts.overdue ? ' bad' : '')}>{line}</div>
        {rows.map((row) => (
          <button type="button" key={row.id} className={`h-trow ${row.tone}`} onClick={() => open(row)}>
            <RowMark row={row} />
            {row.tone === 'agenda' ? (
              <span className="h-row-text">
                <span className="h-row-title">{row.title}</span>
                {row.meta && <span className="h-row-sub">{row.meta}</span>}
              </span>
            ) : (
              <>
                <span className="h-row-title">{row.emoji ? `${row.emoji} ` : ''}{row.title}</span>
                {row.meta && <span className="h-row-meta">{row.meta}</span>}
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

// Bento tiles: one live number per app (Portfolio, WFO this month, blood countdown, Abdul Ahad, Cricket).
function Widget({ w, onOpen }) {
  const app = appById(w.app);
  const tileApp = w.id === 'w-blood' ? null : app;
  const open = () => onOpen(w.app, w.taskId ? { taskId: w.taskId } : undefined);
  const body = (
    <>
      <span className="h-w-head">
        {w.id === 'w-blood' ? <span className="h-w-emoji">🩸</span> : <span className="h-w-icon">{app && <app.Icon />}</span>}
        <span className="h-w-label">{w.label}</span>
      </span>
      <span className="h-w-value"><b>{w.value}</b>{w.unit && <small>{w.unit}</small>}</span>
      {w.progress != null && <span className="h-w-bar"><i style={{ width: `${Math.round(w.progress * 100)}%` }} /></span>}
      <span className="h-w-sub">{w.id === 'w-holdwise' ? changeText(w) : w.sub}</span>
    </>
  );
  const props = { className: `h-card h-w ${w.id} ${w.tone || ''}`, style: { '--w-accent': tileApp?.accent || 'var(--blood-red)' } };
  return <button type="button" {...props} onClick={open}>{body}</button>;
}

export default function Home({ onOpen, onSettings }) {
  const [holdwise] = useData('holdwise');
  const [wfo] = useData('wfo');
  const [timeline] = useData('timeline');
  const [son] = useData('son');
  const [wife] = useData('wife');
  const [cricket] = useData('cricket');
  const [tasks] = useData('tasks');
  const data = { holdwise, wfo, timeline, son, wife, cricket, tasks };
  // Re-read the date when Assist comes back to the front (it may have been open since yesterday).
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const check = () => { if (!document.hidden) setToday(todayISO()); };
    document.addEventListener('visibilitychange', check);
    const t = setInterval(check, 60000);
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(t); };
  }, []);
  useEffect(() => { launched = true; }, []);
  const summary = homeSummary(APPS, data, today);
  const widgets = homeWidgets(data, today);

  return (
    <div className="app-shell home-v2">
      <header className="h-header">
        <div>
          <div className="h-date">{dateLine()}</div>
          <h1 className="h-greet">{greeting()}, Hasan</h1>
        </div>
        <button className="h-settings" onClick={onSettings} aria-label="Settings and backup">
          <IconGear />
        </button>
      </header>
      <main className="screen h-main">
        <TodayCard sum={summary} onOpen={onOpen} />

        {widgets.length > 0 && (
          <div className={'h-bento' + riseClass()} style={{ animationDelay: '120ms' }}>
            {[widgets.filter((w) => TOP_ROW.includes(w.id)), widgets.filter((w) => !TOP_ROW.includes(w.id))]
              .filter((row) => row.length)
              .map((row, i) => (
                <div key={i} className={`h-bento-row n${row.length}`}>
                  {row.map((w) => <Widget key={w.id} w={w} onOpen={onOpen} />)}
                </div>
              ))}
          </div>
        )}

        <section className={'h-section' + riseClass()} style={{ animationDelay: '180ms' }}>
          <div className="h-section-head"><h2>Apps</h2></div>
          <div className="h-apps">
            {APPS.map((app) => (
              <button key={app.id} className="h-app" onClick={() => onOpen(app.id)}>
                <span className="h-app-icon"><app.Icon /></span>
                <span className="h-app-name">{app.name}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
