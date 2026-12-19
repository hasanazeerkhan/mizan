// Second Look-style date picking: a chip that says "Today" and opens a month
// calendar to backdate. Future days are disabled unless allowFuture is set.
import { useState } from 'react';
import { Sheet } from './ui.jsx';
import { useStep } from '../core/motion.js';
import { IconBack, IconCalendar, IconX } from './icons.jsx';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const sameDay = (a, b) => {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};

export function shortDate(ms) {
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// yearJump: tapping the month title opens a year grid (recent years first).
export function CalendarSheet({ value, onPick, onClose, allowFuture = false, title, yearJump = false }) {
  const base = new Date(value ?? Date.now());
  const [month, setMonth] = useState(new Date(base.getFullYear(), base.getMonth(), 1));
  const [years, setYears] = useState(false);
  const today = new Date();
  const atCurrent = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const shift = (d) => setMonth(new Date(month.getFullYear(), month.getMonth() + d, 1));
  const step = useStep(month.getTime()); // the days slide in from the side you moved to
  if (years) {
    const top = today.getFullYear() + (allowFuture ? 5 : 0);
    return (
      <Sheet title="Pick a year" onClose={onClose}>
        <div className="year-grid">
          {Array.from({ length: top - 1929 }, (_, i) => top - i).map((y) => (
            <button type="button" key={y} className={y === month.getFullYear() ? 'on' : y === today.getFullYear() ? 'now' : ''}
              onClick={() => { setMonth(new Date(y, month.getMonth(), 1)); setYears(false); }}>{y}</button>
          ))}
        </div>
        <button type="button" className="btn ghost" style={{ marginTop: 14 }} onClick={() => setYears(false)}>Back to {MONTHS[month.getMonth()]}</button>
      </Sheet>
    );
  }
  return (
    <Sheet title={title || 'Pick a date'} onClose={onClose}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month"><IconBack /></button>
        {yearJump
          ? <button type="button" className="chip" onClick={() => setYears(true)} aria-label="Change year">{MONTHS[month.getMonth()]} {month.getFullYear()} ▾</button>
          : <b>{MONTHS[month.getMonth()]} {month.getFullYear()}</b>}
        <button type="button" className="icon-btn" onClick={() => shift(1)} disabled={!allowFuture && atCurrent} style={{ opacity: !allowFuture && atCurrent ? 0.3 : 1 }} aria-label="Next month">
          <span style={{ display: 'grid', transform: 'rotate(180deg)' }}><IconBack /></span>
        </button>
      </div>
      <div className="cal-grid cal-head">{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className={'cal-grid ' + step} key={month.getTime()}>
        {Array.from({ length: month.getDay() }, (_, i) => <span key={'b' + i} />)}
        {Array.from({ length: days }, (_, i) => {
          const d = i + 1;
          const ms = new Date(month.getFullYear(), month.getMonth(), d, 12).getTime();
          const future = new Date(month.getFullYear(), month.getMonth(), d) > today;
          const cls = 'cal-day' + (sameDay(ms, today) ? ' is-today' : '') + (value != null && sameDay(ms, value) ? ' is-selected' : '');
          return (
            <button type="button" key={d} className={cls} disabled={!allowFuture && future} onClick={() => onPick(ms)}>{d}</button>
          );
        })}
      </div>
      <div className="grid2" style={{ marginTop: 14 }}>
        <button type="button" className="btn ghost" onClick={() => onPick(Date.now())}>Today</button>
        <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}

// value: null means "today" (saved with the current time so same-day items keep their order)
export function DateChip({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const custom = value != null;
  return (
    <div className="row" style={{ gap: 4 }}>
      <button type="button" className={'date-chip' + (custom ? ' on' : '')} onClick={() => setOpen(true)}>
        <IconCalendar />
        <span>{custom ? shortDate(value) : 'Today'}</span>
      </button>
      {custom && (
        <button type="button" className="del" onClick={() => onChange(null)} aria-label="Reset to today"><IconX /></button>
      )}
      {open && (
        <CalendarSheet
          value={value ?? Date.now()}
          onClose={() => setOpen(false)}
          onPick={(ms) => {
            setOpen(false);
            onChange(sameDay(ms, Date.now()) ? null : ms);
          }}
        />
      )}
    </div>
  );
}
