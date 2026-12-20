// Today: the sun crosses the sky over your day plan; top three, habits, mood and what needs you.
import { useMemo, useState } from 'react';
import { useData, getData, DEFAULTS } from '../../core/store.js';
import { todayISO, addDays, formatDate } from '../../core/dates.js';
import { APPS } from '../../registry.js';
import { collectAttention, collectComingUp, portfolioChange, compactInr, homeWidgets } from '../../core/home.js';
const W_TINT = { wfo: 'blue', tasks: 'red', son: 'teal', cricket: 'green' };
const W_ICON = { 'w-wfo': 'ticket', 'w-trains': 'ticket', 'w-blood': 'drop', 'w-son': 'smile', 'w-cricket': 'Cricket' };
const inrShort = (n) => { const c = compactInr(n); return `${c.value}${c.unit ? ' ' + c.unit : ''}`; };
import { tasksForDay, setStatus, addTask } from '../../apps/tasks/logic.js';
import { isBlood } from '../../apps/tasks/blood.js';
import { portfolio } from '../../apps/holdwise/calc.js';
import { Sheet, useToast } from '../../shell/ui.jsx';
import { Hero, Card, Check, Icon, Pill, Bar, Stats, greeting, uid, tint, strong, deep } from '../ui.jsx';
import { useNow } from '../Scene.jsx';
import VerseCard from '../VerseCard.jsx';
import { useMizan, habitsOf, streak, toggleIn, weekDays, toMin, nowMin, durLabel } from '../data.js';
import { nextPrayer, untilLabel, placeOn, fmt } from '../prayer.js';

const TAGS = { Work: 'blue', Focus: 'purple', Health: 'green', Family: 'orange', Deen: 'indigo', Break: 'orange', Plan: 'teal', Me: 'purple' };
const MOODS = [['Rough', '😣'], ['Low', '😔'], ['Okay', '😐'], ['Good', '🙂'], ['Great', '😄']];
const TIPS = { Rough: 'Go gentle. Move one task to tomorrow and take a walk.', Low: 'Pick one of your top three and start small.', Okay: 'Steady day. One thing at a time.', Good: 'Good energy: do the hardest thing next.', Great: 'Ride it, and thank Allah for it.' };

function BlockSheet({ block, onSave, onDelete, onClose }) {
  const [f, setF] = useState(block || { start: '09:00', end: '10:00', title: '', tag: 'Work' });
  return (
    <Sheet title={block?.id ? 'Edit time block' : 'Add a time block'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="mz-input" autoFocus value={f.title} placeholder="What is this time for?" aria-label="Title" onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="mz-grid2">
          <label className="mz-muted">From<input className="mz-input" type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
          <label className="mz-muted">To<input className="mz-input" type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
        </div>
        <div className="mz-chips">{Object.keys(TAGS).map((t) => <button key={t} className={'mz-chip' + (f.tag === t ? ' on' : '')} onClick={() => setF({ ...f, tag: t })}>{t}</button>)}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {onDelete && <button className="mz-btn soft" style={{ color: 'var(--s-red)' }} onClick={onDelete}>Delete</button>}
          <button className="mz-btn" style={{ flex: 1 }} disabled={!f.title.trim() || f.end <= f.start} onClick={() => onSave({ ...f, id: f.id || uid(), title: f.title.trim() })}>Save</button>
        </div>
      </div>
    </Sheet>
  );
}

function CloseDay({ summary, onClose, onSave }) {
  const [line, setLine] = useState('');
  return (
    <Sheet title="Close the day" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Stats items={summary} />
        <label className="mz-label">One line for future you</label>
        <textarea className="mz-input" value={line} onChange={(e) => setLine(e.target.value)} placeholder="What went well today?" aria-label="One line for future you" />
        <button className="mz-btn" onClick={() => onSave(line.trim())}>Close the day</button>
      </div>
    </Sheet>
  );
}

const TINTS = ['blue', 'purple', 'green', 'teal', 'orange', 'indigo', 'red', 'gold'];

// Add, rename, change the target of, or remove habits. Ticks already logged stay with each habit's id.
function HabitsSheet({ habits, onClose, onSave }) {
  const [list, setList] = useState(habits.map((h) => ({ ...h })));
  const set = (i, p) => setList((l) => l.map((h, j) => (j === i ? { ...h, ...p } : h)));
  const add = () => setList((l) => [...l, { id: uid(), emoji: '', name: '', target: '', tint: TINTS[l.length % TINTS.length] }]);
  const clean = list.map((h) => ({ ...h, name: h.name.trim(), target: h.target.trim(), emoji: (h.emoji || '').trim() })).filter((h) => h.name);
  return (
    <Sheet title="Your habits" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {list.map((h, i) => (
          <div key={h.id} className="mz-habit-edit" style={{ background: tint(h.tint) }}>
            <input className="mz-input emoji" value={h.emoji || ''} maxLength={4} onChange={(e) => set(i, { emoji: e.target.value })} placeholder="🙂" aria-label="Emoji" />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <input className="mz-input" value={h.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="Habit, e.g. Walk" aria-label="Habit name" />
              <input className="mz-input" value={h.target} onChange={(e) => set(i, { target: e.target.value })} placeholder="Target, e.g. 30 minutes" aria-label="Target" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button className="mz-ghost" style={{ background: strong(h.tint) }} onClick={() => set(i, { tint: TINTS[(TINTS.indexOf(h.tint) + 1) % TINTS.length] })} aria-label="Change colour" />
              <button className="mz-ghost" onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${h.name || 'habit'}`}><Icon name="x" size={16} /></button>
            </div>
          </div>
        ))}
        <button className="mz-btn soft" onClick={add}><Icon name="plus" size={16} /> Add a habit</button>
        <button className="mz-btn" onClick={() => onSave(clean)}>Save</button>
      </div>
    </Sheet>
  );
}

export default function Today({ onSettings, go, onAdd }) {
  const now = useNow(30000);
  const today = todayISO(now);
  const [m, update, patch] = useMizan();
  const [tasks, setTasks] = useData('tasks');
  const [wfo] = useData('wfo');
  const [holdwise] = useData('holdwise');
  useData('son'); useData('wife'); useData('timeline');
  const toast = useToast();
  const [sheet, setSheet] = useState(null);
  const [newTask, setNewTask] = useState('');
  const [closing, setClosing] = useState(false);

  const blocks = [...(m.blocks[today] || [])].sort((a, b) => a.start.localeCompare(b.start));
  const nm = nowMin(now);
  const current = blocks.find((b) => toMin(b.start) <= nm && nm < toMin(b.end));
  const next = blocks.find((b) => toMin(b.start) > nm);
  const left = blocks.filter((b) => toMin(b.end) > nm).length;
  const planned = blocks.reduce((a, b) => a + Math.max(0, toMin(b.end) - toMin(b.start)), 0);
  const doneMin = blocks.reduce((a, b) => a + Math.max(0, Math.min(nm, toMin(b.end)) - toMin(b.start)), 0);

  const habits = habitsOf(m);
  const doneHabits = m.habitLog[today] || [];
  const prayers = m.deen.prayers[today] || {};
  const prayed = Object.values(prayers).filter((v) => v === 'on' || v === 'late').length;
  const place = placeOn(today);
  const np = nextPrayer(now, { method: m.deen.method, school: m.deen.school });

  const all = useMemo(() => Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, getData(k)])), [tasks, wfo, holdwise, m]); // eslint-disable-line react-hooks/exhaustive-deps
  const attention = collectAttention(APPS.filter((a) => a.id !== 'tasks'), all, today);
  const comingUp = collectComingUp(APPS, all, today, 1)[0];
  const pf = holdwise?.lastRates ? portfolio(holdwise, holdwise.lastRates) : null;
  const pfChange = portfolioChange(holdwise);
  const widgets = homeWidgets(all, today);

  const list = tasksForDay(tasks.items || [], today, today).filter((t) => !isBlood(t));
  const top = (m.top[today] || []).filter((id) => list.some((t) => t.id === id));
  const topTasks = list.filter((t) => top.includes(t.id));
  const later = list.filter((t) => !top.includes(t.id));
  const done = list.filter((t) => t.status === 'done').length;
  const toggleTask = (t) => {
    if (t.repeat) { go('tasks'); toast('Repeating tasks are closed in Tasks'); return; }
    setTasks((s) => setStatus(s, t.id, t.status === 'done' ? 'todo' : 'done'));
  };
  const star = (t) => update((d) => {
    const cur = (d.top[today] || []).filter((id) => list.some((x) => x.id === id));
    if (cur.includes(t.id)) return { ...d, top: { ...d.top, [today]: cur.filter((x) => x !== t.id) } };
    if (cur.length >= 3) { toast('Top three is full'); return d; }
    return { ...d, top: { ...d.top, [today]: [...cur, t.id] } };
  });
  const addNew = () => {
    const t = newTask.trim();
    if (!t) return;
    setTasks((s) => addTask(s, { title: t, due: today }));
    setNewTask('');
  };

  const saveBlock = (b) => { update((d) => ({ ...d, blocks: { ...d.blocks, [today]: [...(d.blocks[today] || []).filter((x) => x.id !== b.id), b] } })); setSheet(null); };
  const delBlock = (id) => { update((d) => ({ ...d, blocks: { ...d.blocks, [today]: (d.blocks[today] || []).filter((x) => x.id !== id) } })); setSheet(null); };
  const copyYesterday = () => {
    const y = m.blocks[addDays(today, -1)] || [];
    if (!y.length) { toast('Nothing planned yesterday'); return; }
    update((d) => ({ ...d, blocks: { ...d.blocks, [today]: y.map((b) => ({ ...b, id: uid() })) } }));
  };

  const mood = m.mood[today];
  const [editHabits, setEditHabits] = useState(false);
  const week = weekDays(today);
  const label = `${formatDate(today, { weekday: 'short', day: 'numeric', month: 'short' })} · ${wfo && place === 'Chennai' ? 'Office day, Chennai' : 'Home, Trichy'}`;
  const nowCard = current
    ? { k: `Now · ${durLabel(toMin(current.end) - nm)} left`, t: current.title, s: next ? `Next: ${next.title} at ${next.start}` : 'Last block today' }
    : next ? { k: 'Free time', t: `${next.title} next`, s: `Starts ${next.start} · in ${durLabel(toMin(next.start) - nm)}` }
      : { k: blocks.length ? 'Day planned · all done' : 'No plan yet', t: blocks.length ? 'Time to wind down' : 'Plan your day', s: blocks.length ? 'Close the day when you\'re ready' : 'Add time blocks below' };

  return (
    <>
      <Hero motif="lighthouse" height={580} today={{ blocks: blocks.map((b) => ({ ...b, color: `var(--s-${TAGS[b.tag] || 'indigo'})` })) }}
        label={<><span style={{ width: 7, height: 7, borderRadius: '50%', background: '#E0605A' }} />{label}</>}
        title={`${greeting(now)},`} italic="Hasan." onSettings={onSettings} onAdd={onAdd}>
        <div style={{ position: 'absolute', left: 12, right: 12, bottom: 12, background: 'rgba(255,255,255,.92)', borderRadius: 22, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--ink)', zIndex: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--indigo)' }}>{nowCard.k}</span>
              <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20 }}>{nowCard.t}</span>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{nowCard.s}</span>
            </div>
            <button className="mz-btn sm" style={{ background: m.closed[today] ? 'var(--t-green)' : 'var(--ink)', color: m.closed[today] ? 'var(--d-green)' : '#fff', height: 40, flex: 'none' }} onClick={() => setClosing(true)}>
              <Icon name="moon" size={14} color="currentColor" />{m.closed[today] ? 'Day closed' : 'Close the day'}
            </button>
          </div>
          <Stats items={[['Blocks left', `${left} / ${blocks.length}`], ['Prayers', `${prayed} / 5`], ['Habits', `${doneHabits.length} / ${habits.length}`]]} />
        </div>
      </Hero>

      <div className="mz-tiles">
        <button className="mz-tile" style={{ background: tint('indigo') }} onClick={() => go('deen')}>
          <span className="t" style={{ color: deep('indigo') }}><span className="ic" style={{ background: strong('indigo') }}><Icon name="Deen" color="#fff" /></span>Next prayer</span>
          <p className="v">{np.name}<small> {fmt(np.at)}</small></p>
          <p className="s">in {untilLabel(np.at, now)} · {prayed} of 5 prayed</p>
        </button>
        <button className="mz-tile" style={{ background: tint('gold') }} onClick={() => go('holdwise')}>
          <span className="t" style={{ color: deep('gold') }}><span className="ic" style={{ background: strong('gold') }}><Icon name="Holdwise" color="#fff" /></span>Holdwise</span>
          <p className="v">{pf?.netWorth ? inrShort(pf.netWorth) : '—'}</p>
          <p className="s" style={{ color: pfChange > 0 ? 'var(--d-green)' : pfChange < 0 ? 'var(--d-red)' : undefined, fontWeight: 600 }}>{pfChange ? `${pfChange > 0 ? '▲' : '▼'} ${inrShort(Math.abs(pfChange))} today` : 'Open to refresh rates'}</p>
        </button>
        {widgets.filter((w) => w.app !== 'holdwise').map((w) => {
          const t = W_TINT[w.app] || 'teal';
          return (
            <button key={w.id} className="mz-tile" style={{ background: tint(t) }} onClick={() => go(w.app)}>
              <span className="t" style={{ color: deep(t) }}><span className="ic" style={{ background: strong(t) }}><Icon name={W_ICON[w.id] || 'flag'} color="#fff" /></span>{w.label}</span>
              <p className="v">{w.value}<small> {w.unit}</small></p>
              {w.progress != null && <Bar pct={w.progress * 100} t={t} bg="#fff" />}
              {w.sub && <p className="s" style={{ color: w.tone === 'bad' ? 'var(--d-red)' : undefined }}>{w.sub}</p>}
            </button>
          );
        })}
        {comingUp && (
          <div className="mz-tile" style={{ background: tint('teal') }}>
            <span className="t" style={{ color: deep('teal') }}><span className="ic" style={{ background: strong('teal') }}><Icon name="flag" color="#fff" /></span>Coming up</span>
            <p className="v" style={{ fontSize: 18 }}>{comingUp.title}</p>
            <p className="s">{formatDate(comingUp.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
          </div>
        )}
      </div>

      <VerseCard go={go} />

      <Card icon="clock" t="indigo" title="Your day" sub={`${blocks.length} blocks · ${durLabel(planned)} planned`}
        right={<button className="mz-btn sm" onClick={() => setSheet({})}>+ Block</button>}>
        {!blocks.length && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="mz-btn" style={{ flex: 1 }} onClick={() => setSheet({})}>Plan your day</button>
            <button className="mz-btn soft" onClick={copyYesterday}>Copy yesterday</button>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {blocks.map((b) => {
            const past = toMin(b.end) <= nm, isNow = b === current, t = TAGS[b.tag] || 'indigo';
            return (
              <div key={b.id} style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
                <span style={{ width: 42, flex: '0 0 42px', fontSize: 12, color: 'var(--muted)', paddingTop: 12, fontVariantNumeric: 'tabular-nums' }}>{b.start}</span>
                <button onClick={() => setSheet(b)} style={{ flex: 1, display: 'flex', justifyContent: 'space-between', gap: 8, padding: '10px 12px', borderRadius: 14, border: 0, textAlign: 'left', color: 'var(--ink)', background: past ? '#F6F7FB' : tint(t), opacity: past ? 0.8 : 1, outline: isNow ? '2px solid var(--indigo)' : 'none' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><b style={{ fontSize: 14, fontWeight: 600 }}>{b.title}</b><span style={{ fontSize: 12, color: '#4A5470' }}>{b.start}–{b.end} · {b.tag}</span></span>
                  {isNow && <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', background: 'var(--indigo)', borderRadius: 8, padding: '3px 8px', alignSelf: 'center' }}>NOW</span>}
                </button>
              </div>
            );
          })}
        </div>
        {blocks.length > 0 && <Stats cols={4} items={[['Planned', durLabel(planned)], ['Free', durLabel(Math.max(0, 17 * 60 - planned))], ['Done', durLabel(Math.max(0, doneMin))], ['Left', `${left} blocks`]]} />}
      </Card>

      <Card icon="check" t="orange" title="Today's list" sub={`${done} of ${list.length} done · from your Tasks`}
        right={<span style={{ fontFamily: 'var(--mz-serif)', fontSize: 18, color: 'var(--indigo)' }}>{list.length ? Math.round((done / list.length) * 100) : 0}%</span>}>
        <input className="mz-input" value={newTask} onChange={(e) => setNewTask(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addNew()} placeholder="Add a task and press Enter…" aria-label="New task" />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><p className="mz-label" style={{ color: deep('orange') }}>Top three</p><span className="mz-muted">Tap ★ to promote</span></div>
        {!topTasks.length && <p className="mz-muted">Star up to three tasks that matter most today.</p>}
        {[...topTasks, null, ...later].map((t, i) => t === null ? (later.length ? <p key="later" className="mz-label">Later today</p> : null) : (
          <div key={t.id} style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 48 }}>
            <Check on={t.status === 'done'} onClick={() => toggleTask(t)} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span className={t.status === 'done' ? 'mz-strike' : ''} style={{ fontSize: 14, fontWeight: 600 }}>{t.emoji ? `${t.emoji} ` : ''}{t.title}</span>
              <span style={{ fontSize: 12, color: t.due < today ? 'var(--d-red)' : 'var(--muted)' }}>{t.due < today ? `Overdue · ${formatDate(t.due, { weekday: 'short' })}` : t.time ? t.time : t.status === 'progress' ? 'In progress' : 'Today'}{t.repeat ? ' · repeats' : ''}</span>
            </div>
            <button onClick={() => star(t)} aria-label={top.includes(t.id) ? 'Remove from top three' : 'Make a top three'} style={{ border: 0, background: 'none', padding: 6 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={top.includes(t.id) ? '#F2B36B' : 'none'} stroke={top.includes(t.id) ? '#F2B36B' : '#B9BFD3'} strokeWidth="2" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
            </button>
          </div>
        ))}
        {!list.length && <p className="mz-empty">Nothing due today.</p>}
      </Card>

      {attention.length > 0 && (
        <Card icon="bell" t="red" title="Needs attention" sub="From WFO, family and the rest" right={<Pill t="red">{attention.length}</Pill>}>
          <div>
            {attention.slice(0, 6).map((a) => (
              <div key={a.app + a.id} className="mz-row">
                <span style={{ width: 10, height: 10, flex: '0 0 10px', borderRadius: '50%', background: a.severity === 'critical' ? 'var(--s-red)' : 'var(--s-orange)' }} />
                <div className="tx"><b>{a.title}</b><span>{a.subtitle}</span></div>
                <button className="mz-btn sm soft" onClick={() => go(a.app)}>{a.actionLabel || 'Open'}</button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card icon="leaf" t="green" title="Habits & how you feel" sub={`${doneHabits.length} of ${habits.length} habits today · tap to tick`}
        right={<button className="mz-btn sm soft" onClick={() => setEditHabits(true)}>Edit</button>}>
        <div className="mz-moodbox">
          <b>How are you today?</b>
          <div className="mz-moods">
            {MOODS.map(([n, e]) => (
              <button key={n} className={mood === n ? 'on' : ''} aria-pressed={mood === n} onClick={() => update((d) => ({ ...d, mood: { ...d.mood, [today]: mood === n ? undefined : n } }))}>
                <span className="e">{e}</span><span className="n">{n}</span>
              </button>
            ))}
          </div>
          {mood && <p className="mz-muted" style={{ margin: 0 }}>{TIPS[mood]}</p>}
          <div className="mz-moodweek">
            {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => {
              const e = MOODS.find(([n]) => n === m.mood[d])?.[1];
              return <span key={d}><i>{e || '·'}</i>{d === today ? 'Today' : formatDate(d, { weekday: 'short' })}</span>;
            })}
          </div>
        </div>
        <div className="mz-grid2">
          {habits.map((h) => {
            const on = doneHabits.includes(h.id);
            const st = streak(m.habitLog, h.id, today);
            return (
              <button key={h.id} aria-pressed={on} onClick={() => update((d) => ({ ...d, habitLog: toggleIn(d.habitLog, today, h.id) }))}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6, padding: 12, borderRadius: 18, textAlign: 'left', color: 'var(--ink)', background: tint(h.tint), border: `2px solid ${on ? strong(h.tint) : 'transparent'}`, transition: 'border-color .2s' }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{h.emoji ? `${h.emoji} ` : ''}{h.name}{on ? ' ✓' : ''}</span>
                <span style={{ fontSize: 12, color: '#4A5470' }}>{h.target}{st ? <> · <b style={{ color: deep('orange') }}>{st} day{st === 1 ? '' : 's'}</b></> : ''}</span>
                <span style={{ display: 'flex', gap: 4 }}>
                  {week.map((d) => {
                    const v = (m.habitLog[d] || []).includes(h.id);
                    return <span key={d} style={{ width: 12, height: 12, borderRadius: '50%', boxSizing: 'border-box', background: v ? strong(h.tint) : '#fff', opacity: d === today || !v ? 1 : 0.55, border: d === today ? `1.5px solid ${strong(h.tint)}` : 0 }} />;
                  })}
                </span>
              </button>
            );
          })}
        </div>
        {!habits.length && <p className="mz-empty">No habits yet. Tap Edit to add one.</p>}
      </Card>

      {editHabits && <HabitsSheet habits={habits} onClose={() => setEditHabits(false)}
        onSave={(list) => { update((d) => ({ ...d, habits: list })); setEditHabits(false); toast('Habits saved'); }} />}
      {sheet && <BlockSheet block={sheet.id ? sheet : null} onClose={() => setSheet(null)} onSave={saveBlock} onDelete={sheet.id ? () => delBlock(sheet.id) : null} />}
      {closing && (
        <CloseDay summary={[['Tasks done', `${done} / ${list.length}`], ['Prayers', `${prayed} / 5`], ['Habits', `${doneHabits.length} / ${habits.length}`]]}
          onClose={() => setClosing(false)}
          onSave={(line) => {
            update((d) => ({ ...d, closed: { ...d.closed, [today]: true }, journal: line ? { ...d.journal, entries: [{ id: uid(), date: today, title: 'End of day', text: line, tags: ['day'], mood: d.mood[today] || null }, ...d.journal.entries] } : d.journal }));
            setClosing(false);
            toast('Day closed. Rest well.');
          }} />
      )}
    </>
  );
}
