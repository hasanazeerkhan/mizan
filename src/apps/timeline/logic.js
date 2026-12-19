// Timeline — dated notes (births, anniversaries, milestones…). Every date comes
// round again each year; the bell adds reminders the day before and on the day.
import { uid } from '../../core/platform.js';
import { todayISO, parseISODate, daysBetween, formatDate } from '../../core/dates.js';

export const CATEGORIES = [
  { id: 'birth', label: 'Birth', emoji: '🎂', color: '#2f8a5f', soft: '#e4f0e7' },
  { id: 'death', label: 'Death', emoji: '🕊️', color: '#5f6b73', soft: '#e8ecee' },
  { id: 'anniversary', label: 'Marriage', emoji: '💍', color: '#c4423b', soft: '#f8e3e1' },
  { id: 'milestone', label: 'Milestone', emoji: '🏆', color: '#b8862b', soft: '#f6ecd5', once: true },
  { id: 'life', label: 'Life event', emoji: '✨', color: '#2f5d9e', soft: '#e2eaf6', once: true },
  // Planned events: always one-time; once the date has passed they read as "Event".
  { id: 'upcoming', label: 'Upcoming', pastLabel: 'Event', emoji: '📅', color: '#1f7a7a', soft: '#dff0ef', once: true, alwaysOnce: true },
];
export const category = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[4];
export const isOnce = (e) => !!(e.once || category(e.category).alwaysOnce);
export const categoryLabel = (e, today = todayISO()) => {
  const c = category(e.category);
  return c.pastLabel && e.date < today ? c.pastLabel : c.label;
};

export const REMINDER_HOUR = 9;
export const ID_BASE = 9400000; // two IDs per entry with the bell on (day before, on the day)

const pad = (n) => String(n).padStart(2, '0');
// The date's anniversary in a given year (29 Feb → 28 Feb in other years).
function inYear(iso, year) {
  const [, m, d] = iso.split('-').map(Number);
  const last = new Date(year, m, 0).getDate();
  return `${year}-${pad(m)}-${pad(Math.min(d, last))}`;
}

// Next time this date comes up, today included. years = how many years it marks.
// One-time dates have no next time once they've passed (null).
export function nextOccurrence(iso, today = todayISO(), once = false) {
  if (iso >= today) return { on: iso, years: 0, daysLeft: daysBetween(today, iso) };
  if (once) return null;
  const y = Number(today.slice(0, 4));
  let on = inYear(iso, y);
  if (on < today) on = inYear(iso, y + 1);
  return { on, years: Number(on.slice(0, 4)) - Number(iso.slice(0, 4)), daysLeft: daysBetween(today, on) };
}

// Every date this comes up between from and to (inclusive): [{ on, years }].
// Recurring dates repeat yearly from the original date on; one-time dates only on the day.
export function occurrencesIn(iso, from, to, once = false) {
  if (!parseISODate(iso)) return [];
  if (once) return iso >= from && iso <= to ? [{ on: iso, years: 0 }] : [];
  const out = [];
  for (let y = Math.max(Number(iso.slice(0, 4)), Number(from.slice(0, 4))); y <= Number(to.slice(0, 4)); y++) {
    const on = inYear(iso, y);
    if (on >= from && on <= to && on >= iso) out.push({ on, years: y - Number(iso.slice(0, 4)) });
  }
  return out;
}

// Calendar feed for Tasks: each entry's dates in [from, to].
export function timelineAgenda(s, from, to) {
  return (s?.entries || []).flatMap((e) => occurrencesIn(e.date, from, to, isOnce(e)).map(({ on, years }) => ({
    id: `tl-${e.id}-${on}`, date: on, title: e.title,
    subtitle: [category(e.category).label, years > 0 && yearsLabel(years)].filter(Boolean).join(' · '),
  })));
}

export function upcoming(entries, today = todayISO()) {
  return entries
    .filter((e) => parseISODate(e.date))
    .map((e) => ({ entry: e, next: nextOccurrence(e.date, today, isOnce(e)) }))
    .filter((x) => x.next)
    .map(({ entry, next }) => ({ entry, ...next }))
    .sort((a, b) => a.daysLeft - b.daysLeft || a.entry.title.localeCompare(b.entry.title));
}

// "Coming up" strip: the next few dates within `days`; if none, just the next one.
export function comingUp(entries, today = todayISO(), { days = 90, max = 5 } = {}) {
  const all = upcoming(entries, today);
  const near = all.filter((x) => x.daysLeft <= days).slice(0, max);
  return near.length ? near : all.slice(0, 1);
}

export const whenLabel = (n) => {
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n <= 60) return `In ${n} days`;
  const m = Math.round(n / 30.44);
  return m < 24 ? `In ${m} months` : `In ${Math.round(n / 365.25)} years`;
};
export const yearsLabel = (n) => `${n} year${n === 1 ? '' : 's'}`;

// Newest first, grouped by year: [{ year, entries }]
export function byYear(entries) {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  const groups = [];
  for (const e of sorted) {
    const year = e.date.slice(0, 4);
    if (groups[groups.length - 1]?.year !== year) groups.push({ year, entries: [] });
    groups[groups.length - 1].entries.push(e);
  }
  return groups;
}

export function saveEntry(s, f) {
  const clean = {
    category: f.category, date: f.date, title: f.title.trim(), notes: (f.notes || '').trim(), remind: !!f.remind,
    once: !!(f.once || category(f.category).alwaysOnce),
  };
  if (f.id) return { ...s, entries: s.entries.map((e) => (e.id === f.id ? { ...e, ...clean } : e)) };
  return { ...s, entries: [...s.entries, { id: uid(), createdAt: Date.now(), ...clean }] };
}
export const deleteEntry = (s, id) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) });

const nineAm = (iso, daysBefore = 0) => {
  const d = parseISODate(iso);
  d.setDate(d.getDate() - daysBefore);
  d.setHours(REMINDER_HOUR, 0, 0, 0);
  return d;
};

// For each entry with the bell on: 9 am the day before and 9 am on the day
// (every year, unless it's one-time). Only the next occurrence; the app reschedules on every open and resume.
export function timelineNotifications(entries, today = todayISO()) {
  const out = [];
  upcoming(entries.filter((e) => e.remind), today).forEach(({ entry, on, years }, i) => {
    const c = category(entry.category);
    const detail = years > 0 ? `${c.label} · ${yearsLabel(years)}` : c.label;
    out.push(
      { id: ID_BASE + i * 2, title: `Tomorrow: ${entry.title}`, body: `${detail} · ${formatDate(on, { weekday: 'short', day: 'numeric', month: 'short' })}`, at: nineAm(on, 1) },
      { id: ID_BASE + i * 2 + 1, title: `Today: ${entry.title}`, body: years > 0 ? `${c.label} · ${yearsLabel(years)} today` : c.label, at: nineAm(on) },
    );
  });
  return out;
}

// Home screen "Coming up": the next few dates (no emoji; the date block says when).
export function timelineUpcoming(s, today = todayISO(), max = 3) {
  return upcoming(s.entries, today).slice(0, max).map((n) => ({
    id: `tl-${n.entry.id}`,
    date: n.on,
    title: n.entry.title,
    subtitle: [n.entry.category !== 'upcoming' && categoryLabel(n.entry, today), n.years > 0 && yearsLabel(n.years), whenLabel(n.daysLeft)].filter(Boolean).join(' · '),
  }));
}
