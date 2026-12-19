// Khadeeja — health (cycle, appointments, medicines), likes (sizes, favourites) and gifts.
import { uid } from '../../core/platform.js';
import { todayISO, parseISODate, addDays, daysBetween, formatDate } from '../../core/dates.js';
import { momentNotifications, upcoming, withTitles, whenLabel, momentsAgenda } from '../../core/miniTimeline.js';

export const DEFAULT_CYCLE = 28;
export const CYCLES_AVERAGED = 6;
export const MED_DAYS_AHEAD = 7;
export const ID_BASE = 9600000; // period 9600000–1 · appointments +100.. · medicines +1000..
export const TIMELINE_ID_BASE = 9650000; // two per timeline entry with the bell on

// ---------- generic list helpers ----------
const addTo = (key) => (s, item) => ({ ...s, [key]: [...s[key], { id: uid(), createdAt: Date.now(), ...item }] });
const updateIn = (key) => (s, id, f) => ({ ...s, [key]: s[key].map((x) => (x.id === id ? { ...x, ...f } : x)) });
const removeFrom = (key) => (s, id) => ({ ...s, [key]: s[key].filter((x) => x.id !== id) });
export const addAppt = addTo('appointments'); export const updateAppt = updateIn('appointments'); export const deleteAppt = removeFrom('appointments');
export const addMed = addTo('medicines'); export const updateMed = updateIn('medicines'); export const deleteMed = removeFrom('medicines');
export const addLike = addTo('likes'); export const updateLike = updateIn('likes'); export const deleteLike = removeFrom('likes');
export const addIdea = addTo('ideas'); export const updateIdea = updateIn('ideas'); export const deleteIdea = removeFrom('ideas');
export const addGift = addTo('gifts'); export const updateGift = updateIn('gifts'); export const deleteGift = removeFrom('gifts');

// An idea she got: move it into gift history.
export function giveIdea(s, ideaId, { date, occasion }) {
  const idea = s.ideas.find((i) => i.id === ideaId);
  if (!idea) return s;
  return { ...deleteIdea(s, ideaId), gifts: [...s.gifts, { id: uid(), createdAt: Date.now(), what: idea.text, occasion: occasion || '', date, notes: idea.notes || '' }] };
}

// ---------- cycle ----------
export function logPeriod(s, date) {
  if (s.periods.includes(date)) return s;
  return { ...s, periods: [...s.periods, date].sort() };
}
export const removePeriod = (s, date) => ({ ...s, periods: s.periods.filter((d) => d !== date) });

// Average of the last few gaps between starts (ignores odd gaps under 15 or over 60 days).
export function cycleInfo(periods, today = todayISO()) {
  const starts = [...periods].sort();
  if (!starts.length) return null;
  const gaps = [];
  for (let i = 1; i < starts.length; i++) {
    const g = daysBetween(starts[i - 1], starts[i]);
    if (g >= 15 && g <= 60) gaps.push(g);
  }
  const recent = gaps.slice(-CYCLES_AVERAGED);
  const length = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : DEFAULT_CYCLE;
  const last = starts[starts.length - 1];
  let next = addDays(last, length);
  while (next < today) next = addDays(next, length); // missed logging: roll forward
  return { last, length, estimated: !recent.length, next, daysLeft: daysBetween(today, next), day: daysBetween(last, today) + 1 };
}

// ---------- appointments & medicines ----------
export const upcomingAppts = (list, today = todayISO()) =>
  list.filter((a) => a.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
export const pastAppts = (list, today = todayISO()) =>
  list.filter((a) => a.date < today).sort((a, b) => b.date.localeCompare(a.date));

// ---------- reminders ----------
const at = (iso, hhmm = '09:00', daysBefore = 0) => {
  const d = parseISODate(iso);
  d.setDate(d.getDate() - daysBefore);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};
const short = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });

export function wifeNotifications(s, today = todayISO()) {
  const name = s.name || 'Khadeeja';
  const out = [];
  const c = s.periodReminder ? cycleInfo(s.periods, today) : null;
  if (c) out.push({ id: ID_BASE, title: `${name}: period expected in 2 days`, body: `Around ${short(c.next)}`, at: at(c.next, '09:00', 2) });
  upcomingAppts(s.appointments, today).filter((a) => a.remind).slice(0, 40).forEach((a, i) => {
    const what = a.title || 'Appointment';
    out.push(
      { id: ID_BASE + 100 + i * 2, title: `${name}: ${what} tomorrow`, body: `${short(a.date)}${a.time ? ` · ${a.time}` : ''}${a.doctor ? ` · ${a.doctor}` : ''}`, at: at(a.date, '09:00', 1) },
      { id: ID_BASE + 101 + i * 2, title: `${name}: ${what} today`, body: `${a.time || ''}${a.doctor ? ` · ${a.doctor}` : ''}`.replace(/^ · /, '') || 'Today', at: at(a.date, '09:00') },
    );
  });
  // Daily medicine reminders, a week ahead (rescheduled on every open).
  s.medicines.filter((m) => m.active && m.remind && m.time).slice(0, 10).forEach((m, mi) => {
    for (let d = 0; d < MED_DAYS_AHEAD; d++) {
      out.push({ id: ID_BASE + 1000 + mi * 10 + d, title: `${name}: ${m.name}`, body: m.dose || 'Time for her medicine', at: at(addDays(today, d), m.time) });
    }
  });
  return [...out, ...momentNotifications(s.timeline || [], name, TIMELINE_ID_BASE, today)];
}

// ---------- home tile ----------
// ---------- home screen ----------
// Calendar feed for Tasks: her appointments and her timeline dates in [from, to].
export function wifeAgenda(s, from, to) {
  const appts = (s?.appointments || []).filter((a) => a.date >= from && a.date <= to).map((a) => ({
    id: `wife-appt-${a.id}`, date: a.date, title: a.title || 'Appointment', subtitle: [a.time, a.doctor].filter(Boolean).join(' · '),
  }));
  return [...appts, ...momentsAgenda(s?.timeline || [], from, to, 'wife-tl')];
}

// Coming up: her appointments and her timeline dates.
export function wifeUpcoming(s, today = todayISO()) {
  const out = upcomingAppts(s.appointments, today).slice(0, 3).map((a) => ({
    id: `wife-appt-${a.id}`,
    date: a.date,
    title: a.title || 'Appointment',
    subtitle: [whenLabel(daysBetween(today, a.date)), a.time, a.doctor].filter(Boolean).join(' · '),
  }));
  for (const m of upcoming(withTitles(s.timeline || []), today).slice(0, 3)) {
    out.push({ id: `wife-tl-${m.entry.id}`, date: m.on, title: m.entry.text, subtitle: [m.years > 0 && `${m.years} year${m.years === 1 ? '' : 's'}`, whenLabel(m.daysLeft)].filter(Boolean).join(' · ') });
  }
  return out;
}
