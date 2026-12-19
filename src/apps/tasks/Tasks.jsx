// Tasks — one-off and repeating things to do with a status (To do / In progress / Done),
// optional checklists copied from master checklists, and other apps' dates read-only.
// Look and layout follow the "Assist app mockups" (body.tasks-ui while open; see styles.css "Tasks: mockup look").
// Header: view toggle (3 days ⇄ Month), + new task, settings. Done is a drawer at the bottom.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useData, setData as setStore, getData } from '../../core/store.js';
import { todayISO, addDays, parseISODate, formatDate } from '../../core/dates.js';
import { AppFrame, useToast } from '../../shell/ui.jsx';
import { useStep, reduceMotion } from '../../core/motion.js';
import { IconBack, IconClock, IconChevDown, IconGear, IconRepeat } from '../../shell/icons.jsx';
import { APPS } from '../../registry.js';
import {
  STATUSES, STATUS_LABEL, setStatus, deleteTask, isOverdue, tasksForDay, monthCounts, monthSummary, monthGrid, shiftMonth, badge,
  doneStats, doneGroups, oldestDone, weekStart, overdueLabel, timeLabel, inr, summaryText,
} from './logic.js';
import { listProgress, saveMaster, deleteMaster, reorderMasters } from './checklists.js';
import { collectAgenda, agendaByDay, mergeDay } from './agenda.js';
import { addBloodTask } from './blood.js';
import { officeDays } from '../wfo/logic.js';
import { TaskSheet, RepeatDoneSheet, commit } from './TaskSheet.jsx';
import { TasksSettings } from './Checklists.jsx';

const BLUE = '#0052CC';
const BLUE_SOFT = '#DEEBFF';
const Svg = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const IconThree = () => <Svg><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M9 4v17M15 4v17" /></Svg>;
const IconMonth = () => <Svg><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9.5h18M3 15h18M9 9.5V21M15 9.5V21" /></Svg>;
const IconPlusBold = () => <Svg><path d="M12 5v14M5 12h14" /></Svg>;
const IconUp = () => <Svg><path d="M6 15l6-6 6 6" /></Svg>;
// Aeroplane = "away at the office" (WFO day).
const IconPlane = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" /></svg>
);
const ChevRight = () => <span style={{ display: 'grid', transform: 'rotate(180deg)' }}><IconBack /></span>;
const DoneDot = () => (
  <svg className="tm-done-dot" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#00875A" />
    <path d="M8 12.5l2.5 2.5L16 9.5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const VIEWS = [['three', '3 days', IconThree], ['month', 'Month', IconMonth]];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const AGENDA_APPS = APPS.filter((a) => a.agenda && a.id !== 'tasks');

// "Today · Sat 12" / "Yesterday · Fri 11" / "Thu 10 Dec"
function dayHeading(day, today) {
  const d = parseISODate(day);
  const short = `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
  if (day === today) return `Today · ${short}`;
  if (day === addDays(today, -1)) return `Yesterday · ${short}`;
  return formatDate(day, { weekday: 'short', day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) }).replace(',', '');
}

// Today's date, re-checked when Assist comes back to the front and at midnight.
function useToday() {
  const [today, setToday] = useState(todayISO());
  useEffect(() => {
    const check = () => setToday(todayISO());
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
    const t = setTimeout(check, midnight - now);
    return () => { document.removeEventListener('visibilitychange', onVis); clearTimeout(t); };
  }, [today]);
  return today;
}

// Other apps' data, for their calendar dates.
function useOtherData() {
  const [wfo] = useData('wfo');
  const [son] = useData('son');
  const [timeline] = useData('timeline');
  const [wife] = useData('wife');
  return { wfo, son, timeline, wife };
}

// ---------- small parts ----------
// Status lozenge with a chevron; tapping it opens the inline picker.
function Lozenge({ status, onClick, open }) {
  return (
    <button type="button" className="tm-loz-btn" onClick={onClick} aria-expanded={open} aria-label={`Status: ${STATUS_LABEL[status]}. Change status`}>
      <span className={'tm-loz ' + status}>{STATUS_LABEL[status]}<IconChevDown /></span>
    </button>
  );
}
function StatusPicker({ onPick, row = false }) {
  return (
    <div className={'tm-pick' + (row ? ' row' : '')} role="listbox" aria-label="Status">
      {STATUSES.map((s) => (
        <button type="button" key={s} role="option" onClick={() => onPick(s)}>
          <span className={'tm-loz ' + s}>{STATUS_LABEL[s]}</span>
        </button>
      ))}
    </div>
  );
}

// Small grey extras: repeats, checklist progress, amount.
function Extras({ task }) {
  const p = listProgress(task.lists);
  if ((!task.repeat || task.kind === 'blood') && !p.total && task.amount == null) return null;
  return (
    <span className="tm-meta">
      {task.repeat && task.kind !== 'blood' && <span aria-label="Repeats" className="tm-meta-i"><IconRepeat /></span>}
      {p.total > 0 && <span className={p.all ? 'ok' : ''}>{p.done}/{p.total}</span>}
      {task.amount != null && <span>{inr(task.amount)}</span>}
    </span>
  );
}
const titleOf = (t) => (t.repeat && t.emoji ? `${t.emoji} ${t.title}` : t.title);

// Card in the three-day view.
function DayCard({ task, today, open, onToggle, onOpen, onPick }) {
  const done = task.status === 'done';
  return (
    <div className={'tm-card' + (done ? ' done' : '') + (task.kind === 'blood' ? ' blood' : '')}>
      <button type="button" className="tm-title" onClick={onOpen}>{titleOf(task)}</button>
      {!done && isOverdue(task, today) && <span className="tm-late">{overdueLabel(task)}</span>}
      {!done && task.time && <span className="tm-meta"><span className="tm-meta-i"><IconClock /></span>{timeLabel(task.time)}</span>}
      <Extras task={task} />
      <Lozenge status={task.status} open={open} onClick={onToggle} />
      {open && <StatusPicker onPick={onPick} />}
    </div>
  );
}

// Row in the month view's day list.
function TaskRow({ task, today, open, onToggle, onOpen, onPick }) {
  const done = task.status === 'done';
  const late = !done && isOverdue(task, today);
  const sub = [late && overdueLabel(task), !done && task.time && timeLabel(task.time)].filter(Boolean).join(' · ');
  return (
    <div className={'tm-row' + (done ? ' done' : '') + (task.kind === 'blood' ? ' blood' : '')}>
      <div className="tm-row-main">
        <button type="button" className="tm-row-title" onClick={onOpen}>
          <span>{titleOf(task)}</span>
          {sub && <span className={'tm-row-sub' + (late ? ' late' : '')}>{sub}</span>}
        </button>
        <Lozenge status={task.status} open={open} onClick={onToggle} />
      </div>
      {open && <StatusPicker onPick={onPick} row />}
    </div>
  );
}

// Another app's date: icon + title, tap opens that app. No status.
function AgendaRow({ item, onOpenApp, compact = false }) {
  return (
    <button type="button" className={'tm-ag' + (compact ? ' compact' : '')} onClick={() => onOpenApp(item.app)} aria-label={`${item.title}. Open ${item.appName}`}>
      <span className="tm-ag-icon"><item.Icon animate={false} /></span>
      <span className="tm-ag-text">
        <span className="tm-ag-title">{item.title}</span>
        {(item.time || item.subtitle) && <span className="tm-ag-sub">{[item.time && timeLabel(item.time), item.subtitle].filter(Boolean).join(' · ')}</span>}
      </span>
    </button>
  );
}

// ‹ title / "N tasks · M done" › — the same bar in 3 days and Month; "Today" shows when you've moved away.
function PeriodBar({ title, sub, onPrev, onNext, onToday, prevLabel, nextLabel }) {
  return (
    <div className="tm-monthbar">
      <button type="button" className="tm-ghost" onClick={onPrev} aria-label={prevLabel}><IconBack /></button>
      <div>
        <b>{title}</b>
        <span>{sub}{onToday && <> · <button type="button" className="tm-today-link" onClick={onToday}>Today</button></>}</span>
      </div>
      <button type="button" className="tm-ghost" onClick={onNext} aria-label={nextLabel}><ChevRight /></button>
    </div>
  );
}

// ---------- three-day view ----------
function ThreeDays({ items, today, start, setStart, cardProps, agenda, office, onOpenApp }) {
  const step = useStep(start);
  const days = [0, 1, 2].map((i) => addDays(start, i));
  const lists = days.map((day) => tasksForDay(items, day, today));
  const total = lists.reduce((n, l) => n + l.length, 0);
  const doneN = lists.reduce((n, l) => n + l.filter((t) => t.status === 'done').length, 0);
  const first = parseISODate(days[0]);
  const last = parseISODate(days[2]);
  const title = first.getMonth() === last.getMonth()
    ? `${first.getDate()} – ${last.getDate()} ${formatDate(days[2], { month: 'long' })}`
    : `${formatDate(days[0], { day: 'numeric', month: 'short' })} – ${formatDate(days[2], { day: 'numeric', month: 'short' })}`;
  return (
    <>
      <div className="tm-period no-swipe step-fade">
        <PeriodBar title={title} sub={`${plural(total, 'task')} · ${doneN} done`}
          onPrev={() => setStart(addDays(start, -1))} onNext={() => setStart(addDays(start, 1))}
          prevLabel="Previous day" nextLabel="Next day" onToday={start !== today ? () => setStart(today) : null} />
      </div>
      <div className={'tm-cols no-swipe ' + (step || 'step-fade')} key={start}>
        {days.map((day) => {
          const list = lists[days.indexOf(day)];
          const also = agenda[day] || [];
          const d = parseISODate(day);
          return (
            <section key={day} className="tm-col" aria-label={dayHeading(day, today)}>
              <div className="tm-col-head">
                <span className={day === today ? 'today' : ''}>{day === today ? 'Today' : WEEKDAYS[d.getDay()]}</span>
                <b>{d.getDate()}{office.has(day) && <span className="tm-away" role="img" aria-label="Office day" title="Office day"><IconPlane /></span>}</b>
              </div>
              {mergeDay(list, also, today).map((x) => (x.task
                ? <DayCard key={x.task.id} task={x.task} today={today} {...cardProps(x.task)} />
                : <AgendaRow key={x.agenda.app + x.agenda.id} item={x.agenda} onOpenApp={onOpenApp} compact />))}
              {!list.length && !also.length && <div className="tm-end">No tasks</div>}
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------- month view ----------
function MonthView({ items, today, month, setMonth, selected, setSelected, cardProps, agenda, office, onOpenApp }) {
  const counts = monthCounts(items, month);
  const sum = monthSummary(items, month);
  const [y, m] = month.split('-').map(Number);
  const title = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const step = useStep(month);
  const go = (by) => {
    const next = shiftMonth(month, by);
    setMonth(next);
    setSelected(today.startsWith(next) ? today : `${next}-01`);
  };
  const list = tasksForDay(items, selected, today);
  const also = agenda[selected] || [];
  const doneCount = list.filter((t) => t.status === 'done').length;
  // Blood: days already donated + the next donation day show their number in red.
  const donated = new Set(items.filter((t) => t.kind === 'blood').flatMap((t) => [...(t.history || []).map((h) => h.date), ...(t.status !== 'done' ? [t.due] : [])]));
  return (
    <>
      <div className="tm-month no-swipe step-fade">
        <PeriodBar title={title} sub={`${plural(sum.total, 'task')} · ${sum.done} done`}
          onPrev={() => go(-1)} onNext={() => go(1)} prevLabel="Previous month" nextLabel="Next month"
          onToday={selected !== today ? () => { setMonth(today.slice(0, 7)); setSelected(today); } : null} />
        <div className="tm-grid tm-wk" aria-hidden="true">{WEEKDAYS.map((d) => <span key={d}>{d}</span>)}</div>
        <div className={'tm-grid ' + step} key={month}>
          {monthGrid(month).map(({ date, inMonth }) => {
            const num = Number(date.slice(8));
            if (!inMonth) return <div key={date} className={'tm-tile other' + (office.has(date) ? ' office' : '')}><span className="n">{num}</span></div>;
            const n = counts[date] || 0;
            const dot = agenda[date]?.length > 0;
            const cls = 'tm-tile' + (date === selected ? ' selected' : date === today ? ' today' : date < today ? ' past' : '') + (donated.has(date) ? ' donated' : '') + (office.has(date) ? ' office' : '');
            return (
              <button type="button" key={date} className={cls} onClick={() => setSelected(date)} aria-pressed={date === selected}
                aria-current={date === today ? 'date' : undefined}
                aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${plural(n, 'task')}${dot ? ', other apps have dates' : ''}${donated.has(date) ? ', blood donation day' : ''}${office.has(date) ? ', office day' : ''}`}>
                <span className="n">{num}</span>
                {n > 0 && <span className="tm-badge">{badge(n)}</span>}
                {dot && <span className="tm-dot" />}
              </button>
            );
          })}
        </div>
        {[...office].some((d) => d.startsWith(month)) && (
          <div className="tm-legend"><span className="tm-legend-sw" aria-hidden="true" />Office day</div>
        )}
      </div>
      <section className="tm-section step-fade" aria-live="polite" key={'day-' + selected}>
        <div className="tm-section-head">
          <h2 className="tm-h">{dayHeading(selected, today)}</h2>
          {list.length > 0 && <span>{plural(list.length, 'task')}{doneCount ? ` · ${doneCount} done` : ''}</span>}
        </div>
        {list.length ? (
          <div className="tm-panel">{list.map((t) => <TaskRow key={t.id} task={t} today={today} {...cardProps(t)} />)}</div>
        ) : <div className="tm-panel tm-empty">No tasks this day</div>}
      </section>
      {also.length > 0 && (
        <section className="tm-section step-fade" key={'also-' + selected}>
          <h2 className="tm-h">Also on this day</h2>
          <div className="tm-panel">{also.map((a) => <AgendaRow key={a.app + a.id} item={a} onOpenApp={onOpenApp} />)}</div>
        </section>
      )}
    </>
  );
}

// ---------- Done tab ----------
function DoneTab({ items, today, onOpen }) {
  const [weeks, setWeeks] = useState(2);
  const since = addDays(weekStart(today), -7 * (weeks - 1));
  const stats = doneStats(items, today);
  const groups = doneGroups(items, since);
  const oldest = oldestDone(items);
  return (
    <>
      <div className="tm-stats">
        <div className="tm-stat green"><b>{stats.today}</b><span>today</span></div>
        <div className="tm-stat"><b>{stats.week}</b><span>this week</span></div>
        <div className="tm-stat blue"><b>{stats.progress}</b><span>in progress</span></div>
      </div>
      {groups.length === 0 && (
        <div className="tm-panel tm-empty">{oldest ? 'Nothing done in the last two weeks.' : 'Finished tasks show up here.'}</div>
      )}
      {groups.map(({ day, entries }) => (
        <section key={day} className="tm-section">
          <h2 className="tm-h">{dayHeading(day, today)}</h2>
          <div className="tm-panel">
            {entries.map((e) => (
              <button type="button" key={e.key} className="tm-done-row" onClick={() => onOpen(e.task)}>
                <DoneDot />
                <span className="tm-done-text">
                  <span className="t">{titleOf(e.task)}</span>
                  {e.summary && <span className="s">{summaryText(e.summary)}</span>}
                  {e.note && <span className="s">{e.note}</span>}
                  {e.occurrence && !e.summary && !e.note && e.task.kind !== 'blood' && <span className="s">Repeating · back in To do</span>}
                </span>
                <span className="tm-done-when">
                  {e.amount != null ? inr(e.amount) : !e.occurrence && timeLabel(new Date(e.at).toTimeString().slice(0, 5))}
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {oldest && oldest < since && (
        <button type="button" className="tm-link" onClick={() => setWeeks((w) => w + 1)}>Show the week before</button>
      )}
      {groups.length > 0 && <p className="tm-hint">Open a task to move it back to To do or In progress</p>}
    </>
  );
}

// Done: a bar at the bottom ("Done · 1 today · 3 this week"); tap to expand / collapse.
function DoneDrawer({ open, setOpen, items, today, onOpen }) {
  const stats = doneStats(items, today);
  const [closing, setClosing] = useState(false);
  const was = useRef(open);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = open;
    if (open) { setClosing(false); return undefined; }
    if (!before || reduceMotion()) return undefined;
    setClosing(true);
    const t = setTimeout(() => setClosing(false), 220);
    return () => clearTimeout(t);
  }, [open]);
  const shown = open || closing;
  return createPortal(
    <>
      {shown && <div className={'tm-drawer-scrim' + (closing ? ' closing' : '')} onClick={() => setOpen(false)} />}
      <section className={'tm-drawer' + (shown ? ' open' : '') + (closing ? ' closing' : '')} aria-label="Done">
        <button type="button" className="tm-drawer-bar" onClick={() => setOpen(!open)} aria-expanded={open}>
          <DoneDot />
          <span className="tm-drawer-title">Done</span>
          <span className="tm-drawer-sum">{stats.today} today · {stats.week} this week</span>
          <span className={'tm-drawer-chev' + (open ? ' up' : '')}><IconUp /></span>
        </button>
        {shown && <div className="tm-drawer-body"><DoneTab items={items} today={today} onOpen={onOpen} /></div>}
      </section>
    </>,
    document.body,
  );
}

// View toggle: one tap switches 3 days ⇄ Month; the icon shows the current view.
function ViewToggle({ view, setView }) {
  const i = Math.max(0, VIEWS.findIndex(([v]) => v === view));
  const [, , Current] = VIEWS[i];
  const [nextView, nextName] = VIEWS[(i + 1) % VIEWS.length];
  return (
    <button type="button" className="tm-sq" onClick={() => setView(nextView)} aria-label={`Switch to ${nextName}`} title={`Switch to ${nextName}`}><Current /></button>
  );
}

// ---------- screen ----------
export default function Tasks({ onBack, onOpenApp = () => {}, launch }) {
  const [data] = useData('tasks');
  const other = useOtherData();
  const today = useToday();
  const [doneOpen, setDoneOpen] = useState(false);
  const [start, setStart] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [picker, setPicker] = useState(null); // task id whose status picker is open
  const [sheet, setSheet] = useState(null); // { taskId } | { due }
  const [repeatDone, setRepeatDone] = useState(null); // task
  const [settings, setSettings] = useState(null); // { startNew }
  const toast = useToast();
  const view = data.view === 'month' ? 'month' : 'three';
  const items = data.items || [];

  // The look covers the sheets too (they render into <body>).
  useEffect(() => {
    document.body.classList.add('tasks-ui');
    return () => document.body.classList.remove('tasks-ui');
  }, []);

  // A new day while open: keep the views pointing at today.
  useEffect(() => {
    setStart(today);
    setMonth(today.slice(0, 7));
    setSelected(today);
  }, [today]);

  // Opened from a notification: show that task.
  useEffect(() => {
    if (!launch?.taskId) return;
    if (getData('tasks').items.some((t) => t.id === launch.taskId)) {
      setSheet({ taskId: launch.taskId });
    }
  }, [launch?.at, launch?.taskId]);

  // Android back: close the open picker, then the Done drawer.
  useEffect(() => {
    window.__assistBack = () => {
      if (picker) { setPicker(null); return true; }
      if (doneOpen) { setDoneOpen(false); return true; }
      return false;
    };
    return () => { window.__assistBack = null; };
  }, [picker, doneOpen]);

  // Other apps' dates for what's on screen.
  const grid = view === 'month' ? monthGrid(month) : null;
  const from = view === 'month' ? grid[0].date : start;
  const to = view === 'month' ? grid[grid.length - 1].date : addDays(start, 2);
  const agenda = agendaByDay(collectAgenda(AGENDA_APPS, other, from, to, data.calendarSources || {}));
  const office = data.calendarSources?.wfo === false ? new Set() : officeDays(other.wfo, from, to);

  const move = (t, s) => {
    setPicker(null);
    if (s === t.status) return;
    if (s === 'done' && t.repeat) return setRepeatDone(t); // done date + amount, then the next date
    commit((d) => setStatus(d, t.id, s));
    toast(`Moved to ${STATUS_LABEL[s]}`);
  };
  const cardProps = (t) => ({
    open: picker === t.id,
    onToggle: () => setPicker((p) => (p === t.id ? null : t.id)),
    onOpen: () => { setPicker(null); setSheet({ taskId: t.id }); },
    onPick: (s) => move(t, s),
  });
  const setView = (v) => { setPicker(null); setStore('tasks', (d) => ({ ...d, view: v })); };
  const add = () => { setPicker(null); setDoneOpen(false); setSheet({ due: view === 'month' ? selected : today }); };

  return (
    <AppFrame
      title="My tasks"
      subtitle={formatDate(today, { weekday: 'long', day: 'numeric', month: 'short' })}
      accent={BLUE} accentSoft={BLUE_SOFT}
      onBack={onBack}
      right={(
        <div className="tm-head-actions">
          <ViewToggle view={view} setView={setView} />
          <button type="button" className="tm-sq tm-new" onClick={add} aria-label="New task"><IconPlusBold /></button>
          <button type="button" className="tm-sq" onClick={() => setSettings({})} aria-label="Tasks settings"><IconGear /></button>
        </div>
      )}
      tabs={[]} swipe={false} hideNav
      onAdd={add}
    >
      {view === 'three' && <ThreeDays items={items} today={today} start={start} setStart={setStart} cardProps={cardProps} agenda={agenda} office={office} onOpenApp={onOpenApp} />}
      {view === 'month' && <MonthView items={items} today={today} month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} cardProps={cardProps} agenda={agenda} office={office} onOpenApp={onOpenApp} />}
      <DoneDrawer open={doneOpen} setOpen={setDoneOpen} items={items} today={today} onOpen={(t) => setSheet({ taskId: t.id })} />

      {sheet && (
        <TaskSheet key={sheet.taskId || 'new'} taskId={sheet.taskId} due={sheet.due || today} onClose={() => setSheet(null)}
          onRepeatDone={(t) => setRepeatDone(t)} onManageChecklists={() => setSettings({ startNew: true })} />
      )}
      {repeatDone && <RepeatDoneSheet task={repeatDone} onClose={() => setRepeatDone(null)} />}
      {settings && (
        <TasksSettings state={data} sources={AGENDA_APPS} startNew={settings.startNew} onClose={() => setSettings(null)}
          onSaveMaster={(m) => setStore('tasks', (d) => saveMaster(d, m))}
          onDeleteMaster={(id) => setStore('tasks', (d) => deleteMaster(d, id))}
          onReorderMasters={(ids) => setStore('tasks', (d) => reorderMasters(d, ids))}
          onOpenBlood={(id) => { setSettings(null); setSheet({ taskId: id }); }}
          onAddBlood={() => { commit((d) => addBloodTask(d, today)); toast('Blood donation card added'); }}
          onRemoveBlood={(id) => { commit((d) => deleteTask(d, id)); toast('Blood donation card removed'); }}
          onToggleSource={(id, on) => setStore('tasks', (d) => ({ ...d, calendarSources: { ...d.calendarSources, [id]: on } }))} />
      )}
    </AppFrame>
  );
}
