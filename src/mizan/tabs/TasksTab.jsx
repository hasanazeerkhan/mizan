// Tasks, drawn the Mizan way: a week strip (or the month), the chosen day's tasks with a round
// tick and a status pill, other apps' dates for that day, and a Done card. Data, logic and the
// create / edit sheets are Assist's Tasks (src/apps/tasks), so nothing about the data changes.
import { useEffect, useMemo, useState } from 'react';
import { useData, setData as setStore } from '../../core/store.js';
import { todayISO, addDays, parseISODate, formatDate } from '../../core/dates.js';
import { useToast } from '../../shell/ui.jsx';
import { APPS } from '../../registry.js';
import {
  STATUS_LABEL, STATUSES, setStatus, deleteTask, addTask, isOverdue, tasksForDay, monthCounts, monthGrid, shiftMonth,
  doneStats, doneGroups, oldestDone, weekStart, overdueLabel, timeLabel, inr, summaryText,
} from '../../apps/tasks/logic.js';
import { listProgress, saveMaster, deleteMaster, reorderMasters } from '../../apps/tasks/checklists.js';
import { collectAgenda, agendaByDay, mergeDay } from '../../apps/tasks/agenda.js';
import { addBloodTask } from '../../apps/tasks/blood.js';
import { officeDays } from '../../apps/wfo/logic.js';
import { TaskSheet, RepeatDoneSheet, commit } from '../../apps/tasks/TaskSheet.jsx';
import { TasksSettings } from '../../apps/tasks/Checklists.jsx';
import { Hero, Icon, Check, Ring } from '../ui.jsx';

const AGENDA_APPS = APPS.filter((a) => a.agenda && a.id !== 'tasks');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ST = { todo: 'mz-st todo', progress: 'mz-st progress', done: 'mz-st done' };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function dayTitle(day, today) {
  if (day === today) return 'Today';
  if (day === addDays(today, 1)) return 'Tomorrow';
  if (day === addDays(today, -1)) return 'Yesterday';
  return formatDate(day, { weekday: 'long' });
}

function TaskRow({ t, today, menu, setMenu, onOpen, onTick, onStatus }) {
  const done = t.status === 'done';
  const blood = t.kind === 'blood';
  const late = !done && isOverdue(t, today);
  const p = listProgress(t.lists);
  const bits = [
    late && overdueLabel(t),
    !done && t.time && timeLabel(t.time),
    p.total > 0 && `✓ ${p.done}/${p.total}`,
    t.amount != null && inr(t.amount),
    t.repeat && !blood && '↻ repeats',
  ].filter(Boolean);
  const open = menu === t.id;
  return (
    <div className={'mz-task' + (blood ? ' blood' : '') + (done ? ' done' : '')}>
      <div className="mz-task-row">
        <Check on={done} onClick={onTick} label={done ? `Move ${t.title} back to To do` : `Mark ${t.title} done`} />
        <button className="mz-task-main" onClick={onOpen}>
          <b>{t.emoji ? `${t.emoji} ` : ''}{t.title}</b>
          {bits.length > 0 && <span className={late ? 'late' : ''}>{bits.join(' · ')}</span>}
        </button>
        {!blood && (
          <button className={ST[t.status]} aria-expanded={open} aria-label={`Status: ${STATUS_LABEL[t.status]}. Change`} onClick={() => setMenu(open ? null : t.id)}>
            {STATUS_LABEL[t.status]}
          </button>
        )}
      </div>
      {open && (
        <div className="mz-st-menu" role="listbox" aria-label="Status">
          {STATUSES.map((s) => <button key={s} className={ST[s] + (s === t.status ? ' cur' : '')} onClick={() => onStatus(s)}>{STATUS_LABEL[s]}</button>)}
        </div>
      )}
    </div>
  );
}

function AgendaRow({ a, onOpenApp }) {
  return (
    <button className="mz-ag" onClick={() => onOpenApp(a.app)}>
      <span className="ic"><a.Icon animate={false} /></span>
      <span className="tx"><b>{a.title}</b>{(a.time || a.subtitle) && <span>{[a.time && timeLabel(a.time), a.subtitle].filter(Boolean).join(' · ')}</span>}</span>
      <Icon name="chev" size={16} color="#A3A9BD" />
    </button>
  );
}

function WeekStrip({ day, setDay, today, items, office }) {
  const start = weekStart(day); // Monday
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(start, i));
  const month = formatDate(day, { month: 'long', year: 'numeric' });
  return (
    <div className="mz-card mz-week">
      <div className="mz-week-head">
        <button className="mz-ghost" onClick={() => setDay(addDays(day, -7))} aria-label="Previous week"><Icon name="chev" size={18} /></button>
        <b>{month}</b>
        {day !== today ? <button className="mz-link" onClick={() => setDay(today)}>Today</button> : <span style={{ width: 44 }} />}
        <button className="mz-ghost" onClick={() => setDay(addDays(day, 7))} aria-label="Next week"><Icon name="chev" size={18} /></button>
      </div>
      <div className="mz-week-days" key={start}>
        {days.map((d) => {
          const n = tasksForDay(items, d, today).filter((t) => t.status !== 'done').length;
          const dt = parseISODate(d);
          return (
            <button key={d} className={'mz-wd' + (d === day ? ' sel' : '') + (d === today ? ' today' : '') + (d < today ? ' past' : '')} onClick={() => setDay(d)}
              aria-label={`${formatDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${plural(n, 'open task')}${office.has(d) ? ', office day' : ''}`} aria-pressed={d === day}>
              <span className="w">{WD[dt.getDay()]}</span>
              <span className="n">{dt.getDate()}</span>
              <span className="dots">{Array.from({ length: Math.min(3, n) }).map((_, i) => <i key={i} />)}</span>
              {office.has(d) && <span className="off" title="Office day" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthCard({ day, setDay, today, items, office, agenda }) {
  const [month, setMonth] = useState(day.slice(0, 7));
  useEffect(() => { setMonth(day.slice(0, 7)); }, [day]);
  const counts = monthCounts(items, month);
  const [y, m] = month.split('-').map(Number);
  const go = (by) => { const next = shiftMonth(month, by); setMonth(next); setDay(today.startsWith(next) ? today : `${next}-01`); };
  return (
    <div className="mz-card mz-month">
      <div className="mz-week-head">
        <button className="mz-ghost" onClick={() => go(-1)} aria-label="Previous month"><Icon name="chev" size={18} /></button>
        <b>{new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
        {!today.startsWith(month) ? <button className="mz-link" onClick={() => setDay(today)}>Today</button> : <span style={{ width: 44 }} />}
        <button className="mz-ghost" onClick={() => go(1)} aria-label="Next month"><Icon name="chev" size={18} /></button>
      </div>
      <div className="mz-mgrid wk" aria-hidden="true">{WD.map((d) => <span key={d}>{d.slice(0, 2)}</span>)}</div>
      <div className="mz-mgrid" key={month}>
        {monthGrid(month).map(({ date, inMonth }) => {
          const n = counts[date] || 0;
          if (!inMonth) return <span key={date} className="mz-md other">{Number(date.slice(8))}</span>;
          return (
            <button key={date} className={'mz-md' + (date === day ? ' sel' : '') + (date === today ? ' today' : '') + (date < today ? ' past' : '') + (office.has(date) ? ' office' : '')}
              onClick={() => setDay(date)} aria-pressed={date === day}
              aria-label={`${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}, ${plural(n, 'task')}`}>
              {Number(date.slice(8))}
              {(n > 0 || agenda[date]?.length > 0) && <i className={n > 0 ? '' : 'ag'} />}
            </button>
          );
        })}
      </div>
      {[...office].some((d) => d.startsWith(month)) && <p className="mz-muted"><span className="mz-off-sw" /> Office day</p>}
    </div>
  );
}

function DoneCard({ items, today, onOpen }) {
  const [open, setOpen] = useState(false);
  const [weeks, setWeeks] = useState(2);
  const stats = doneStats(items, today);
  const since = addDays(weekStart(today), -7 * (weeks - 1));
  const groups = open ? doneGroups(items, since) : [];
  const oldest = oldestDone(items);
  return (
    <section className="mz-card">
      <button className="mz-card-head mz-plain" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="mz-badge" style={{ background: 'var(--t-green)' }}><Icon name="check" color="var(--s-green)" /></span>
        <div className="tx"><h2>Done</h2><small>{stats.today} today · {stats.week} this week · {stats.progress} in progress</small></div>
        <span style={{ transform: `rotate(${open ? -90 : 90}deg)`, transition: 'transform .25s', display: 'grid' }}><Icon name="chev" size={18} color="#A3A9BD" /></span>
      </button>
      {open && (
        <div className="mz-reveal">
          {!groups.length && <p className="mz-empty">{oldest ? 'Nothing done in the last two weeks.' : 'Finished tasks show up here.'}</p>}
          {groups.map(({ day, entries }) => (
            <div key={day}>
              <p className="mz-label">{dayTitle(day, today)} · {formatDate(day, { day: 'numeric', month: 'short' })}</p>
              {entries.map((e) => (
                <button key={e.key} className="mz-row mz-plain" style={{ width: '100%' }} onClick={() => onOpen(e.task)}>
                  <span className="mz-check on" style={{ width: 22, height: 22, flexBasis: 22, background: 'var(--s-green)', borderColor: 'var(--s-green)' }}><Icon name="check" color="#fff" sw={3.2} size={11} /></span>
                  <div className="tx"><b className="mz-strike">{e.task.emoji ? `${e.task.emoji} ` : ''}{e.task.title}</b>
                    {(e.summary || e.note) && <span>{e.summary ? summaryText(e.summary) : e.note}</span>}</div>
                  <span className="mz-muted">{e.amount != null ? inr(e.amount) : !e.occurrence ? timeLabel(new Date(e.at).toTimeString().slice(0, 5)) : ''}</span>
                </button>
              ))}
            </div>
          ))}
          {oldest && oldest < since && <button className="mz-btn soft sm" onClick={() => setWeeks((w) => w + 1)}>Show the week before</button>}
          {groups.length > 0 && <p className="mz-muted" style={{ textAlign: 'center' }}>Open a task to move it back to To do or In progress</p>}
        </div>
      )}
    </section>
  );
}

export default function TasksTab({ onSettings, onOpenApp }) {
  const [data] = useData('tasks');
  const [wfo] = useData('wfo');
  const [son] = useData('son');
  const [timeline] = useData('timeline');
  const [wife] = useData('wife');
  const today = todayISO();
  const [day, setDay] = useState(today);
  const [menu, setMenu] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [repeatDone, setRepeatDone] = useState(null);
  const [settings, setSettings] = useState(null);
  const [text, setText] = useState('');
  const toast = useToast();
  const view = data.view === 'month' ? 'month' : 'week';
  const items = data.items || [];

  // Tasks' own sheets keep their layout via body.tasks-ui; mizan.css gives them Mizan's look.
  useEffect(() => {
    document.body.classList.add('tasks-ui');
    return () => document.body.classList.remove('tasks-ui');
  }, []);
  useEffect(() => {
    window.__assistBack = () => { if (menu) { setMenu(null); return true; } return false; };
    return () => { window.__assistBack = null; };
  }, [menu]);

  const from = addDays(day, -40);
  const to = addDays(day, 40);
  const other = { wfo, son, timeline, wife };
  const agenda = useMemo(() => agendaByDay(collectAgenda(AGENDA_APPS, other, from, to, data.calendarSources || {})), [wfo, son, timeline, wife, data.calendarSources, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  const office = data.calendarSources?.wfo === false ? new Set() : officeDays(wfo, from, to);

  const list = tasksForDay(items, day, today);
  const also = agenda[day] || [];
  const doneN = list.filter((t) => t.status === 'done').length;
  const todayList = tasksForDay(items, today, today);
  const todayOpen = todayList.filter((t) => t.status !== 'done').length;

  const move = (t, s) => {
    setMenu(null);
    if (s === t.status) return;
    if (s === 'done' && t.kind === 'blood') { setSheet({ taskId: t.id }); return; }
    if (s === 'done' && t.repeat) { setRepeatDone(t); return; }
    commit((d) => setStatus(d, t.id, s));
    toast(s === 'done' ? 'Done ✓' : `Moved to ${STATUS_LABEL[s]}`);
  };
  const add = () => { setMenu(null); setSheet({ due: day }); };
  const quick = () => {
    const t = text.trim();
    if (!t) return;
    commit((d) => addTask(d, { title: t, due: day }));
    setText('');
    toast(day === today ? 'Added for today' : `Added for ${formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })}`);
  };
  const setView = (v) => { setMenu(null); setStore('tasks', (d) => ({ ...d, view: v === 'month' ? 'month' : 'three' })); };

  return (
    <>
      <Hero motif="kites" label={`Tasks · ${formatDate(today, { weekday: 'short', day: 'numeric', month: 'short' })}`} title="One thing" italic="at a time."
        sub={todayList.length ? `${plural(todayOpen, 'task')} open today · ${todayList.length - todayOpen} done` : 'Nothing due today. Add what\'s on your mind.'}
        onSettings={onSettings} />

      <div className="mz-toolbar">
        <div className="mz-seg" style={{ margin: 0, flex: 1 }}>
          <button className={view === 'week' ? 'on' : ''} onClick={() => setView('week')}>Week</button>
          <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Month</button>
        </div>
        <button className="mz-sq" onClick={() => setSettings({})} aria-label="Checklists and Tasks settings"><Icon name="list" size={20} /></button>
        <button className="mz-sq add" onClick={add} aria-label="New task"><Icon name="plus" size={22} color="#fff" sw={2.2} /></button>
      </div>

      {view === 'week'
        ? <WeekStrip day={day} setDay={setDay} today={today} items={items} office={office} />
        : <MonthCard day={day} setDay={setDay} today={today} items={items} office={office} agenda={agenda} />}

      <section className="mz-card" key={day}>
        <div className="mz-card-head">
          <Ring pct={list.length ? (doneN / list.length) * 100 : 0} size={46} sw={5}>{list.length ? `${doneN}/${list.length}` : '–'}</Ring>
          <div className="tx">
            <h2>{dayTitle(day, today)}</h2>
            <small>{formatDate(day, { weekday: 'short', day: 'numeric', month: 'long' })}{office.has(day) ? ' · office day' : ''}</small>
          </div>
        </div>
        <input className="mz-input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && quick()}
          placeholder={day === today ? 'Add a task for today…' : 'Add a task for this day…'} aria-label="Quick add a task" enterKeyHint="done" />
        <div className="mz-tasks">
          {mergeDay(list, also, today).map((x) => (x.task
            ? <TaskRow key={x.task.id} t={x.task} today={today} menu={menu} setMenu={setMenu}
                onOpen={() => { setMenu(null); setSheet({ taskId: x.task.id }); }}
                onTick={() => move(x.task, x.task.status === 'done' ? 'todo' : 'done')}
                onStatus={(s) => move(x.task, s)} />
            : <AgendaRow key={x.agenda.app + x.agenda.id} a={x.agenda} onOpenApp={onOpenApp} />))}
        </div>
        {!list.length && !also.length && <p className="mz-empty">Nothing planned for this day.</p>}
      </section>

      <DoneCard items={items} today={today} onOpen={(t) => setSheet({ taskId: t.id })} />


      {sheet && (
        <TaskSheet key={sheet.taskId || 'new'} taskId={sheet.taskId} due={sheet.due || day} onClose={() => setSheet(null)}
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
    </>
  );
}
