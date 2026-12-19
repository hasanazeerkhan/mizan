// Timeline — births, deaths, anniversaries, milestones and life events, newest first.
import { useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, toISODate, parseISODate, formatDate } from '../../core/dates.js';
import { AppFrame, Sheet, useToast, useConfirm } from '../../shell/ui.jsx';
import { CalendarSheet } from '../../shell/DatePicker.jsx';
import { IconBell, IconBellOff, IconCalendar, IconRepeat, IconCheck, IconTrash } from '../../shell/icons.jsx';
import { syncTimelineReminders } from './reminders.js';
import { CATEGORIES, category, categoryLabel, isOnce, byYear, comingUp, saveEntry, deleteEntry, nextOccurrence, whenLabel, yearsLabel } from './logic.js';

export function EntrySheet({ entry, onClose, onSave, onDelete }) {
  const [f, setF] = useState(entry ? { ...entry, once: isOnce(entry) } : { category: 'birth', date: todayISO(), title: '', notes: '', remind: false, once: false });
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => { setF((x) => ({ ...x, ...patch })); setError(''); };
  const c = category(f.category);
  const once = f.once || !!c.alwaysOnce;
  const save = () => (f.title.trim() ? onSave(f) : setError('Give it a title.'));
  return (
    <Sheet
      title={entry ? 'Edit entry' : 'New entry'}
      onClose={onClose}
      actions={<>
        {entry && <button type="button" className="sheet-icon" onClick={onDelete} aria-label="Delete entry"><IconTrash /></button>}
        <button type="button" className="sheet-icon primary" onClick={save} aria-label="Save"><IconCheck /></button>
      </>}
    >
      <div className="field">
        <span className="label">Category</span>
        <div className="cat-pick">
          {CATEGORIES.map((k) => (
            <button type="button" key={k.id} className={f.category === k.id ? 'on' : ''} style={{ '--c': k.color, '--c-soft': k.soft }} onClick={() => set({ category: k.id, once: !!k.once })}>
              <span>{k.emoji}</span>{k.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Date</span>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="date-chip on" onClick={() => setPicking(true)}>
            <IconCalendar /><span>{formatDate(f.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </button>
          <button type="button" className={'opt-chip' + (once ? ' on' : '')} disabled={!!c.alwaysOnce} onClick={() => set({ once: !f.once })} aria-pressed={once}>
            <span className="box">{once && <IconCheck />}</span>One-time
          </button>
          <button type="button" className={'bell-chip' + (f.remind ? ' on' : '')} onClick={() => set({ remind: !f.remind })} aria-pressed={f.remind} aria-label={f.remind ? 'Reminder on' : 'Reminder off'}>
            {f.remind ? <IconBell /> : <IconBellOff />}
          </button>
        </div>
        <span className="small muted">
          {once ? 'Happens once' : 'Repeats every year'}
          {f.remind ? ' · reminds the day before & on the day, 9 am' : ''}
        </span>
      </div>
      <div className="field">
        <label htmlFor="tl-title">Title</label>
        <input id="tl-title" type="text" maxLength={80} value={f.title} autoFocus={!entry} placeholder={c.id === 'birth' ? "e.g. Ayaan's birthday" : c.id === 'anniversary' ? 'e.g. Wedding' : 'What happened?'}
          onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="tl-notes">Notes <span className="muted" style={{ fontWeight: 500 }}>· optional</span></label>
        <textarea id="tl-notes" rows={3} value={f.notes} placeholder="A few lines to remember it by" onChange={(e) => set({ notes: e.target.value })} />
      </div>
      {error && <div className="form-error">{error}</div>}
      {picking && (
        <CalendarSheet
          title="When?"
          value={parseISODate(f.date).getTime()}
          allowFuture
          yearJump
          onClose={() => setPicking(false)}
          onPick={(ms) => { set({ date: toISODate(new Date(ms)) }); setPicking(false); }}
        />
      )}
    </Sheet>
  );
}

function Entry({ e, today, onOpen }) {
  const c = category(e.category);
  const once = isOnce(e);
  const next = nextOccurrence(e.date, today, once);
  return (
    <div className={'tl-row' + (next?.years === 0 ? ' future' : '')} style={{ '--c': c.color, '--c-soft': c.soft }}>
      <span className="tl-dot">{c.emoji}</span>
      <button className="tl-card" onClick={onOpen}>
        <div className="tl-head">
          <span className="tl-cat">{categoryLabel(e, today)} · {formatDate(e.date, { day: 'numeric', month: 'short' })}</span>
          <span className="tl-icons">
            {!once && <span className="tl-rep" aria-label="Every year"><IconRepeat /></span>}
            {e.remind && <span className="tl-bell" aria-label="Reminder on"><IconBell /></span>}
          </span>
        </div>
        <div className="tl-title">{e.title}</div>
        {e.notes && <p className="tl-notes">{e.notes}</p>}
      </button>
    </div>
  );
}

function ComingUp({ items, onOpen }) {
  return (
    <div className="card coming">
      <div className="section-title muted" style={{ marginBottom: 6 }}>Coming up</div>
      {items.map(({ entry, on, years, daysLeft }) => {
        const c = category(entry.category);
        return (
          <button key={entry.id} className="cu-row" style={{ '--c': c.color, '--c-soft': c.soft }} onClick={() => onOpen(entry)}>
            <span className="cu-dot">{c.emoji}</span>
            <span className="grow">
              <span className="cu-title">{entry.title}</span>
              <span className="cu-sub">{c.label}{years > 0 ? ` · ${yearsLabel(years)}` : ''} · {formatDate(on, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            </span>
            <span className={'cu-when' + (daysLeft <= 1 ? ' now' : '')}>{whenLabel(daysLeft)}</span>
            {entry.remind && <span className="tl-bell" aria-label="Reminder on"><IconBell /></span>}
          </button>
        );
      })}
    </div>
  );
}

export default function Timeline({ onBack }) {
  const [data, setData] = useData('timeline');
  const [sheet, setSheet] = useState(null); // { entry? }
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();
  const groups = byYear(data.entries);
  const soon = comingUp(data.entries, today);

  const commit = async (next, message, remindersChanged) => {
    setData(next);
    if (!remindersChanged) return toast(message);
    const res = await syncTimelineReminders().catch(() => null);
    toast(res?.denied ? 'Saved. Turn on notifications for Assist to get reminders.' : message);
  };

  return (
    <AppFrame
      title="Timeline"
      subtitle={data.entries.length ? `${data.entries.length} entr${data.entries.length === 1 ? 'y' : 'ies'}` : 'Dates worth keeping'}
      accent="var(--tl)" accentSoft="var(--tl-soft)"
      onBack={onBack}
      tabs={[]} tab="timeline" onTab={() => {}} swipe={false}
      onAdd={() => setSheet({})}
    >
      {groups.length === 0 ? (
        <div className="empty">
          <span className="tile big" style={{ background: 'var(--tl-soft)', color: 'var(--tl)' }}><IconCalendar /></span>
          <p style={{ fontWeight: 800, fontSize: 17, color: 'var(--ink)', marginTop: 10 }}>Your timeline</p>
          <p className="small" style={{ marginTop: 6 }}>Births, anniversaries, milestones and life events. Add one whenever it comes to mind, and turn on the bell to be reminded every year.</p>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => setSheet({})}>Add the first one</button>
        </div>
      ) : (
        <>
        {soon.length > 0 && <ComingUp items={soon} onOpen={(entry) => setSheet({ entry })} />}
        <div className="tl">
          {groups.map((g) => (
            <section key={g.year}>
              <div className="tl-year">{g.year}{g.year > today.slice(0, 4) ? ' · coming up' : ''}</div>
              {g.entries.map((e) => <Entry key={e.id} e={e} today={today} onOpen={() => setSheet({ entry: e })} />)}
            </section>
          ))}
        </div>
        </>
      )}

      {sheet && (
        <EntrySheet
          entry={sheet.entry}
          onClose={() => setSheet(null)}
          onSave={(f) => {
            const before = sheet.entry;
            setSheet(null);
            const changed = f.remind || before?.remind;
            commit(saveEntry(data, f), before ? 'Updated' : f.remind ? 'Saved · reminders set' : 'Saved', changed);
          }}
          onDelete={async () => {
            const e = sheet.entry;
            if (!(await confirm(`Delete "${e.title}"?`))) return;
            setSheet(null);
            commit(deleteEntry(data, e.id), 'Deleted', e.remind);
          }}
        />
      )}
    </AppFrame>
  );
}
