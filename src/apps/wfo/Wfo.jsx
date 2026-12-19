import { useCallback, useEffect, useRef, useState } from 'react';
import { useData } from '../../core/store.js';
import { uid } from '../../core/platform.js';
import { todayISO, formatDate, toISODate, parseISODate, addDays } from '../../core/dates.js';
import { AppFrame, Sheet, useToast, SheetActions, useConfirm } from '../../shell/ui.jsx';
import { useStep } from '../../core/motion.js';
import { ensurePermission } from '../../core/notify.js';
import { CalendarSheet } from '../../shell/DatePicker.jsx';
import { IconCalendar, IconTrain, IconBack, IconGear, IconHome, IconBuilding, IconPalm, IconCheck, IconHourglass, IconPlus, IconPencil, IconChevDown } from '../../shell/icons.jsx';
import {
  STATUS, PLANS, PICK_PLANS, monthDates, shiftMonth, ymOf, isWorkday, dayOf, planOf, setPlan, planRange, workdaysIn,
  planningMonth, monthStats, trainsOn, upsertTrain, deleteTrain, monthTrips, isConfirmed, ticketLabel,
  BOOKING_WINDOW_DAYS, holidayOn, sortedHolidays, upsertHoliday, deleteHoliday, migrateHolidays,
} from './logic.js';
import { syncWfoReminders } from './reminders.js';
import { suggestions, suggestionYears, needsFetch, fetchFeed } from './holidays.js';
import { ramadansBetween, ramadanDay, showRamadan, nextRamadan, setRamadanStart, setRamadanShown } from './ramadan.js';

const monthTitle = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};
const longDay = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const PLAN_COLORS = { office: 'var(--wfo)', wfh: 'var(--green-2)', leave: 'var(--red)', holiday: 'var(--holiday)' };
const planLabel = (p) => PLANS.find(([k]) => k === p)[1];

// ---------- Day popover: opens right at the tapped date ----------
const PLAN_ICONS = { office: IconBuilding, wfh: IconHome, leave: IconPalm };
const PLAN_NAMES = { office: 'Office', wfh: 'Home', leave: 'Leave' };

function PlanButtons({ active, disabled, onSet }) {
  return (
    <div className="day-pop-opts">
      {PICK_PLANS.map(([k]) => {
        const Icon = PLAN_ICONS[k];
        return (
          <button key={k} type="button" disabled={disabled} className={'day-pop-opt ' + k + (active === k ? ' on' : '')} aria-pressed={active === k}
            onClick={() => onSet(k)}>
            <Icon /><span>{PLAN_NAMES[k]}</span>
          </button>
        );
      })}
    </div>
  );
}

// Popover for a stretch: from the first tapped date to the second.
function RangePopover({ data, from, to, anchor, onSet }) {
  const days = workdaysIn(data, from, to);
  const plans = new Set(days.map((d) => planOf(data, d)));
  const same = plans.size === 1 ? [...plans][0] : null;
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return (
    <div className={'day-pop' + (anchor.above ? ' above' : '')}
      style={{ top: anchor.top, left: anchor.left, '--arrow': anchor.arrow + 'px' }}
      onClick={(e) => e.stopPropagation()}>
      <div className="day-pop-title">
        {formatDate(from, sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – {formatDate(to, { day: 'numeric', month: 'short' })}
        <span className="day-pop-count">{days.length ? `${days.length} working day${days.length === 1 ? '' : 's'}` : 'No working days'}</span>
      </div>
      <PlanButtons active={same} disabled={!days.length} onSet={(k) => onSet(k, days.length)} />
      <div className="day-pop-hint">Weekends{(data.holidays || []).length ? ' and holidays' : ''} are skipped</div>
    </div>
  );
}

function DayPopover({ data, iso, anchor, onSet, ramadan }) {
  const plan = planOf(data, iso);
  const tickets = trainsOn(data, iso);
  const listed = holidayOn(data, iso);
  return (
    <div className={'day-pop' + (anchor.above ? ' above' : '')}
      style={{ top: anchor.top, left: anchor.left, '--arrow': anchor.arrow + 'px' }}
      onClick={(e) => e.stopPropagation()}>
      {!listed && <div className="day-pop-title">{formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })}</div>}
      {ramadan && (
        <div className={'day-pop-ramadan' + (ramadan.last ? ' last' : '')}>
          🌙 Ramadan · day {ramadan.day}{ramadan.last ? ' · last 10 days' : ''}{ramadan.r.tentative ? ' (tentative)' : ''}
        </div>
      )}
      {listed ? (
        <div className="day-pop-note holiday">🎉 {listed.name}</div>
      ) : isWorkday(data, iso) ? (
        <PlanButtons active={plan} onSet={onSet} />
      ) : (
        <div className="day-pop-note">Weekend · at home</div>
      )}
      {tickets.map((t) => (
        <div key={t.id} className="day-pop-ticket">
          <IconTrain /><span>{ticketLabel(t)}</span>
          <span className={'status-pill ' + (isConfirmed(t) ? 'ok' : 'wl')}>{STATUS[t.status]?.label}</span>
        </div>
      ))}
      {!listed && <div className="day-pop-hint">Or tap another date to plan a stretch</div>}
    </div>
  );
}

// ---------- Plan a stretch of days ----------
function PlanSheet({ data, from, to, onClose, onApply }) {
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const [pick, setPick] = useState(null); // 'a' | 'b'
  const [start, end] = a <= b ? [a, b] : [b, a];
  const days = workdaysIn(data, start, end);
  const now = PLANS.map(([p, l]) => [days.filter((d) => planOf(data, d) === p).length, l]).filter(([n]) => n);
  return (
    <Sheet title="Plan days" onClose={onClose}>
      <div className="grid2" style={{ marginBottom: 10 }}>
        <div className="field" style={{ margin: 0 }}>
          <span className="label">From</span>
          <button type="button" className="date-chip on" onClick={() => setPick('a')}><IconCalendar />{longDay(start)}</button>
        </div>
        <div className="field" style={{ margin: 0 }}>
          <span className="label">To</span>
          <button type="button" className="date-chip on" onClick={() => setPick('b')}><IconCalendar />{longDay(end)}</button>
        </div>
      </div>
      <p className="small muted" style={{ marginBottom: 14 }}>
        {days.length ? <><b style={{ color: 'var(--ink)' }}>{days.length} working day{days.length === 1 ? '' : 's'}</b> · weekends{(data.holidays || []).length ? ' and holidays' : ''} skipped{now.length ? ` · now ${now.map(([n, l]) => `${n} ${l}`).join(', ')}` : ''}</> : 'No working days in this range.'}
      </p>
      <div className="plan-choices">
        {PICK_PLANS.map(([p, label]) => (
          <button key={p} className="btn" disabled={!days.length} style={{ background: PLAN_COLORS[p] }} onClick={() => onApply(start, end, p, days.length)}>
            {label}
          </button>
        ))}
      </div>
      {pick && (
        <CalendarSheet allowFuture title={pick === 'a' ? 'From' : 'To'} value={parseISODate(pick === 'a' ? start : end).getTime()} onClose={() => setPick(null)}
          onPick={(ms) => { const iso = toISODate(new Date(ms)); if (pick === 'a') { setA(iso); setB(end); } else { setA(start); setB(iso); } setPick(null); }} />
      )}
    </Sheet>
  );
}

// ---------- Month ----------
function TargetBadge({ s }) {
  if (s.onTrack) {
    return (
      <span className="badge ok" title="Target reached" aria-label="Target reached">
        <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </span>
    );
  }
  return (
    <span className={'badge ' + (s.reachable ? 'todo' : 'bad')} title={s.reachable ? 'More WFO days to plan' : 'Target not reachable'} aria-label={s.reachable ? 'More WFO days to plan' : 'Target not reachable'}>
      <svg viewBox="0 0 24 24"><path d="M12 6.5v7" /><path d="M12 17.5v.01" /></svg>
    </span>
  );
}

function MonthView({ data, ym, setYm, onDay, sel, end, anchor, range, onCancelSel, onSetPlan, onSetRange, onSetTicket }) {
  // Close the popover on a tap outside the calendar (taps on dates are handled by the grid).
  useEffect(() => {
    if (!sel) return undefined;
    const away = (e) => { if (!e.target.closest('.month-card')) onCancelSel(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [sel, onCancelSel]);
  const s = monthStats(data, ym);
  const dates = monthDates(ym);
  const today = todayISO();
  const lead = parseISODate(dates[0]).getDay();
  const trail = (7 - ((lead + dates.length) % 7)) % 7;
  // Whole weeks: the last days of the previous month and the first of the next fill the gaps.
  const cells = [
    ...Array.from({ length: lead }, (_, i) => addDays(dates[0], i - lead)),
    ...dates,
    ...Array.from({ length: trail }, (_, i) => addDays(dates[dates.length - 1], i + 1)),
  ];
  const rows = cells.length / 7;
  const fasts = showRamadan(data) ? ramadansBetween(data, cells[0], cells[cells.length - 1]) : [];
  const gridRef = useRef(null);
  const step = useStep(ym); // the month's days slide in from the side you moved to
  const tap = (iso, i, e) => {
    const grid = gridRef.current, btn = e.currentTarget;
    const row = Math.floor(i / 7);
    const above = rows > 3 && row >= rows - 2;
    const W = 232, gw = grid.clientWidth;
    const center = btn.offsetLeft + btn.offsetWidth / 2;
    const left = Math.max(0, Math.min(gw - W, center - W / 2));
    onDay(iso, {
      top: above ? btn.offsetTop - 8 : btn.offsetTop + btn.offsetHeight + 8,
      left, above, arrow: center - left,
    });
  };
  const pm = planningMonth(data, today);
  const inRange = (iso) => range && iso >= range[0] && iso <= range[1] && isWorkday(data, iso);
  const message = s.onTrack
    ? s.planned > s.target ? `Target met · ${s.planned - s.target} extra WFO` : `${s.target} WFO days planned`
    : s.reachable ? `${s.toPlan} more WFO day${s.toPlan === 1 ? '' : 's'} to plan · ${s.free} free weekday${s.free === 1 ? '' : 's'} left`
      : `Only ${s.free} free weekday${s.free === 1 ? '' : 's'} left — ${s.target} WFO days isn't reachable`;
  return (
    <>
      {!pm.stats.onTrack && pm.ym !== ym && (
        <button className="banner warn plan-banner" onClick={() => setYm(pm.ym)}>
          <span className="plan-banner-text"><b>Booking open till {formatDate(pm.edge, { day: 'numeric', month: 'short' })}</b> · {monthTitle(pm.ym).split(' ')[0].slice(0, 3)} {pm.stats.planned}/{pm.stats.target}</span>
          <span className="plan-banner-go" aria-hidden><IconBack /></span>
        </button>
      )}
      <div className="row between month-nav">
        <button className="icon-btn" onClick={() => setYm(shiftMonth(ym, -1))} aria-label="Previous month"><IconBack /></button>
        <span className="month-nav-title">
          <b>{monthTitle(ym)}</b>
          {ym !== ymOf(today) && <button type="button" className="today-chip" onClick={() => setYm(ymOf(today))}>Today</button>}
        </span>
        <button className="icon-btn" onClick={() => setYm(shiftMonth(ym, 1))} aria-label="Next month"><span style={{ display: 'grid', transform: 'rotate(180deg)' }}><IconBack /></span></button>
      </div>
      <div className="card">
        <div className="day-split" style={{ marginTop: 0 }}>
          <span className="office">
            <TargetBadge s={s} />
            <b>{s.planned}<small>/{s.target}</small></b>WFO
            <i className="split-bar" aria-hidden><i style={{ width: `${Math.min(100, (s.planned / (s.target || 1)) * 100)}%` }} /></i>
          </span>
          <span className="wfh"><b>{s.wfh}</b>WFH</span>
          <span className="leave"><b>{s.leaves}</b>Leave</span>
          <span className="holiday"><b>{s.holidays}</b>Holiday</span>
        </div>
        <p className={'small ' + (s.reachable || s.onTrack ? 'muted' : 'coral')} style={{ marginTop: 10, fontWeight: 650 }}>{message}</p>
      </div>
      <div className="card month-card no-swipe">
        <div className="cal-grid cal-head">{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d}>{d}</span>)}</div>
        <div className={'cal-grid ' + step} key={ym} ref={gridRef} style={{ position: 'relative' }}>
          {cells.map((iso, i) => {
            const plan = planOf(data, iso);
            const rd = ramadanDay(fasts, iso);
            const cls = ['wfo-day',
              rd && (rd.last ? 'ramadan-last' : 'ramadan'),
              ymOf(iso) !== ym && 'other',
              !isWorkday(data, iso) && 'weekend',
              isWorkday(data, iso) ? plan : dayOf(data, iso) && plan,
              (iso === sel || inRange(iso)) && 'selected',
              iso === today && 'today',
              iso < today && 'past'].filter(Boolean).join(' ');
            return (
              <button key={iso} className={cls} onClick={(e) => tap(iso, i, e)}>
                <span className="n">{Number(iso.slice(8))}</span>
                {plan === 'leave' && isWorkday(data, iso) && <span className="day-mark" aria-label="Leave">🌴</span>}
                {plan === 'holiday' && <span className="day-mark" aria-label="Holiday">🎉</span>}
              </button>
            );
          })}
          {sel && anchor && (end
            ? <RangePopover data={data} from={sel < end ? sel : end} to={sel < end ? end : sel} anchor={anchor} onSet={onSetRange} />
            : <DayPopover data={data} iso={sel} anchor={anchor} ramadan={ramadanDay(fasts, sel)} onSet={(p) => onSetPlan(sel, p)} />)}
        </div>
      </div>
      <TripsCard data={data} ym={ym} onSet={onSetTicket} />
      <div className="fab-space" aria-hidden />
    </>
  );
}

// ---------- Trains in the month, grouped by trip ----------
// One status chip per train: Not booked (amber) / Waiting (gold) / Confirmed (green);
// tap it to pick another. Before IRCTC opens it is a grey "Opens 28 Jan".
const TICKET_CHOICES = [['CNF', 'Confirmed', IconCheck], ['WL', 'Waiting list', IconHourglass], [null, 'Not booked', null]];
const statusOf = (r) => (r.ticket ? (isConfirmed(r.ticket) ? 'CNF' : 'WL') : null);

function TicketChip({ row, open, onOpen, onPick }) {
  const st = statusOf(row);
  if (!row.ticket && !row.open) {
    return <span className="tchip opens">Opens {formatDate(row.opens, { day: 'numeric', month: 'short' })}</span>;
  }
  const [cls, label, Icon] = st === 'CNF' ? ['ok', 'Confirmed', IconCheck] : st ? ['wl', 'Waiting', IconHourglass] : ['todo', 'Not booked', null];
  return (
    <span className="tchip-wrap">
      <button type="button" className={'tchip ' + cls} onClick={onOpen} aria-haspopup="listbox" aria-expanded={open}>
        {Icon && <Icon />}{label}<IconChevDown />
      </button>
      {open && (
        <span className="tchip-menu" role="listbox" aria-label="Ticket">
          {TICKET_CHOICES.map(([v, l, I]) => (
            <button type="button" key={l} role="option" aria-selected={st === v} className={v === 'CNF' ? 'ok' : v ? 'wl' : 'todo'} onClick={() => onPick(v)}>
              <span className="dot" />{l}{st === v && <IconCheck />}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

const tripTitle = (g) => (g.start === g.end
  ? formatDate(g.start, { weekday: 'short', day: 'numeric', month: 'short' })
  : `${formatDate(g.start, ymOf(g.start) === ymOf(g.end) ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} – ${formatDate(g.end, { day: 'numeric', month: 'short' })}`);
// "Mon 4 · night train" (the night before) / "Fri 8 · day after"
function rowWhen(g, r) {
  // The trip heading already names the month: "Mon 4" is enough here.
  const d = `${formatDate(r.date, { weekday: 'short' })} ${Number(r.date.slice(8))}${g.start ? '' : ` ${formatDate(r.date, { month: 'short' })}`}`;
  if (!g.start) return d;
  if (r.dir === 'onward' && r.date < g.start) return `${d} · night train`;
  if (r.dir === 'return' && r.date > g.end) return `${d} · day after`;
  return d;
}

function TripsCard({ data, ym, onSet }) {
  const groups = monthTrips(data, ym);
  const [menu, setMenu] = useState(null); // row key with its menu open
  useEffect(() => {
    if (!menu) return undefined;
    const away = (e) => { if (!e.target.closest('.tchip-wrap')) setMenu(null); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [menu]);
  if (!groups.length) return null;
  return (
    <div className="card">
      <h2>Trains in {monthTitle(ym).split(' ')[0]}</h2>
      <div className="trip-groups">
        {groups.map((g) => (
          <div key={g.id} className="trip-group">
            <div className="trip-head">
              <b>{g.start ? tripTitle(g) : 'Other tickets'}</b>
              {g.start && <span>{g.days === 1 ? 'Day trip' : `${g.days} office days`}</span>}
            </div>
            {g.rows.map((r) => {
              const key = r.date + r.dir;
              const home = r.dir === 'return';
              return (
                <div key={key} className="trip-row">
                  <span className={'trip-ic ' + (home ? 'home' : 'office')}>{home ? <IconHome /> : <IconBuilding />}</span>
                  <span className="trip-what">
                    <b>{home ? 'To home' : 'To office'}</b>
                    <span>{rowWhen(g, r)}</span>
                  </span>
                  <TicketChip row={r} open={menu === key} onOpen={() => setMenu((m) => (m === key ? null : key))}
                    onPick={(v) => { setMenu(null); onSet(r, v); }} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Settings ----------
function HolidaySheet({ holiday, onClose, onSave, onDelete }) {
  const [date, setDate] = useState(holiday?.date || todayISO());
  const [name, setName] = useState(holiday?.name || '');
  const [pick, setPick] = useState(false);
  return (
    <Sheet title={holiday?.id ? 'Edit holiday' : 'Add holiday'} onClose={onClose}
      actions={<SheetActions onSave={() => onSave({ id: holiday?.id || uid(), date, name })} onDelete={holiday?.id ? onDelete : null} />}>
      <div className="field">
        <span className="label">Date</span>
        <button type="button" className="date-chip on" onClick={() => setPick(true)}><IconCalendar />{formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</button>
      </div>
      <div className="field">
        <label htmlFor="hol-name">Holiday</label>
        <input id="hol-name" type="text" maxLength={50} value={name} autoFocus={!holiday?.name} placeholder="e.g. Pongal" onChange={(e) => setName(e.target.value)} />
      </div>
      {pick && (
        <CalendarSheet allowFuture yearJump title="Date" value={parseISODate(date).getTime()} onClose={() => setPick(false)}
          onPick={(ms) => { setDate(toISODate(new Date(ms))); setPick(false); }} />
      )}
    </Sheet>
  );
}

const shortDate = (iso) => (
  <span style={{ minWidth: 92, fontWeight: 650 }}>{formatDate(iso, { day: 'numeric', month: 'short' })} <span className="small muted">{formatDate(iso, { weekday: 'short' })}</span></span>
);

// ---------- Suggested holidays (weekdays only): add the ones the office gives ----------
function Suggestions({ data, onChange, onEdit, onRefresh, loading }) {
  const today = todayISO();
  const years = suggestionYears(data.holidayFeed, today);
  const [year, setYear] = useState(Number(today.slice(5, 7)) >= 11 ? years[years.length - 1] : years[0]); // Nov–Dec: next year
  const rows = suggestions(data, year, today);
  const add = (h) => onChange((d) => upsertHoliday(d, { id: uid(), date: h.date, name: h.name }));
  const feed = data.holidayFeed;
  return (
    <div style={{ marginBottom: 18 }}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <div className="group-heading" style={{ margin: 0 }}>Suggested · {year}</div>
        {years.length > 1 && (
          <div className="row" style={{ gap: 6 }}>
            {years.map((y) => <button key={y} type="button" className={'chip' + (y === year ? ' on' : '')} onClick={() => setYear(y)}>{y}</button>)}
          </div>
        )}
      </div>
      {rows.length ? (
        <div className="list joined">
          {rows.map((h) => (
            <div key={h.date + h.name} className="item" style={{ alignItems: 'center' }}>
              {shortDate(h.date)}
              <span className="grow">
                <span className="title">{h.name}</span>
                {h.tentative && <span className="meta" style={{ display: 'block' }}>Date may change</span>}
              </span>
              <button type="button" className="icon-btn" aria-label={`Edit ${h.name} before adding`} onClick={() => onEdit(h)}><IconPencil /></button>
              <button type="button" className="icon-btn" aria-label={`Add ${h.name}`} onClick={() => add(h)}><IconPlus /></button>
            </div>
          ))}
        </div>
      ) : (
        <p className="small muted" style={{ textAlign: 'center', padding: '8px 0' }}>Nothing left to suggest for {year}.</p>
      )}
      <p className="small muted" style={{ marginTop: 8 }}>
        {feed ? `Dates from Google's India holiday calendar · checked ${formatDate(feed.fetchedOn, { day: 'numeric', month: 'short' })}` : 'Festival dates (Ramzan, Deepavali…) load when online.'}
        {' '}<button type="button" className="link-btn" disabled={loading} onClick={onRefresh} style={{ background: 'none', border: 0, padding: 0, color: 'var(--wfo)', fontWeight: 650 }}>{loading ? 'Checking…' : 'Check now'}</button>
      </p>
    </div>
  );
}

function HolidaysSheet({ data, onChange, onClose, onRefresh, loading }) {
  const [edit, setEdit] = useState(null); // null | 'new' | holiday
  const confirm = useConfirm();
  const list = sortedHolidays(data);
  const years = [...new Set(list.map((h) => h.date.slice(0, 4)))];
  const save = (h) => { onChange((d) => upsertHoliday(d, h)); setEdit(null); };
  const remove = async (h) => {
    if (await confirm(`Delete "${h.name}"?`)) { onChange((d) => deleteHoliday(d, h.id)); setEdit(null); }
  };
  return (
    <Sheet title="Holidays" onClose={onClose}
      actions={<><button type="button" className="sheet-icon" onClick={() => setEdit('new')} aria-label="Add holiday"><IconPlus /></button><SheetActions onSave={onClose} saveLabel="Done" /></>}>
      <Suggestions data={data} onChange={onChange} onEdit={(h) => setEdit({ date: h.date, name: h.name })} onRefresh={onRefresh} loading={loading} />
      {!list.length && <p className="small muted" style={{ textAlign: 'center', padding: '8px 0' }}>Nothing on your list yet. Add from the suggestions, or tap + for your own.</p>}
      {years.map((y) => (
        <div key={y} style={{ marginBottom: 14 }}>
          <div className="group-heading">My holidays · {y}</div>
          <div className="list joined">
            {list.filter((h) => h.date.startsWith(y)).map((h) => (
              <button type="button" key={h.id} className="item" style={{ textAlign: 'left', alignItems: 'center' }} onClick={() => setEdit(h)}>
                {shortDate(h.date)}
                <span className="grow title">{h.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      {edit && (
        <HolidaySheet holiday={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSave={save} onDelete={() => remove(edit)} />
      )}
    </Sheet>
  );
}

// ---------- Ramadan: tentative start date, change it if the moon says otherwise ----------
const RAMADAN_SOURCE = {
  feed: "Tentative · from Google's India holiday calendar",
  calc: 'Estimated from the Islamic calendar · loads the official date when online',
  mine: 'Your date',
};

function RamadanRow({ data, onChange, onRefresh, loading }) {
  const [open, setOpen] = useState(false);
  const r = nextRamadan(data, todayISO());
  return (
    <>
      <button type="button" className="item" style={{ width: '100%', textAlign: 'left', alignItems: 'center', marginBottom: 14 }} onClick={() => setOpen(true)}>
        <span className="grow title">🌙 Ramadan</span>
        <span className="small muted">{!showRamadan(data) ? 'Hidden' : r ? `Starts ${formatDate(r.start, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Not known'} ›</span>
      </button>
      {open && <RamadanSheet data={data} onChange={onChange} onClose={() => setOpen(false)} onRefresh={onRefresh} loading={loading} />}
    </>
  );
}

function RamadanSheet({ data, onChange, onClose, onRefresh, loading }) {
  const [pick, setPick] = useState(false);
  const r = nextRamadan(data, todayISO());
  const d = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <Sheet title="Ramadan" onClose={onClose} actions={<SheetActions onSave={onClose} saveLabel="Done" />}>
      <label className="check" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={showRamadan(data)} onChange={(e) => onChange((x) => setRamadanShown(x, e.target.checked))} />
        <span>Show on the calendar</span>
      </label>
      {r ? (
        <>
          <div className="field">
            <span className="label">Fasting starts</span>
            <button type="button" className="date-chip on" onClick={() => setPick(true)}><IconCalendar />{d(r.start)}</button>
            <span className="small muted" style={{ display: 'block', marginTop: 6 }}>{RAMADAN_SOURCE[r.source]}</span>
          </div>
          <div className="list joined" style={{ marginBottom: 12 }}>
            <div className="item"><span className="grow">Last 10 days from</span><b>{formatDate(r.lastFrom, { weekday: 'short', day: 'numeric', month: 'short' })}</b></div>
            <div className="item"><span className="grow">Last fast</span><b>{formatDate(r.end, { weekday: 'short', day: 'numeric', month: 'short' })}</b></div>
            <div className="item"><span className="grow">Eid</span><b>{formatDate(r.eid, { weekday: 'short', day: 'numeric', month: 'short' })}</b></div>
            <div className="item"><span className="grow">Days</span><b>{r.days}</b></div>
          </div>
          {r.source === 'mine' && (
            <button type="button" className="btn ghost" style={{ width: '100%', marginBottom: 12 }} onClick={() => onChange((x) => setRamadanStart(x, r.id, null))}>
              Use the calendar date ({formatDate(r.base, { day: 'numeric', month: 'short' })})
            </button>
          )}
        </>
      ) : (
        <p className="small muted" style={{ marginBottom: 12 }}>The date isn't known yet. Check when online.</p>
      )}
      <p className="small muted">
        {data.holidayFeed ? `Dates checked ${formatDate(data.holidayFeed.fetchedOn, { day: 'numeric', month: 'short' })}.` : 'Dates load when online.'}
        {' '}<button type="button" className="link-btn" disabled={loading} onClick={onRefresh} style={{ background: 'none', border: 0, padding: 0, color: 'var(--wfo)', fontWeight: 650 }}>{loading ? 'Checking…' : 'Check now'}</button>
      </p>
      {pick && r && (
        <CalendarSheet allowFuture title="Fasting starts" value={parseISODate(r.start).getTime()} onClose={() => setPick(false)}
          onPick={(ms) => {
            const iso = toISODate(new Date(ms));
            onChange((x) => setRamadanStart(x, r.id, iso === r.base ? null : iso));
            setPick(false);
          }} />
      )}
    </Sheet>
  );
}

function SettingsSheet({ data, onChange, onClose, onRefreshHolidays, holidaysLoading }) {
  const [holidays, setHolidays] = useState(false);
  const year = todayISO().slice(0, 4);
  const thisYear = (data.holidays || []).filter((h) => h.date.startsWith(year)).length;
  return (
    <Sheet title="WFO settings" onClose={onClose} actions={<SheetActions onSave={onClose} saveLabel="Done" />}>
      <button type="button" className="item" style={{ width: '100%', textAlign: 'left', alignItems: 'center', marginBottom: 14 }} onClick={() => setHolidays(true)}>
        <span className="grow title">Holidays</span>
        <span className="small muted">{thisYear ? `${thisYear} in ${year}` : 'Add list'} ›</span>
      </button>
      <RamadanRow data={data} onChange={onChange} onRefresh={onRefreshHolidays} loading={holidaysLoading} />
      {holidays && <HolidaysSheet data={data} onChange={onChange} onClose={() => setHolidays(false)} onRefresh={onRefreshHolidays} loading={holidaysLoading} />}
      <div className="row between" style={{ marginBottom: 14 }}>
        <span style={{ fontWeight: 650 }}>WFO days needed a month</span>
        <div className="row" style={{ gap: 6 }}>
          <button className="chip" onClick={() => onChange((d) => ({ ...d, target: Math.max(1, d.target - 1) }))}>−</button>
          <b style={{ minWidth: 28, textAlign: 'center' }}>{data.target}</b>
          <button className="chip" onClick={() => onChange((d) => ({ ...d, target: Math.min(23, d.target + 1) }))}>+</button>
        </div>
      </div>
      <label className="check" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={data.bookingReminders} onChange={(e) => onChange((d) => ({ ...d, bookingReminders: e.target.checked }))} />
        <span>Remind me when train booking opens<span className="small muted" style={{ display: 'block', fontWeight: 500 }}>8 am, {BOOKING_WINDOW_DAYS} days before each trip that isn't booked</span></span>
      </label>
      <label className="check" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={data.planReminders !== false} onChange={(e) => onChange((d) => ({ ...d, planReminders: e.target.checked }))} />
        <span>Remind me to plan ahead<span className="small muted" style={{ display: 'block', fontWeight: 500 }}>Every 3 days at 9 am while the month {BOOKING_WINDOW_DAYS} days out is short of {data.target} WFO days</span></span>
      </label>
      <p className="small muted" style={{ lineHeight: 1.5, marginBottom: 14 }}>
        If a trip still isn't booked, you also get a "Did you book?" at 8 pm that day and the next, then one evening summary a day. A waiting-list ticket counts as booked for reminders.
      </p>
      <p className="small muted" style={{ lineHeight: 1.5, marginBottom: 14 }}>
        Back-to-back WFO days count as one trip: go on the first day or the night before, come home on the last day. Weekends are at home, so they end a trip. Booking opens 60 days ahead — for the onward trip that's counted from the night before, so you never miss the night train.
      </p>
    </Sheet>
  );
}

// ---------- App ----------
export default function Wfo({ onBack }) {
  const [data, setData] = useData('wfo');
  const [ym, setYm] = useState(ymOf(todayISO()));
  const [sheet, setSheet] = useState(null);
  const [sel, setSel] = useState(null); // tapped date: its popover is open, and it starts a range
  const [end, setEnd] = useState(null); // second tapped date: the popover covers the stretch
  const [anchor, setAnchor] = useState(null);
  const toast = useToast();
  const first = useRef(true);
  const [holidaysLoading, setHolidaysLoading] = useState(false);

  // Holiday dates: fetched once a year (and monthly after, for corrected dates).
  const loadHolidays = (manual) => {
    setHolidaysLoading(true);
    fetchFeed(todayISO())
      .then((feed) => { setData((d) => ({ ...d, holidayFeed: feed })); if (manual) toast('Holiday dates updated'); })
      .catch((e) => { if (manual) toast(e.message || 'Could not load holiday dates'); })
      .finally(() => setHolidaysLoading(false));
  };
  useEffect(() => {
    setData(migrateHolidays);
    if (needsFetch(data.holidayFeed, todayISO())) loadHolidays(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-schedule reminders whenever the plan, tickets or settings change.
  useEffect(() => {
    if (first.current) { first.current = false; ensurePermission().catch(() => {}); }
    const t = setTimeout(() => {
      syncWfoReminders()
        .then((r) => { if (r?.denied) toast('Turn on notifications for Assist to get booking reminders.'); })
        .catch(() => {});
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.days, data.holidays, data.trains, data.bookingReminders, data.planReminders, data.target]);

  useEffect(() => {
    window.__assistBack = () => {
      if (sel) { setSel(null); return true; }
      return false;
    };
    return () => { window.__assistBack = null; };
  });

  // 1st tap: popover for that date. 2nd tap on another date: popover for the whole stretch.
  // Same date again closes it; a tap after a stretch starts over from that date.
  const tapDay = (iso, at) => {
    if (sel && !end && sel === iso) { setSel(null); return; }
    if (sel && !end) { setEnd(iso); setAnchor(at); return; }
    setSel(iso); setEnd(null); setAnchor(at);
  };
  const setRangePlan = (p, n) => {
    const [from, to] = sel < end ? [sel, end] : [end, sel];
    setData((d) => planRange(d, from, to, p === 'wfh' ? null : p));
    setSel(null);
    toast(`${n} day${n === 1 ? '' : 's'} set to ${planLabel(p)}`);
  };
  const setDayPlan = (iso, p) => {
    setData((d) => setPlan(d, iso, p === 'wfh' ? null : p));
    setSel(null);
  };
  const closePop = useCallback(() => setSel(null), []);
  const applyPlan = (from, to, p, n) => {
    setData((d) => planRange(d, from, to, p === 'wfh' ? null : p));
    setSheet(null);
    toast(`${n} day${n === 1 ? '' : 's'} set to ${planLabel(p)}`);
  };
  // Ticket status from the chip menu: 'CNF' | 'WL' | null (not booked → no ticket).
  const setTicket = (row, status) => {
    if (!status) { if (row.ticket) setData((d) => deleteTrain(d, row.ticket.id)); return; }
    if (row.ticket) setData((d) => upsertTrain(d, { ...row.ticket, status }));
    else setData((d) => upsertTrain(d, { id: uid(), date: row.date, kind: row.dir, status }));
  };

  return (
    <AppFrame
      title="WFO Planner" subtitle={`${data.target} WFO days a month`}
      accent="var(--wfo)" accentSoft="var(--wfo-soft)"
      onBack={onBack}
      right={<button className="icon-btn" aria-label="WFO settings" onClick={() => setSheet({ kind: 'settings' })}><IconGear /></button>}
      tabs={[]} tab="month" onTab={() => {}} swipe={false}
      onAdd={() => { setSel(null); const t = todayISO(); setSheet({ kind: 'plan', from: t, to: t }); }}
    >
      <MonthView data={data} ym={ym} setYm={(v) => { setSel(null); setYm(v); }} onDay={tapDay} sel={sel} end={end} anchor={anchor} onCancelSel={closePop}
        onSetPlan={setDayPlan} onSetRange={setRangePlan} onSetTicket={setTicket}
        range={sheet?.kind === 'plan' ? [sheet.from, sheet.to] : sel && end ? (sel < end ? [sel, end] : [end, sel]) : null} />
      {sheet?.kind === 'plan' && (
        <PlanSheet key={sheet.from + sheet.to} data={data} from={sheet.from} to={sheet.to} onClose={() => setSheet(null)} onApply={applyPlan} />
      )}
      {sheet?.kind === 'settings' && <SettingsSheet data={data} onChange={setData} onClose={() => setSheet(null)} onRefreshHolidays={() => loadHolidays(true)} holidaysLoading={holidaysLoading} />}
    </AppFrame>
  );
}
