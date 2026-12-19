// WFO Planner: mark each day WFH / WFO / Leave against a fixed monthly
// target (12), and keep the trains for office trips. Weekends are at home.
//
// data = {
//   version, target, workDays:[1..5], bookingReminders: true, planReminders: true,
//   days: { 'YYYY-MM-DD': { plan:'office'|'leave' } }   (no entry = WFH),
//   trains: [{ id, date, kind:'onward'|'return'|'both', status:'CNF'|'WL' }]
//            (a ticket: Booked or Waiting list; older entries may carry more fields),
//   holidays: [{ id, date, name }]   // the holiday list (Settings → Holidays): the only way a
//            day becomes Holiday; the calendar can't change a listed day,
//   reminderIds: []   // notifications currently scheduled, so they can be replaced
// }
import { addDays, parseISODate, toISODate, todayISO, formatDate, daysBetween } from '../../core/dates.js';

export const DEFAULT_TARGET = 12;
export const BOOKING_WINDOW_DAYS = 60; // IRCTC ARP: 60 days, excluding the journey date
export const BOOKING_REMINDER = { hour: 8, minute: 0 }; // right when IRCTC booking opens
export const BOOKING_TIME = '08:00'; // the booking row's time in Tasks / Home
export const FOLLOW_UP_HOUR = 20; // "did you book?" at 8 pm
export const PLAN_HOUR = 9;
export const PLAN_EVERY_DAYS = 3;
export const DIGEST_IDS = [9201, 9202, 9203];
export const PLAN_IDS = [9301, 9302, 9303, 9304, 9305, 9306, 9307];

// A ticket is either Confirmed or on the Waiting list. Anything not
// confirmed counts as waiting list (older RAC entries included).
export const STATUS = {
  notbooked: { label: 'Not booked' },
  WL: { label: 'Waiting list' },
  RAC: { label: 'Waiting list' },
  CNF: { label: 'Confirmed' },
};
export const isConfirmed = (t) => t.status === 'CNF';
export const KIND_LABEL = { onward: 'Going to office', return: 'Coming home', both: 'Day trip' };
export const ticketLabel = (t) => KIND_LABEL[t.kind] || 'Train';

export const emptyWfo = () => ({
  version: 1, target: DEFAULT_TARGET, workDays: [1, 2, 3, 4, 5], bookingReminders: true, planReminders: true,
  days: {}, trains: [], holidays: [], reminderIds: [],
});

export const ymOf = (iso) => iso.slice(0, 7);
export const weekday = (iso) => parseISODate(iso).getDay();

export function monthDates(ym) {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => toISODate(new Date(y, m - 1, i + 1)));
}

export function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const isWorkday = (data, iso) => data.workDays.includes(weekday(iso));
export const holidayOn = (data, iso) => (data.holidays || []).find((h) => h.date === iso) || null;
// A listed holiday is always Holiday; other days come from the plan.
export const dayOf = (data, iso) => {
  if (holidayOn(data, iso)) return { plan: 'holiday' };
  const d = data.days[iso];
  return d && d.plan !== 'wfh' ? d : null;
};
export const isOffice = (data, iso) => dayOf(data, iso)?.plan === 'office';
export const isOff = (data, iso) => ['leave', 'holiday'].includes(dayOf(data, iso)?.plan);
export const planOf = (data, iso) => dayOf(data, iso)?.plan || 'wfh'; // 'office' | 'wfh' | 'leave' | 'holiday'
export const PLANS = [['office', 'WFO'], ['wfh', 'WFH'], ['leave', 'Leave'], ['holiday', 'Holiday']];
// What the calendar can set (Holiday only comes from the holiday list).
export const PICK_PLANS = PLANS.filter(([p]) => p !== 'holiday');

// ---------- mutations (pure) ----------
// plan: 'office' (WFO) | 'leave' | null (WFH). Listed holidays can't be changed here.
export function setPlan(data, iso, plan) {
  if (holidayOn(data, iso)) return data;
  const days = { ...data.days };
  if (!plan) delete days[iso];
  else days[iso] = { plan };
  return { ...data, days };
}

// Same plan for every working day from a to b (either order). Weekends and listed holidays are skipped.
export function workdaysIn(data, a, b) {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const out = [];
  for (let iso = from; iso <= to; iso = addDays(iso, 1)) if (isWorkday(data, iso) && !holidayOn(data, iso)) out.push(iso);
  return out;
}

export function planRange(data, a, b, plan) {
  return workdaysIn(data, a, b).reduce((d, iso) => setPlan(d, iso, plan), data);
}

// ---------- holiday list ----------
export const sortedHolidays = (data) => [...(data.holidays || [])].sort((a, b) => a.date.localeCompare(b.date));

// One holiday per date: saving onto a date that already has one replaces it.
export function upsertHoliday(data, h) {
  const name = (h.name || '').trim() || 'Holiday';
  const rest = (data.holidays || []).filter((x) => x.id !== h.id && x.date !== h.date);
  // The holiday replaces whatever was planned that day.
  const days = { ...data.days };
  delete days[h.date];
  return { ...data, days, holidays: [...rest, { id: h.id, date: h.date, name }] };
}

export const deleteHoliday = (data, id) => ({ ...data, holidays: (data.holidays || []).filter((x) => x.id !== id) });

// Older versions marked holidays on the calendar: move those onto the list.
export function migrateHolidays(data) {
  const old = Object.entries(data.days).filter(([, d]) => d.plan === 'holiday' || d.plan === 'wfh');
  if (!old.length) return data;
  const days = { ...data.days };
  let out = data;
  for (const [iso, d] of old) {
    delete days[iso];
    if (d.plan === 'holiday' && !holidayOn(out, iso)) out = { ...out, holidays: [...(out.holidays || []), { id: `h-${iso}`, date: iso, name: 'Holiday' }] };
  }
  return { ...out, days };
}

export function upsertTrain(data, train) {
  const exists = data.trains.some((t) => t.id === train.id);
  return { ...data, trains: exists ? data.trains.map((t) => (t.id === train.id ? { ...t, ...train } : t)) : [...data.trains, train] };
}

export const deleteTrain = (data, id) => ({ ...data, trains: data.trains.filter((t) => t.id !== id) });

// ---------- month numbers ----------
export function monthStats(data, ym, today = todayISO()) {
  const dates = monthDates(ym);
  const workdays = dates.filter((d) => isWorkday(data, d));
  const office = workdays.filter((d) => isOffice(data, d));
  const leaves = workdays.filter((d) => planOf(data, d) === 'leave');
  const holidays = workdays.filter((d) => planOf(data, d) === 'holiday');
  // Working days still free to plan: today or later, a workday, not off, not already office.
  const free = dates.filter((d) => d >= today && isWorkday(data, d) && !dayOf(data, d));
  const target = data.target;
  const toPlan = Math.max(0, target - office.length);
  return {
    target,
    planned: office.length,
    workdays: workdays.length,
    wfh: workdays.length - office.length - leaves.length - holidays.length,
    leaves: leaves.length,
    holidays: holidays.length,
    free: free.length,
    toPlan,
    reachable: office.length + free.length >= target,
    onTrack: office.length >= target,
  };
}

// ---------- trains ----------
export const trainsOn = (data, iso) => data.trains.filter((t) => t.date === iso && isBooked(t));
export const isBooked = (t) => t.status !== 'notbooked';

export function bookingOpensOn(journeyIso) {
  return addDays(journeyIso, -BOOKING_WINDOW_DAYS);
}

export function upcomingTrains(data, today = todayISO()) {
  return data.trains
    .filter((t) => t.date >= today)
    .filter(isBooked)
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function pastTrains(data, today = todayISO()) {
  return data.trains.filter((t) => t.date < today).sort((a, b) => b.date.localeCompare(a.date));
}

// Office trips: runs of consecutive calendar days planned as office.
// Each run needs an onward train (on its first day or the night before)
// and a return train (on its last day or the day after).
export function officeRuns(data) {
  const office = Object.keys(data.days).filter((d) => isOffice(data, d)).sort();
  const runs = [];
  for (const d of office) {
    const last = runs[runs.length - 1];
    if (last && addDays(last.end, 1) === d) last.end = d;
    else runs.push({ start: d, end: d });
  }
  return runs;
}


// When booking opens for a journey. Onward travel can be the night before, whose
// window opens a day earlier, so onward (and single-day) trips use that day.
export function opensFor(journey, kind) {
  return bookingOpensOn(kind === 'return' ? journey : addDays(journey, -1));
}

// Journeys that still need a ticket: [{ journey, kind:'onward'|'return'|'both', opens, run }]
export function journeysToBook(data) {
  return journeysRaw(data).map((j) => ({ ...j, opens: opensFor(j.journey, j.kind) }));
}

// Upcoming journeys without a ticket, split by whether IRCTC booking is open yet.
export function bookingPlan(data, today = todayISO()) {
  const list = journeysToBook(data).filter((j) => j.journey >= today);
  return {
    open: list.filter((j) => j.opens <= today),
    soon: list.filter((j) => j.opens > today).sort((a, b) => a.opens.localeCompare(b.opens)),
  };
}

const TO = { onward: 'To office', return: 'To home', both: 'Day trip (both ways)' };
const dayLabel = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
// "Book train to office · Tue, 2 Feb": the journey the ticket is for.
const BOOK = { onward: 'Book train to office', return: 'Book train home', both: 'Book day-trip tickets' };
const bookTitle = (j) => `${BOOK[j.kind]} · ${dayLabel(j.journey)}`;
const ticketCount = (list) => list.reduce((n, j) => n + (j.kind === 'both' ? 2 : 1), 0);
// Home "Needs attention": tickets whose booking window is already open, soonest
// journey first (a day trip counts as two tickets).
export function wfoAttention(data, today = todayISO()) {
  const { open } = bookingPlan(data, today);
  if (!open.length) return [];
  const list = [...open].sort((a, b) => a.journey.localeCompare(b.journey));
  const n = ticketCount(list);
  const first = list[0];
  const soonDays = (parseISODate(first.journey) - parseISODate(today)) / 86400000;
  return [{
    id: 'wfo-book', severity: soonDays <= 3 ? 'critical' : 'soon',
    title: `Book ${n} train ticket${n === 1 ? '' : 's'}`,
    subtitle: `${TO[first.kind]} · ${dayLabel(first.journey)}${list.length > 1 ? ` · +${list.length - 1} more` : ''}`,
    actionLabel: 'Book',
  }];
}
// Home WFO tile once the month's target is met: where train booking stands.
//   open: tickets to book now (a day trip counts as two), soonest journey first
//   soon: nothing to book yet; the next day a window opens
//   booked: every upcoming journey has a ticket (waiting = on the waiting list)
//   null: no trips ahead at all
const SHORT_TO = { onward: 'To office', return: 'To home', both: 'Day trip' };
export function bookingSummary(data, today = todayISO()) {
  const { open, soon } = bookingPlan(data, today);
  if (open.length) {
    const list = [...open].sort((a, b) => a.journey.localeCompare(b.journey));
    const first = list[0];
    return { state: 'open', count: ticketCount(list), journey: first.journey, to: SHORT_TO[first.kind], days: daysBetween(today, first.journey) };
  }
  if (soon.length) return { state: 'soon', opens: soon[0].opens, journey: soon[0].journey, to: SHORT_TO[soon[0].kind] };
  const ahead = upcomingTrains(data, today);
  if (!ahead.length) return null;
  return { state: 'booked', count: ahead.length, waiting: ahead.filter((t) => !isConfirmed(t)).length };
}

// Home "Coming up": the next day an IRCTC window opens for a trip not booked yet.
export function wfoUpcoming(data, today = todayISO()) {
  const { soon } = bookingPlan(data, today);
  const j = soon[0];
  if (!j) return [];
  return [{ id: `wfo-opens-${j.journey}-${j.kind}`, date: j.opens, title: 'IRCTC booking opens, 8 am', subtitle: `${TO[j.kind]} · ${dayLabel(j.journey)}` }];
}

// Office (WFO) days in [from, to], for the Tasks calendar's "away" marks.
export function officeDays(data, from, to) {
  if (!data?.days) return new Set();
  return new Set(Object.keys(data.days).filter((d) => d >= from && d <= to && isOffice(data, d)));
}

// Calendar feed for Tasks: train journeys still needing attention (waiting list
// or not booked; confirmed ones are left out) and the days IRCTC booking opens
// for trips not booked yet, in [from, to].
export function wfoAgenda(data, from, to, today = todayISO()) {
  const out = [];
  for (let ym = from.slice(0, 7); ym <= to.slice(0, 7); ym = shiftMonth(ym, 1)) {
    for (const r of monthJourneys(data, ym, today)) {
      if (r.date < from || r.date > to) continue;
      if (r.ticket && isConfirmed(r.ticket)) continue;
      out.push({
        id: `wfo-${r.date}-${r.dir}`, date: r.date, title: r.dir === 'onward' ? 'Train to office' : 'Train home',
        subtitle: r.ticket ? (isConfirmed(r.ticket) ? 'Confirmed' : 'Waiting list') : 'Not booked',
      });
    }
  }
  const plan = bookingPlan(data, today);
  // Booking already open and not booked: listed today, so it sits with today's tasks.
  if (today >= from && today <= to) {
    for (const j of [...plan.open].sort((a, b) => a.journey.localeCompare(b.journey))) {
      // On the day it opens it's an 8 am item; after that just "Booking open".
      const first = j.opens === today;
      out.push({ id: `wfo-book-${j.journey}-${j.kind}`, date: today, title: bookTitle(j), subtitle: first ? 'Booking opens' : 'Booking open', ...(first ? { time: BOOKING_TIME } : {}) });
    }
  }
  for (const j of plan.soon) {
    if (j.opens < from || j.opens > to) continue;
    out.push({ id: `wfo-opens-${j.journey}-${j.kind}`, date: j.opens, title: bookTitle(j), subtitle: 'Booking opens', time: BOOKING_TIME });
  }
  return out;
}

const ticketsOn = (data, iso) => data.trains.filter((t) => t.date === iso && isBooked(t));
const typed = (list, kind) => list.some((t) => t.kind === kind);
const untyped = (list) => list.filter((t) => t.kind !== 'onward' && t.kind !== 'return').length;

// Each trip needs two tickets. Onward: first day or the night before. Return:
// last day or the day after. Tickets marked "To office" / "To home" only cover
// that direction; older tickets with no direction fill whichever is missing
// (a one-day trip needs two of them that day, or one either side).
function journeysRaw(data) {
  const out = [];
  for (const run of officeRuns(data)) {
    const before = ticketsOn(data, addDays(run.start, -1));
    const after = ticketsOn(data, addDays(run.end, 1));
    const first = ticketsOn(data, run.start);
    const last = run.start === run.end ? first : ticketsOn(data, run.end);
    let onward = before.some((t) => t.kind !== 'return') || typed(first, 'onward');
    let back = after.some((t) => t.kind !== 'onward') || typed(last, 'return');
    if (run.start === run.end) {
      let spare = untyped(first);
      if (!onward && spare) { onward = true; spare -= 1; }
      if (!back && spare) back = true;
    } else {
      if (!onward && untyped(first)) onward = true;
      if (!back && untyped(last)) back = true;
    }
    if (!onward && !back && run.start === run.end) out.push({ journey: run.start, kind: 'both', run });
    else {
      if (!onward) out.push({ journey: run.start, kind: 'onward', run });
      if (!back) out.push({ journey: run.end, kind: 'return', run });
    }
  }
  return out;
}

export const reminderId = (journeyIso) => Number(journeyIso.replace(/-/g, '')); // e.g. 20270130
export const followUpId = (journeyIso, n) => n * 100000000 + reminderId(journeyIso); // n = 1, 2

const at = (iso, hour, minute = 0) => {
  const d = parseISODate(iso);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const shortDay = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const tripWord = (kind) => (kind === 'onward' ? 'your trip to office' : kind === 'return' ? 'your return trip' : 'your office day');
const monthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long' });
};

const toBook = (data, today) => (data.bookingReminders ? journeysToBook(data).filter((j) => j.journey >= today) : []);

// 8 am on the day booking opens, one per journey still without a ticket.
export function bookingReminders(data, now = new Date()) {
  return toBook(data, todayISO(now))
    .map(({ journey, kind, opens: opensIso }) => {
      const opens = parseISODate(opensIso);
      opens.setHours(BOOKING_REMINDER.hour, BOOKING_REMINDER.minute, 0, 0);
      return {
        id: reminderId(journey),
        title: 'IRCTC booking is open now',
        body: kind === 'return'
          ? `Book ${tripWord(kind)} on ${shortDay(journey)}.`
          : `For ${tripWord(kind)} on ${shortDay(journey)}: night trains on ${shortDay(addDays(journey, -1))} open today, same-day trains tomorrow.`,
        at: opens,
        journey,
      };
    })
    .filter((n) => n.at.getTime() > now.getTime());
}

// "Did you book?" at 8 pm on the opening day and the day after.
export function followUpReminders(data, now = new Date()) {
  const out = [];
  for (const { journey, kind, opens } of toBook(data, todayISO(now))) {
    [1, 2].forEach((n) => {
      const day = addDays(opens, n - 1);
      if (day >= journey) return;
      out.push({
        id: followUpId(journey, n),
        title: 'Did you book your train?',
        body: `${tripWord(kind)[0].toUpperCase()}${tripWord(kind).slice(1)} on ${shortDay(journey)} isn't marked as booked yet. Add the ticket in WFO Planner.`,
        at: at(day, FOLLOW_UP_HOUR),
        journey,
      });
    });
  }
  return out.filter((n) => n.at.getTime() > now.getTime());
}

// After the follow-ups: one 8 pm summary a day (next 3 evenings) of trips still unbooked.
export function overdueDigests(data, now = new Date()) {
  const today = todayISO(now);
  const pending = toBook(data, today);
  return DIGEST_IDS.map((id, i) => {
    const evening = addDays(today, i);
    const late = pending.filter((j) => addDays(j.opens, 1) < evening && j.journey > evening);
    if (!late.length) return null;
    const days = late.slice(0, 3).map((j) => shortDay(j.journey)).join(', ') + (late.length > 3 ? ` +${late.length - 3} more` : '');
    return {
      id,
      title: `${late.length} train${late.length === 1 ? '' : 's'} still to book`,
      body: `${days}. Booking is open now — mark them in WFO Planner once booked.`,
      at: at(evening, FOLLOW_UP_HOUR),
    };
  }).filter((n) => n && n.at.getTime() > now.getTime());
}

// Booking runs 60 days ahead, so the month 60 days out must already be planned.
// Every 3 days at 9 am, nudge if that month is short of the target.
export function planningReminders(data, now = new Date()) {
  if (data.planReminders === false) return [];
  const today = todayISO(now);
  return PLAN_IDS.map((id, i) => {
    const day = addDays(today, i * PLAN_EVERY_DAYS);
    const edge = addDays(day, BOOKING_WINDOW_DAYS);
    const s = monthStats(data, ymOf(edge), day);
    if (s.onTrack) return null;
    return {
      id,
      title: `Plan your ${monthName(ymOf(edge))} WFO days`,
      body: `${s.planned} of ${s.target} planned. Train booking is open up to ${shortDay(edge)}, so pick the office days and book.`,
      at: at(day, PLAN_HOUR),
      month: ymOf(edge),
    };
  }).filter((n) => n && n.at.getTime() > now.getTime());
}

export function wfoNotifications(data, now = new Date()) {
  return [
    ...planningReminders(data, now),
    ...bookingReminders(data, now),
    ...followUpReminders(data, now),
    ...overdueDigests(data, now),
  ];
}

// The month whose start is (or soon will be) inside the 60-day booking window.
export function planningMonth(data, today = todayISO()) {
  const edge = addDays(today, BOOKING_WINDOW_DAYS);
  const ym = ymOf(edge);
  return { ym, edge, stats: monthStats(data, ym, today) };
}

// Every journey that falls in a month, one row per direction, date first:
// [{ date, dir:'onward'|'return', ticket?, opens, open }]. Unbooked rows are
// only listed for today onwards; a day trip gives two rows (to office, home).
export function monthJourneys(data, ym, today = todayISO()) {
  const rows = [];
  for (const t of data.trains) {
    if (!isBooked(t) || ymOf(t.date) !== ym) continue;
    const dir = t.kind === 'return' ? 'return' : 'onward';
    rows.push({ date: t.date, dir, ticket: t, opens: opensFor(t.date, dir) });
  }
  for (const j of journeysToBook(data)) {
    if (j.journey < today || ymOf(j.journey) !== ym) continue;
    const dirs = j.kind === 'both' ? ['onward', 'return'] : [j.kind];
    for (const dir of dirs) rows.push({ date: j.journey, dir, ticket: null, opens: opensFor(j.journey, dir) });
  }
  return rows
    .map((r) => ({ ...r, open: r.opens <= today }))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.dir === 'onward' ? -1 : 1) - (b.dir === 'onward' ? -1 : 1));
}

// The month's trains grouped by office trip, for the "Trains in <month>" card:
// [{ id, start, end, days, rows: monthJourneys rows }]. An onward row belongs to the
// trip starting that day or the next; a return row to the trip ending that day or the
// day before. Tickets left over from a trip that was un-planned go in a last group
// with start = null ("Other tickets").
export function monthTrips(data, ym, today = todayISO()) {
  const rows = monthJourneys(data, ym, today);
  const runs = officeRuns(data);
  const groups = new Map();
  const other = [];
  for (const r of rows) {
    const run = r.dir === 'onward'
      ? runs.find((x) => x.start === r.date || addDays(x.start, -1) === r.date)
      : runs.find((x) => x.end === r.date || addDays(x.end, 1) === r.date);
    if (!run) { other.push(r); continue; }
    const id = run.start;
    if (!groups.has(id)) groups.set(id, { id, start: run.start, end: run.end, days: daysBetween(run.start, run.end) + 1, rows: [] });
    groups.get(id).rows.push(r);
  }
  const out = [...groups.values()].sort((a, b) => a.start.localeCompare(b.start));
  if (other.length) out.push({ id: 'other', start: null, end: null, days: 0, rows: other });
  return out;
}
