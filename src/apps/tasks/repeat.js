// Repeating tasks (ported from the old Reminders app). A repeating task is one
// record for the whole series: marking it done logs the occurrence in `history`
// and moves `due` to the next date.
//   kind 'days'    → every N days, counted from the due date or from the day it was done (`from`)
//   kind 'monthly' → same day each month (31st → last day of shorter months, back to 31st after; `dom`)
import { todayISO, addDays } from '../../core/dates.js';

/**
 * @typedef Repeat
 * @property {'days'|'monthly'} kind
 * @property {number} [every]        days only
 * @property {'done'|'due'} [from]   days only
 * @property {number} [dom]          monthly: day of month
 * @property {'day'|'1'|'2'|'3'} remind  on the day / 1, 2 or 3 days before
 */

export const HISTORY_KEEP = 24;
export const NUDGE_DAYS = 7; // daily 9 am nudges after the due date
export const REMIND_OPTIONS = [['day', 'On the day'], ['1', '1 day before'], ['2', '2 days before'], ['3', '3 days before']];
export const remindDays = (r) => ({ 1: 1, 2: 2, 3: 3 })[r?.remind] || 0;

export const PRESETS = [
  { id: 'recharge', label: 'Recharge', emoji: '📱', title: 'Mobile recharge', repeat: { kind: 'days', every: 28, from: 'done', remind: '1' } },
  { id: 'bill', label: 'Monthly bill', emoji: '🌐', title: 'WiFi bill', repeat: { kind: 'monthly', remind: '1' } },
  { id: 'general', label: 'General', emoji: '📌', title: '', repeat: null },
];
export const EMOJIS = ['📱', '🌐', '💡', '💧', '🔥', '📺', '🏠', '💳', '🚗', '🛵', '💊', '🧾', '📦', '📌'];

const pad = (n) => String(n).padStart(2, '0');

// The `dom` day in the month `offset` months after `iso` (clamped to the month's length).
export function addMonths(iso, offset, dom = Number(iso.slice(8, 10))) {
  const [y, m] = iso.split('-').map(Number);
  const first = new Date(y, m - 1 + offset, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-${pad(Math.min(dom, last))}`;
}

// Clean a repeat from the form; null = off.
export function cleanRepeat(r, due) {
  if (!r || (r.kind !== 'days' && r.kind !== 'monthly')) return null;
  const remind = ['day', '1', '2', '3'].includes(String(r.remind)) ? String(r.remind) : 'day';
  if (r.kind === 'monthly') return { kind: 'monthly', dom: Number(String(due).slice(8, 10)) || 1, remind };
  return { kind: 'days', every: Math.min(999, Math.max(1, Math.round(Number(r.every) || 1))), from: r.from === 'done' ? 'done' : 'due', remind };
}

// The next due date after being done on `doneOn`.
export function nextDue(task, doneOn = todayISO()) {
  const r = task.repeat;
  if (!r) return null;
  if (r.kind === 'monthly') {
    const dom = r.dom || Number(task.due.slice(8, 10));
    let next = addMonths(task.due, 1, dom);
    // Paid well ahead (or caught up late): land on the first due date after the done date.
    while (next <= doneOn) next = addMonths(next, 1, dom);
    return next;
  }
  const n = Math.max(1, Number(r.every) || 1);
  if (r.from === 'done') return addDays(doneOn, n);
  let next = addDays(task.due, n);
  while (next <= doneOn) next = addDays(next, n);
  return next;
}

export const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function repeatLabel(task) {
  const r = task.repeat;
  if (!r) return '';
  if (r.kind === 'monthly') return `Monthly on the ${ordinal(r.dom || Number(task.due.slice(8, 10)))}`;
  return `Every ${r.every} day${r.every === 1 ? '' : 's'}`;
}
