// A simple personal timeline (used inside Abdul Ahad and Khadeeja): emoji + text + date.
// Entries are one-time by default; untick One-time to have a date come up every year.
// Date maths is shared with the Timeline app (an entry without a category is not "always once").
import { uid } from './platform.js';
import { todayISO, parseISODate, formatDate } from './dates.js';
import { upcoming, comingUp, byYear, nextOccurrence, whenLabel, yearsLabel, occurrencesIn } from '../apps/timeline/logic.js';

export { upcoming, comingUp, byYear, nextOccurrence, whenLabel, yearsLabel };

export function saveMoment(list, f) {
  const clean = { emoji: (f.emoji || '✨').trim() || '✨', text: f.text.trim(), date: f.date, once: !!f.once, remind: !!f.remind };
  if (f.id) return list.map((e) => (e.id === f.id ? { ...e, ...clean } : e));
  return [...list, { id: uid(), createdAt: Date.now(), ...clean }];
}
export const deleteMoment = (list, id) => list.filter((e) => e.id !== id);
// byYear / upcoming sort on title; give entries one.
export const withTitles = (list) => list.map((e) => ({ ...e, title: e.text }));

const nineAm = (iso, daysBefore = 0) => { const d = parseISODate(iso); d.setDate(d.getDate() - daysBefore); d.setHours(9, 0, 0, 0); return d; };

// Bell entries: 9 am the day before and on the day (next occurrence only).
export function momentNotifications(list, name, idBase, today = todayISO(), max = 40) {
  return upcoming(withTitles(list.filter((e) => e.remind)), today).slice(0, max).flatMap(({ entry, on, years }, i) => [
    { id: idBase + i * 2, title: `${name}: ${entry.emoji} ${entry.text} tomorrow`, body: `${formatDate(on, { weekday: 'short', day: 'numeric', month: 'short' })}${years > 0 ? ` · ${yearsLabel(years)}` : ''}`, at: nineAm(on, 1) },
    { id: idBase + i * 2 + 1, title: `${name}: ${entry.emoji} ${entry.text} today`, body: years > 0 ? `${yearsLabel(years)} today` : 'Today', at: nineAm(on) },
  ]);
}

// Calendar feed for Tasks: each entry's dates in [from, to] (recurring ones every year).
export function momentsAgenda(list = [], from, to, prefix) {
  return list.flatMap((e) => occurrencesIn(e.date, from, to, !!e.once).map(({ on, years }) => ({
    id: `${prefix}-${e.id}-${on}`, date: on, title: `${e.emoji ? e.emoji + ' ' : ''}${e.text}`, subtitle: years > 0 ? yearsLabel(years) : '',
  })));
}

// The soonest entry coming up within `days`, or null.
export function nextMoment(list, today = todayISO(), days = 7) {
  const n = upcoming(withTitles(list), today)[0];
  return n && n.daysLeft <= days ? n : null;
}
