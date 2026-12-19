// Personal timeline UI shared by Abdul Ahad and Khadeeja: Coming up + year-by-year history.
import { useState } from 'react';
import { todayISO, toISODate, parseISODate, formatDate } from '../core/dates.js';
import { Sheet } from './ui.jsx';
import { CalendarSheet } from './DatePicker.jsx';
import { IconCalendar, IconCheck, IconTrash, IconBell, IconBellOff, IconRepeat } from './icons.jsx';
import { comingUp, byYear, nextOccurrence, whenLabel, yearsLabel, withTitles } from '../core/miniTimeline.js';

// ageOf(date) → e.g. "3 months" (optional; shown on each entry)
export function MiniTimeline({ entries, onOpen, onAdd, ageOf, emptyText }) {
  const today = todayISO();
  const list = withTitles(entries);
  const soon = comingUp(list, today);
  const groups = byYear(list);
  if (!groups.length) {
    return (
      <div className="empty">
        {emptyText}
        <button className="btn" style={{ marginTop: 14 }} onClick={onAdd}>Add the first one</button>
      </div>
    );
  }
  return (
    <>
      {soon.length > 0 && (
        <div className="card coming">
          <div className="section-title muted" style={{ marginBottom: 6 }}>Coming up</div>
          {soon.map(({ entry, on, years, daysLeft }) => (
            <button key={entry.id} className="cu-row" style={{ '--c': 'var(--accent)', '--c-soft': 'var(--accent-soft)' }} onClick={() => onOpen(entry)}>
              <span className="cu-dot">{entry.emoji}</span>
              <span className="grow">
                <span className="cu-title">{entry.text}</span>
                <span className="cu-sub">{formatDate(on, { weekday: 'short', day: 'numeric', month: 'short' })}{years > 0 ? ` · ${yearsLabel(years)}` : ''}</span>
              </span>
              <span className={'cu-when' + (daysLeft <= 1 ? ' now' : '')}>{whenLabel(daysLeft)}</span>
              {entry.remind && <span className="tl-bell"><IconBell /></span>}
            </button>
          ))}
        </div>
      )}
      <div className="tl mini">
        {groups.map((g) => (
          <section key={g.year}>
            <div className="tl-year">{g.year}</div>
            {g.entries.map((e) => {
              const next = nextOccurrence(e.date, today, !!e.once);
              const age = ageOf?.(e.date);
              return (
                <div key={e.id} className={'tl-row' + (next?.years === 0 ? ' future' : '')} style={{ '--c': 'var(--accent)', '--c-soft': 'var(--accent-soft)' }}>
                  <span className="tl-dot">{e.emoji}</span>
                  <button className="tl-card" onClick={() => onOpen(e)}>
                    <div className="tl-head">
                      <span className="tl-cat">{formatDate(e.date, { day: 'numeric', month: 'short' })}{age ? ` · ${age}` : ''}</span>
                      <span className="tl-icons">
                        {!e.once && <span className="tl-rep" aria-label="Every year"><IconRepeat /></span>}
                        {e.remind && <span className="tl-bell" aria-label="Reminder on"><IconBell /></span>}
                      </span>
                    </div>
                    <div className="tl-text">{e.text}</div>
                  </button>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}

export function MomentSheet({ item, presets, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { emoji: presets[0], text: '', date: todayISO(), once: true, remind: false });
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  const save = () => (f.text.trim() ? onSave(f) : setError('Write something first.'));
  return (
    <Sheet
      title={item ? 'Edit' : 'Add to timeline'}
      onClose={onClose}
      actions={<>
        {item && <button type="button" className="sheet-icon" onClick={onDelete} aria-label="Delete"><IconTrash /></button>}
        <button type="button" className="sheet-icon primary" onClick={save} aria-label="Save"><IconCheck /></button>
      </>}
    >
      <div className="emoji-strip no-swipe">
        <input type="text" maxLength={4} value={f.emoji} onChange={(e) => set({ emoji: e.target.value })} aria-label="Emoji" />
        {presets.map((e) => <button type="button" key={e} className={f.emoji === e ? 'on' : ''} onClick={() => set({ emoji: e })}>{e}</button>)}
      </div>
      <div className="field">
        <textarea autoFocus={!item} rows={3} value={f.text} placeholder="What happened?" aria-label="Text" onChange={(e) => set({ text: e.target.value })} />
      </div>
      <div className="field">
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="date-chip on" onClick={() => setPicking(true)}>
            <IconCalendar /><span>{formatDate(f.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          </button>
          <button type="button" className={'opt-chip' + (f.once ? ' on' : '')} onClick={() => set({ once: !f.once })} aria-pressed={f.once}>
            <span className="box">{f.once && <IconCheck />}</span>One-time
          </button>
          <button type="button" className={'bell-chip' + (f.remind ? ' on' : '')} onClick={() => set({ remind: !f.remind })} aria-pressed={f.remind} aria-label={f.remind ? 'Reminder on' : 'Reminder off'}>
            {f.remind ? <IconBell /> : <IconBellOff />}
          </button>
        </div>
        <span className="small muted">{f.once ? 'Happens once' : 'Repeats every year'}{f.remind ? ' · reminds the day before & on the day, 9 am' : ''}</span>
      </div>
      {error && <div className="form-error">{error}</div>}
      {picking && (
        <CalendarSheet title="When?" value={parseISODate(f.date).getTime()} allowFuture yearJump
          onClose={() => setPicking(false)} onPick={(ms) => { set({ date: toISODate(new Date(ms)) }); setPicking(false); }} />
      )}
    </Sheet>
  );
}
