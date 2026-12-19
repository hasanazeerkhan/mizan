// Blood donation, folded into Tasks (it replaced the Blood app). One repeating task
// (kind 'blood'): every 90 days from the last donation, reminders 2 days before
// (day 89) and on the day (day 91). Its history is the donation log — every
// donation is kept (no 24 cap), each { date, hospital, voluntary, at }.
// The donation day counts as day 1, so you're eligible again on date + 90 days.
import { addDays } from '../../core/dates.js';

export const BLOOD_DAYS = 90;
export const BLOOD_REPEAT = { kind: 'days', every: BLOOD_DAYS, from: 'done', remind: '2' };
export const BLOOD_PRESET = { id: 'blood', label: 'Blood donation', emoji: '🩸', title: 'Donate blood', kind: 'blood', repeat: BLOOD_REPEAT };
export const LEGACY_BLOOD_IDS = [9101, 9102];

export const isBlood = (t) => t?.kind === 'blood';
export const bloodTask = (s) => (s?.items || []).find(isBlood) || null;

// Tasks settings → "Add the blood donation card": one only, eligible today until a donation is logged.
export function addBloodTask(s, today, now = new Date()) {
  if (bloodTask(s)) return s;
  const at = iso(now);
  const nid = s.nextNid || 1;
  const task = {
    id: 'blood', nid, kind: 'blood', title: BLOOD_PRESET.title, emoji: BLOOD_PRESET.emoji, description: '',
    status: 'todo', due: today, time: null, amount: null, lists: [], repeat: { ...BLOOD_REPEAT }, history: [],
    createdAt: at, updatedAt: at, completedAt: null, activity: [{ type: 'created', at, to: 'todo' }],
  };
  return { ...s, items: [...(s.items || []).filter((t) => t.id !== 'blood'), task], nextNid: nid + 1 };
}
export const eligibleOn = (date) => addDays(date, BLOOD_DAYS);

const iso = (v) => {
  const d = v instanceof Date ? v : new Date(Number.isFinite(v) && v > 1e12 ? v : v ?? Date.now());
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};
const byDate = (a, b) => b.date.localeCompare(a.date) || (b.at || '').localeCompare(a.at || '');

// Newest first, so history[0] is the last donation.
export const donations = (t) => [...(t?.history || [])].sort(byDate);

export function donationStats(t) {
  const list = t?.history || [];
  return { total: list.length, voluntary: list.filter((d) => d.voluntary).length };
}

// Hospitals used before, most recent first, each once.
export function hospitalSuggestions(t) {
  const seen = new Set();
  const out = [];
  for (const d of donations(t)) {
    const name = (d.hospital || '').trim();
    if (name && !seen.has(name.toLowerCase())) { seen.add(name.toLowerCase()); out.push(name); }
  }
  return out;
}

// Log a donation (today's or a past one). The next date is always 90 days after the latest donation.
export function logDonation(s, id, d, now = new Date()) {
  const at = iso(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id || !isBlood(t) || !d?.date) return t;
      const entry = { date: d.date, hospital: (d.hospital || '').trim(), voluntary: !!d.voluntary, at };
      const history = [entry, ...(t.history || [])].sort(byDate);
      const due = eligibleOn(history[0].date);
      return {
        ...t, history, due, status: 'todo', completedAt: null, updatedAt: at,
        activity: [...(t.activity || []), { type: 'donation', at, date: d.date, next: due }],
      };
    }),
  };
}

// Remove one donation (by its position in the newest-first list).
export function removeDonation(s, id, index, now = new Date()) {
  const at = iso(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id || !isBlood(t)) return t;
      const history = donations(t).filter((_, i) => i !== index);
      if (history.length === (t.history || []).length) return t;
      return {
        ...t, history, due: history.length ? eligibleOn(history[0].date) : t.due, updatedAt: at,
        activity: [...(t.activity || []), { type: 'edited', at }],
      };
    }),
  };
}

// The old Blood app's log → the blood task. Runs once (tasks.migrated.blood); no donations → no task.
export function migrateBlood(tasks, blood) {
  if (tasks.migrated?.blood) return tasks;
  const done = { ...tasks, migrated: { ...tasks.migrated, blood: true } };
  const list = (blood?.donations || []).filter((d) => d?.date);
  if (!list.length || (tasks.items || []).some((t) => t.id === 'blood' || isBlood(t))) return done;
  const history = list.map((d) => ({ date: d.date, hospital: (d.hospital || '').trim(), voluntary: !!d.voluntary, at: iso(d.createdAt ?? `${d.date}T12:00:00`) })).sort(byDate);
  const at = iso(Date.now());
  const nid = tasks.nextNid || 1;
  const task = {
    id: 'blood', nid, kind: 'blood', title: BLOOD_PRESET.title, emoji: BLOOD_PRESET.emoji, description: '',
    status: 'todo', due: eligibleOn(history[0].date), time: null, amount: null, lists: [],
    repeat: { ...BLOOD_REPEAT }, history, createdAt: at, updatedAt: at, completedAt: null,
    activity: [{ type: 'created', at, to: 'todo' }],
  };
  return { ...done, items: [...(tasks.items || []), task], nextNid: nid + 1 };
}
