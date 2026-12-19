// Son — vaccinations (with reminders), health log (doctor visits, fever, allergies) and notes.
import { uid } from '../../core/platform.js';
import { todayISO, parseISODate, toISODate, addDays, daysBetween, formatDate } from '../../core/dates.js';
import { IAP_SCHEDULE } from './schedule.js';
import { momentNotifications, upcoming, withTitles, whenLabel, momentsAgenda } from '../../core/miniTimeline.js';

export const SON_NAME = 'Abdul Ahad';
export const SON_DOB = '2026-08-12';
export const REMINDER_HOUR = 9;
export const HEADS_UP_DAYS = 7;
export const ID_BASE = 9500000; // two IDs per vaccination date (week before, on the day)
export const TIMELINE_ID_BASE = 9550000; // two per timeline entry with the bell on
export const MAX_REMINDER_DATES = 12;

// ---------- dates ----------
export function addMonths(iso, n) {
  const d = parseISODate(iso);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISODate(target);
}
export function dueFrom(dob, at) {
  if (at.d != null) return addDays(dob, at.d);
  if (at.w != null) return addDays(dob, at.w * 7);
  if (at.m != null) return addMonths(dob, at.m);
  return addMonths(dob, at.y * 12);
}

// "3 months 15 days", "2 years 1 month", "12 days"
export function ageLabel(dob, on = todayISO()) {
  if (!dob || on < dob) return '';
  let months = 0;
  while (addMonths(dob, months + 1) <= on) months++;
  const days = daysBetween(addMonths(dob, months), on);
  const p = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (months === 0) return p(days, 'day');
  if (months < 24) return days ? `${p(months, 'month')} ${p(days, 'day')}` : p(months, 'month');
  const y = Math.floor(months / 12), m = months % 12;
  return m ? `${p(y, 'year')} ${p(m, 'month')}` : p(y, 'year');
}

// ---------- setup ----------
export function buildVaccines(dob) {
  return IAP_SCHEDULE.flatMap((g, gi) =>
    g.names.map((name, ni) => ({ id: uid(), key: `${gi}-${ni}`, name, label: g.label, at: g.at, due: dueFrom(dob, g.at), given: null, skipped: false })));
}
export function setChild(s, name, dob) {
  const child = { name: name.trim(), dob };
  if (!s.child) return { ...s, child, vaccines: buildVaccines(dob) };
  // Date of birth changed: move scheduled (not custom, not re-dated) doses with it.
  const vaccines = s.child.dob === dob ? s.vaccines
    : s.vaccines.map((v) => (v.at && !v.moved ? { ...v, due: dueFrom(dob, v.at) } : v));
  return { ...s, child, vaccines };
}

// ---------- vaccines ----------
export const vaccineState = (v, today = todayISO()) =>
  v.given ? 'done' : v.skipped ? 'skipped' : v.due < today ? 'overdue' : v.due === today ? 'today' : 'upcoming';

// Doses grouped by due date, soonest first: [{ due, label, items, pending, state }]
export function vaccineGroups(vaccines, today = todayISO()) {
  const map = new Map();
  for (const v of [...vaccines].sort((a, b) => a.due.localeCompare(b.due))) {
    const k = v.due;
    if (!map.has(k)) map.set(k, { due: v.due, label: v.label, items: [] });
    const g = map.get(k);
    if (g.label !== v.label) g.label = g.label || v.label;
    g.items.push(v);
  }
  return [...map.values()].map((g) => {
    const pending = g.items.filter((v) => !v.given && !v.skipped);
    const state = !pending.length ? 'done' : g.due < today ? 'overdue' : g.due === today ? 'today' : 'upcoming';
    return { ...g, pending, state };
  });
}

const patchVaccine = (s, id, f) => ({ ...s, vaccines: s.vaccines.map((v) => (v.id === id ? { ...v, ...f } : v)) });
export const markGiven = (s, id, on = todayISO()) => patchVaccine(s, id, { given: on, skipped: false });
export const markPending = (s, id) => patchVaccine(s, id, { given: null, skipped: false });
export function saveVaccine(s, f) {
  if (f.id) {
    const old = s.vaccines.find((v) => v.id === f.id);
    return patchVaccine(s, f.id, { name: f.name.trim(), due: f.due, given: f.given || null, skipped: !!f.skipped && !f.given, moved: old.moved || old.due !== f.due });
  }
  return { ...s, vaccines: [...s.vaccines, { id: uid(), name: f.name.trim(), label: 'Extra', at: null, due: f.due, given: f.given || null, skipped: false }] };
}
export const deleteVaccine = (s, id) => ({ ...s, vaccines: s.vaccines.filter((v) => v.id !== id) });
// Everything due before today that isn't marked: given on its due date.
export const markPastGiven = (s, today = todayISO()) =>
  ({ ...s, vaccines: s.vaccines.map((v) => (!v.given && !v.skipped && v.due < today ? { ...v, given: v.due } : v)) });
export const markGroupGiven = (s, due, on = todayISO()) =>
  ({ ...s, vaccines: s.vaccines.map((v) => (v.due === due && !v.given && !v.skipped ? { ...v, given: on } : v)) });

// ---------- health log & notes ----------
const addTo = (key) => (s, item) => ({ ...s, [key]: [...s[key], { id: uid(), createdAt: Date.now(), ...item }] });
const updateIn = (key) => (s, id, f) => ({ ...s, [key]: s[key].map((x) => (x.id === id ? { ...x, ...f } : x)) });
const removeFrom = (key) => (s, id) => ({ ...s, [key]: s[key].filter((x) => x.id !== id) });
export const addVisit = addTo('visits'); export const updateVisit = updateIn('visits'); export const deleteVisit = removeFrom('visits');
export const addFever = addTo('fevers'); export const updateFever = updateIn('fevers'); export const deleteFever = removeFrom('fevers');
export const addNote = addTo('notes'); export const updateNote = updateIn('notes'); export const deleteNote = removeFrom('notes');
export function addAllergy(s, text) {
  const t = text.trim();
  if (!t || s.allergies.some((a) => a.toLowerCase() === t.toLowerCase())) return s;
  return { ...s, allergies: [...s.allergies, t] };
}
export const removeAllergy = (s, text) => ({ ...s, allergies: s.allergies.filter((a) => a !== text) });
export const newestFirst = (list, key = 'date') => [...list].sort((a, b) => (b[key] || '').localeCompare(a[key] || '') || (b.createdAt || 0) - (a.createdAt || 0));

export const NOTE_KINDS = [
  { id: 'first', label: 'First', emoji: '⭐' },
  { id: 'said', label: 'Said', emoji: '💬' },
  { id: 'note', label: 'Note', emoji: '📝' },
];
export const noteKind = (id) => NOTE_KINDS.find((k) => k.id === id) || NOTE_KINDS[2];

// ---------- reminders ----------
const nineAm = (iso, daysBefore = 0) => { const d = parseISODate(iso); d.setDate(d.getDate() - daysBefore); d.setHours(REMINDER_HOUR, 0, 0, 0); return d; };
const short = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
// One pair per upcoming vaccination date: 9 am a week before and 9 am on the day.
export function sonNotifications(s, today = todayISO()) {
  if (!s.child) return [];
  const name = s.child.name || SON_NAME;
  return [...vaccineNotifications(s, name, today), ...momentNotifications(s.timeline || [], name, TIMELINE_ID_BASE, today)];
}
function vaccineNotifications(s, name, today) {
  return vaccineGroups(s.vaccines, today)
    .filter((g) => g.pending.length && g.due >= today)
    .slice(0, MAX_REMINDER_DATES)
    .flatMap((g, i) => {
      const list = g.pending.map((v) => v.name).join(', ');
      return [
        { id: ID_BASE + i * 2, title: `${name}: vaccines due next week`, body: `${g.label} · ${short(g.due)} · ${list}`, at: nineAm(g.due, HEADS_UP_DAYS) },
        { id: ID_BASE + i * 2 + 1, title: `${name}: vaccines due today`, body: `${g.label} · ${list}`, at: nineAm(g.due) },
      ];
    });
}

// ---------- home tile ----------
// ---------- home screen ----------
const doseNames = (list) => list.slice(0, 3).map((v) => v.name).join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '');
const yearsOf = (n) => `${n} year${n === 1 ? '' : 's'}`;

// Needs attention: no schedule yet (no birth date), overdue doses, doses due today.
export function sonAttention(s, today = todayISO()) {
  if (!s.child?.dob) {
    return [{ id: 'son-setup', severity: 'soon', title: 'Set up vaccine schedule', subtitle: 'Add his date of birth to build the schedule', actionLabel: 'Set up' }];
  }
  const groups = vaccineGroups(s.vaccines, today);
  const overdue = groups.filter((g) => g.state === 'overdue').flatMap((g) => g.pending);
  const dueToday = groups.filter((g) => g.state === 'today').flatMap((g) => g.pending);
  const out = [];
  if (overdue.length) out.push({ id: 'son-overdue', severity: 'critical', title: `${overdue.length} vaccine dose${overdue.length === 1 ? '' : 's'} overdue`, subtitle: doseNames(overdue), actionLabel: 'Review' });
  if (dueToday.length) out.push({ id: 'son-today', severity: 'soon', title: `Vaccine${dueToday.length === 1 ? '' : 's'} due today`, subtitle: doseNames(dueToday), actionLabel: 'Review' });
  return out;
}

// Coming up: his next vaccine visit and his timeline dates.
export function sonUpcoming(s, today = todayISO()) {
  const out = [];
  if (s.child?.dob) {
    const next = vaccineGroups(s.vaccines, today).find((g) => g.state === 'upcoming' && g.pending.length);
    if (next) out.push({ id: `son-vax-${next.due}`, date: next.due, title: `${next.label} vaccines`, subtitle: `${whenLabel(daysBetween(today, next.due))} · ${doseNames(next.pending)}` });
  }
  for (const m of upcoming(withTitles(s.timeline || []), today).slice(0, 3)) {
    out.push({ id: `son-tl-${m.entry.id}`, date: m.on, title: m.entry.text, subtitle: [m.years > 0 && yearsOf(m.years), whenLabel(m.daysLeft)].filter(Boolean).join(' · ') });
  }
  return out;
}


// Calendar feed for Tasks: vaccine visits with doses still to give, and his timeline dates.
export function sonAgenda(s, from, to) {
  const out = [];
  if (s?.child?.dob) {
    for (const g of vaccineGroups(s.vaccines || [])) {
      if (g.due < from || g.due > to || !g.pending.length) continue;
      out.push({ id: `son-vax-${g.due}`, date: g.due, title: `${g.label} vaccines`, subtitle: doseNames(g.pending) });
    }
  }
  return [...out, ...momentsAgenda(s?.timeline || [], from, to, 'son-tl')];
}

// Older data kept firsts / sayings as Notes; they now live on his timeline.
const NOTE_EMOJI = { first: '⭐', said: '💬', note: '📝' };
export function notesToTimeline(s) {
  if (!s.notes?.length) return s;
  const moved = s.notes.map((n) => ({ id: n.id, createdAt: n.createdAt || Date.now(), emoji: NOTE_EMOJI[n.kind] || '📝', text: n.text, date: n.date, once: true, remind: false }));
  return { ...s, notes: [], timeline: [...(s.timeline || []), ...moved] };
}
