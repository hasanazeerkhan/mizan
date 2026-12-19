// Timeline, drawn the Mizan way: "Coming up" as soft date cards, then the years as a vertical
// path with each entry on a pastel card in its category's colour. Data, logic, reminders and
// the entry sheet are Assist's Timeline (src/apps/timeline).
import { useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, formatDate } from '../../core/dates.js';
import { useToast, useConfirm } from '../../shell/ui.jsx';
import { EntrySheet } from '../../apps/timeline/Timeline.jsx';
import { syncTimelineReminders } from '../../apps/timeline/reminders.js';
import { category, categoryLabel, isOnce, byYear, comingUp, saveEntry, deleteEntry, whenLabel, yearsLabel } from '../../apps/timeline/logic.js';
import { Hero, Icon } from '../ui.jsx';

// Category → Mizan tint.
const TONE = { birth: 'green', death: 'indigo', anniversary: 'red', milestone: 'gold', life: 'blue', upcoming: 'purple' };
const toneOf = (id) => TONE[id] || 'orange';

export default function TimelineTab({ onSettings }) {
  const [data, setData] = useData('timeline');
  const [sheet, setSheet] = useState(null);
  const [filter, setFilter] = useState('all');
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();
  const entries = data.entries || [];
  const soon = comingUp(entries, today);
  const groups = byYear(filter === 'all' ? entries : entries.filter((e) => e.category === filter));
  const cats = [...new Set(entries.map((e) => e.category))];

  const commitTl = async (next, message, remindersChanged) => {
    setData(next);
    if (!remindersChanged) return toast(message);
    const res = await syncTimelineReminders().catch(() => null);
    toast(res?.denied ? 'Saved. Turn on notifications to get reminders.' : message);
  };

  return (
    <>
      <Hero motif="house" label="Timeline" title="Birthdays &" italic="days that matter."
        sub={entries.length ? `${entries.length} dates kept · ${soon.length ? `next: ${soon[0].entry.title}, ${whenLabel(soon[0].daysLeft).toLowerCase()}` : 'nothing in the next 90 days'}` : 'Births, anniversaries, milestones and life events.'}
        onSettings={onSettings} />

      <div className="mz-toolbar">
        <div className="mz-chips mz-filter" style={{ margin: 0, flex: 1 }}>
          {cats.length > 1 && <button className={'mz-chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All</button>}
          {cats.length > 1 && cats.map((id) => { const c = category(id); return <button key={id} className={'mz-chip' + (filter === id ? ' on' : '')} onClick={() => setFilter(filter === id ? 'all' : id)}>{c.emoji} {c.label}</button>; })}
        </div>
        <button className="mz-sq add" onClick={() => setSheet({})} aria-label="Add a date"><Icon name="plus" size={22} color="#fff" sw={2.2} /></button>
      </div>

      {soon.length > 0 && (
        <section className="mz-card">
          <div className="mz-card-head">
            <span className="mz-badge" style={{ background: 'var(--t-orange)' }}><Icon name="bell" color="var(--s-orange)" /></span>
            <div className="tx"><h2>Coming up</h2><small>The next 90 days</small></div>
          </div>
          <div className="mz-cu">
            {soon.map(({ entry, on, years, daysLeft }) => {
              const c = category(entry.category);
              const t = toneOf(entry.category);
              return (
                <button key={entry.id} className="mz-cu-row" style={{ background: `var(--t-${t})` }} onClick={() => setSheet({ entry })}>
                  <span className="date" style={{ color: `var(--d-${t})` }}>
                    <b>{formatDate(on, { day: 'numeric' })}</b><small>{formatDate(on, { month: 'short' })}</small>
                  </span>
                  <span className="tx">
                    <b>{c.emoji} {entry.title}</b>
                    <span>{c.label}{years > 0 ? ` · ${yearsLabel(years)}` : ''} · {formatDate(on, { weekday: 'long' })}</span>
                  </span>
                  <span className={'when' + (daysLeft <= 1 ? ' now' : '')} style={{ color: `var(--d-${t})` }}>{whenLabel(daysLeft)}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {!entries.length && (
        <section className="mz-card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--mz-serif)', fontWeight: 500 }}>Your timeline</h2>
          <p className="mz-muted">Add a date whenever it comes to mind. Turn on the bell to be reminded the day before and on the day.</p>
          <button className="mz-btn" onClick={() => setSheet({})}>Add the first one</button>
        </section>
      )}

      <div className="mz-tl">
        {groups.map((g) => (
          <section key={g.year} className="mz-tl-year">
            <h3><span>{g.year}</span>{g.year > today.slice(0, 4) && <small>coming up</small>}</h3>
            {g.entries.map((e) => {
              const c = category(e.category);
              const t = toneOf(e.category);
              const future = e.date >= today;
              return (
                <div key={e.id} className="mz-tl-row">
                  <span className="dot" style={{ background: `var(--t-${t})`, borderColor: `var(--s-${t})` }}>{c.emoji}</span>
                  <button className={'mz-tl-card' + (future ? ' future' : '')} onClick={() => setSheet({ entry: e })}>
                    <span className="cat" style={{ color: `var(--d-${t})` }}>
                      {categoryLabel(e, today)} · {formatDate(e.date, { day: 'numeric', month: 'short' })}
                      <span className="ic">{!isOnce(e) && <span aria-label="Every year">↻</span>}{e.remind && <Icon name="bell" size={13} />}</span>
                    </span>
                    <b>{e.title}</b>
                    {e.notes && <p>{e.notes}</p>}
                  </button>
                </div>
              );
            })}
          </section>
        ))}
      </div>


      {sheet && (
        <EntrySheet
          entry={sheet.entry}
          onClose={() => setSheet(null)}
          onSave={(f) => {
            const before = sheet.entry;
            setSheet(null);
            commitTl(saveEntry(data, f), before ? 'Updated' : f.remind ? 'Saved · reminders set' : 'Saved', f.remind || before?.remind);
          }}
          onDelete={async () => {
            const e = sheet.entry;
            if (!(await confirm(`Delete "${e.title}"?`))) return;
            setSheet(null);
            commitTl(deleteEntry(data, e.id), 'Deleted', e.remind);
          }}
        />
      )}
    </>
  );
}
