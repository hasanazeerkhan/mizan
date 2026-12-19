// Tasks — one-off things to do, each with a status: To do / In progress / Done.
// Pure functions only; the screen lives in Tasks.jsx.
//
// Rules
//   overdue  = not done and due before today. Overdue tasks also show under Today
//              (tagged "Overdue · Thu"); their `due` is never changed automatically.
//   order    = overdue (oldest first) → with a time (earliest) → no time (creation order) → done.
//   activity = every create / status change / edit is logged; Done sets completedAt,
//              leaving Done clears it.
import { uid } from '../../core/platform.js';
import { todayISO, addDays, parseISODate, toISODate, formatDate } from '../../core/dates.js';
import { cleanRepeat, nextDue, remindDays, repeatLabel, HISTORY_KEEP, NUDGE_DAYS } from './repeat.js';
import { anyTicked, clearTicks, listProgress, missedItems } from './checklists.js';
import { isBlood } from './blood.js';

/** @typedef {'todo'|'progress'|'done'} Status */
/**
 * @typedef Task
 * @property {string} id
 * @property {number} nid           stable small int for notification ids
 * @property {string} title
 * @property {string} [emoji]
 * @property {string} [description]
 * @property {Status} status
 * @property {string} due           'YYYY-MM-DD'
 * @property {string} [time]        'HH:mm'
 * @property {number} [amount]
 * @property {string} createdAt     ISO
 * @property {string} updatedAt     ISO
 * @property {string} [completedAt] ISO
 * @property {import('./checklists.js').ChecklistBlock[]} [lists]
 * @property {import('./repeat.js').Repeat|null} [repeat]   null = one-off
 * @property {{date:string, due?:string, amount?:number|null, at?:string}[]} [history]  repeating: last 24 done
 * @property {{done:number,total:number,missed:string[]}} [summary]  migrated checklist history
 * @property {{type:'created'|'status'|'edited'|'rescheduled'|'cycle', at:string, from?:Status, to?:Status, auto?:boolean, date?:string, next?:string}[]} activity
 */

export const STATUSES = ['todo', 'progress', 'done'];
export const STATUS_LABEL = { todo: 'To do', progress: 'In progress', done: 'Done' };

export const ID_BASE = 9800000; // ten notification ids per task: ID_BASE + nid * 10 + slot
export const notifId = (nid, slot = 0) => ID_BASE + nid * 10 + slot;

const nowISO = (now) => (now instanceof Date ? now : new Date(now ?? Date.now())).toISOString();
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const cleanTime = (t) => (/^\d{2}:\d{2}$/.test(t || '') ? t : null);

export const isOverdue = (task, today = todayISO()) => task.status !== 'done' && task.due < today;

// The local date a Done task was completed on.
export const completedDay = (task) => (task.completedAt ? toISODate(new Date(task.completedAt)) : null);

// ---------- create / edit ----------

// Form fields → clean task fields (title trimmed, empty optionals dropped).
function clean(f) {
  const due = parseISODate(f.due) ? f.due : todayISO();
  const repeat = cleanRepeat(f.repeat, due);
  return {
    title: (f.title || '').trim(),
    emoji: (f.emoji || '').trim(),
    description: (f.description || '').trim(),
    due,
    time: repeat ? null : cleanTime(f.time), // repeating tasks remind at 9 am instead
    amount: num(f.amount),
    repeat,
    ...(f.kind === 'blood' && repeat ? { kind: 'blood' } : {}),
  };
}
const sameRepeat = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

export function addTask(s, f, now = new Date()) {
  const fields = clean(f);
  if (!fields.title) return s;
  const at = nowISO(now);
  let status = STATUSES.includes(f.status) ? f.status : 'todo';
  const lists = f.lists || [];
  if (status === 'todo' && anyTicked(lists)) status = 'progress';
  if (status === 'done' && fields.repeat) status = 'todo'; // a series is never created done
  const nid = s.nextNid || 1;
  /** @type {Task} */
  const task = {
    id: uid(), nid, ...fields, status, lists, history: [],
    createdAt: at, updatedAt: at, completedAt: status === 'done' ? at : null,
    activity: [{ type: 'created', at, to: status }],
  };
  return { ...s, items: [...(s.items || []), task], nextNid: nid + 1 };
}

export function updateTask(s, id, f, now = new Date()) {
  const at = nowISO(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id) return t;
      const fields = clean({ ...t, ...f });
      if (!fields.title) return t;
      const log = [];
      if (fields.due !== t.due) log.push({ type: 'rescheduled', at });
      const norm = (v) => (v === '' || v == null ? null : v);
      const other = ['title', 'emoji', 'description', 'time', 'amount'].some((k) => norm(fields[k]) !== norm(t[k])) || !sameRepeat(fields.repeat, t.repeat);
      if (other) log.push({ type: 'edited', at });
      if (!log.length) return t;
      return { ...t, ...fields, updatedAt: at, activity: [...(t.activity || []), ...log] };
    }),
  };
}

export function setStatus(s, id, status, now = new Date()) {
  if (!STATUSES.includes(status)) return s;
  const at = nowISO(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id || t.status === status) return t;
      if (status === 'done' && t.repeat) return t; // a series is closed one occurrence at a time (markRepeatDone)
      return {
        ...t,
        status,
        updatedAt: at,
        completedAt: status === 'done' ? at : null,
        activity: [...(t.activity || []), { type: 'status', at, from: t.status, to: status }],
      };
    }),
  };
}

export const deleteTask = (s, id) => ({ ...s, items: s.items.filter((t) => t.id !== id) });

// New checklist blocks for a task. The first tick on a To do task moves it to In progress.
export function setLists(s, id, lists, now = new Date()) {
  const at = nowISO(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, lists, updatedAt: at };
      if (t.status === 'todo' && anyTicked(lists) && !anyTicked(t.lists)) {
        next.status = 'progress';
        next.activity = [...(t.activity || []), { type: 'status', at, from: 'todo', to: 'progress', auto: true }];
      }
      return next;
    }),
  };
}

// Repeating task done: log the occurrence, move to the next due date, back to To do, ticks cleared.
export function markRepeatDone(s, id, doneOn = todayISO(), amount = null, now = new Date()) {
  const at = nowISO(now);
  return {
    ...s,
    items: s.items.map((t) => {
      if (t.id !== id || !t.repeat) return t;
      const next = nextDue(t, doneOn);
      const p = listProgress(t.lists);
      const entry = { date: doneOn, due: t.due, amount: num(amount), at, ...(p.total ? { summary: { done: p.done, total: p.total, missed: missedItems(t.lists) } } : {}) };
      return {
        ...t,
        due: next,
        status: 'todo',
        completedAt: null,
        lists: clearTicks(t.lists),
        history: isBlood(t) ? [entry, ...(t.history || [])] : [entry, ...(t.history || [])].slice(0, HISTORY_KEEP), // every blood donation is kept
        updatedAt: at,
        activity: [...(t.activity || []), { type: 'cycle', at, date: doneOn, next }],
      };
    }),
  };
}

// ---------- views ----------

function rank(t, today) {
  if (t.status === 'done') return 3;
  if (isOverdue(t, today)) return 0;
  return t.time ? 1 : 2;
}

export function sortDay(tasks, today = todayISO()) {
  return [...tasks].sort((a, b) => {
    const ra = rank(a, today), rb = rank(b, today);
    if (ra !== rb) return ra - rb;
    if (ra === 0) return a.due.localeCompare(b.due) || (a.createdAt || '').localeCompare(b.createdAt || '');
    if (ra === 1) return a.time.localeCompare(b.time);
    if (ra === 3) return (a.completedAt || '').localeCompare(b.completedAt || '');
    return (a.createdAt || '').localeCompare(b.createdAt || '');
  });
}

// The tasks to list on `day`: those due that day, plus every overdue task when it's today.
export function tasksForDay(items = [], day, today = todayISO()) {
  const list = items.filter((t) => t.due === day || (day === today && isOverdue(t, today)));
  return sortDay(list, today);
}

// Month grid: tasks due on each date (any status, overdue counted on their own date).
export function monthCounts(items = [], ym) {
  const counts = {};
  for (const t of items) if (t.due.startsWith(ym)) counts[t.due] = (counts[t.due] || 0) + 1;
  return counts;
}
export function monthSummary(items = [], ym) {
  const inMonth = items.filter((t) => t.due.startsWith(ym));
  return { total: inMonth.length, done: inMonth.filter((t) => t.status === 'done').length };
}
export const badge = (n) => (n > 99 ? '99+' : String(n));

// Whole weeks (Sun–Sat) covering month `ym`: [{ date, inMonth }].
export function monthGrid(ym) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  const start = toISODate(new Date(y, m - 1, 1 - first.getDay()));
  const days = first.getDay() + last.getDate() + (6 - last.getDay());
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    return { date, inMonth: date.startsWith(ym) };
  });
}
export const shiftMonth = (ym, by) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// ---------- Done tab ----------

// Monday-start week containing `day`.
export const weekStart = (day) => {
  const d = parseISODate(day);
  return addDays(day, -((d.getDay() + 6) % 7));
};

// Everything finished: Done tasks, plus each logged occurrence of a repeating task.
// [{ key, task, day, at, amount, summary }]
export function doneEntries(items = []) {
  const out = [];
  for (const t of items) {
    if (t.status === 'done' && t.completedAt) {
      const p = listProgress(t.lists);
      const summary = t.summary || (p.total ? { done: p.done, total: p.total, missed: missedItems(t.lists) } : null);
      out.push({ key: t.id, task: t, day: completedDay(t), at: t.completedAt, amount: t.amount ?? null, summary });
    }
    (t.history || []).forEach((h, i) => {
      out.push({ key: `${t.id}-h${i}`, task: t, day: h.date, at: h.at || new Date(`${h.date}T12:00:00`).toISOString(), amount: h.amount ?? null, summary: h.summary || null, occurrence: true,
        note: isBlood(t) ? [h.hospital, h.voluntary && 'Voluntary'].filter(Boolean).join(' · ') : '' });
    });
  }
  return out.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
}

export function doneStats(items = [], today = todayISO()) {
  const monday = weekStart(today);
  let doneToday = 0, week = 0;
  for (const e of doneEntries(items)) {
    if (e.day === today) doneToday++;
    if (e.day >= monday && e.day <= today) week++;
  }
  return { today: doneToday, week, progress: items.filter((t) => t.status === 'progress').length };
}

// Done entries grouped by day, newest first. `since` limits how far back.
export function doneGroups(items = [], since = null) {
  const map = new Map();
  for (const e of doneEntries(items)) {
    if (since && e.day < since) continue;
    if (!map.has(e.day)) map.set(e.day, []);
    map.get(e.day).push(e);
  }
  return [...map.entries()].map(([day, entries]) => ({ day, entries }));
}
export const oldestDone = (items = []) => doneEntries(items).map((e) => e.day).sort()[0] || null;
export const summaryText = (sum) => `${sum.done}/${sum.total}${sum.missed?.length ? ` · missed: ${sum.missed.join(', ')}` : ''}`;

// ---------- labels ----------

export const weekdayShort = (iso) => formatDate(iso, { weekday: 'short' });
export const overdueLabel = (task) => `${isBlood(task) ? 'Eligible since' : 'Overdue ·'} ${weekdayShort(task.due)}`;

export function timeLabel(hhmm) {
  if (!cleanTime(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

const ACTIVITY_TEXT = {
  created: (a) => (a.to && a.to !== 'todo' ? `Created as ${STATUS_LABEL[a.to]}` : 'Created'),
  status: (a) => (a.auto ? `Moved to ${STATUS_LABEL[a.to]} (first tick)` : `Moved to ${STATUS_LABEL[a.to]}`),
  edited: () => 'Edited',
  rescheduled: () => 'Due date changed',
  donation: (a) => `Donation logged for ${formatDate(a.date, { day: 'numeric', month: 'short', year: 'numeric' })}`,
  cycle: (a) => `Done for ${formatDate(a.date, { day: 'numeric', month: 'short' })}${a.next ? ` · next ${formatDate(a.next, { day: 'numeric', month: 'short' })}` : ''}`,
};
export const activityText = (a) => (ACTIVITY_TEXT[a.type] || (() => a.type))(a);

// "Today, 10:12 am" / "Yesterday, 6:05 pm" / "Thu 10 Dec, 9:00 am"
export function whenText(iso, now = new Date()) {
  const d = new Date(iso);
  const day = toISODate(d);
  const today = todayISO(now);
  const time = timeLabel(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  const label = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday'
    : formatDate(day, { weekday: 'short', day: 'numeric', month: 'short', ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });
  return `${label}, ${time}`;
}

// ---------- notifications ----------

const nineAm = (iso) => {
  const d = parseISODate(iso);
  d.setHours(9, 0, 0, 0);
  return d;
};

// Repeating task (like the old Reminders): slot 0 = 9 am heads-up (1 or 3 days
// before), slot 1 = 9 am on the day, slots 2–8 = daily 9 am nudges while overdue.
function repeatNotifications(t) {
  const out = [];
  const extra = { app: 'tasks', taskId: t.id };
  const amt = t.amount != null ? ` · ${inr(t.amount)}` : '';
  const name = `${t.emoji ? t.emoji + ' ' : ''}${t.title}`;
  const before = remindDays(t.repeat);
  if (isBlood(t)) return bloodNotifications(t, before, extra);
  if (before > 0) {
    out.push({ id: notifId(t.nid, 0), at: nineAm(addDays(t.due, -before)), title: `${before === 1 ? 'Tomorrow' : `In ${before} days`}: ${name}`, body: `Due ${formatDate(t.due, { weekday: 'short', day: 'numeric', month: 'short' })}${amt}`, extra });
  }
  out.push({ id: notifId(t.nid, 1), at: nineAm(t.due), title: `Due today: ${name}`, body: `${repeatLabel(t)}${amt}`, extra });
  for (let k = 1; k <= NUDGE_DAYS; k++) {
    out.push({ id: notifId(t.nid, 1 + k), at: nineAm(addDays(t.due, k)), title: `Still due: ${name}`, body: `${k === 1 ? '1 day' : `${k} days`} late · mark it done in Tasks once it's sorted`, extra });
  }
  return out;
}

// Blood: heads-up (day 89), eligible today (day 91), then a daily nudge for a week until a donation is logged.
function bloodNotifications(t, before, extra) {
  const out = [];
  const on = formatDate(t.due, { weekday: 'short', day: 'numeric', month: 'short' });
  const last = t.history?.[0];
  if (before > 0) out.push({ id: notifId(t.nid, 0), at: nineAm(addDays(t.due, -before)), title: `Blood donation in ${before} day${before === 1 ? '' : 's'}`, body: `You can donate again on ${on}.`, extra });
  out.push({ id: notifId(t.nid, 1), at: nineAm(t.due), title: "You're eligible to donate today", body: `It's been 90 days since your last donation${last?.hospital ? ` at ${last.hospital}` : ''}.`, extra });
  for (let k = 1; k <= NUDGE_DAYS; k++) {
    out.push({ id: notifId(t.nid, 1 + k), at: nineAm(addDays(t.due, k)), title: 'Ready to donate blood', body: `Eligible since ${on} · log it in Tasks once you've donated`, extra });
  }
  return out;
}

// One-off task with a time → one notification at due + time (slot 0).
// Repeating tasks → heads-up, on the day and overdue nudges (see above).
export function taskNotifications(items = []) {
  const out = [];
  for (const t of items) {
    if (t.status === 'done') continue;
    if (t.repeat) { if (parseISODate(t.due)) out.push(...repeatNotifications(t)); continue; }
    if (!t.time) continue;
    const d = parseISODate(t.due);
    if (!d) continue;
    const [h, m] = t.time.split(':').map(Number);
    d.setHours(h, m, 0, 0);
    out.push({
      id: notifId(t.nid, 0), at: d,
      title: t.title,
      body: [timeLabel(t.time), t.amount != null && inr(t.amount), STATUS_LABEL[t.status]].filter(Boolean).join(' · '),
      extra: { app: 'tasks', taskId: t.id },
    });
  }
  return out;
}

// ---------- home ----------

const firstPlus = (list) => list[0].title + (list.length > 1 ? ` +${list.length - 1}` : '');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function tasksAttention(s, today = todayISO()) {
  const items = s?.items || [];
  const out = [];
  const blood = items.find((t) => isBlood(t) && t.status !== 'done' && t.due <= today);
  const rest = items.filter((t) => !isBlood(t));
  const overdue = sortDay(rest.filter((t) => isOverdue(t, today)), today);
  if (overdue.length) {
    out.push({ id: 'tasks-overdue', severity: 'critical', title: `${plural(overdue.length, 'task')} overdue`, subtitle: firstPlus(overdue), actionLabel: 'Open' });
  }
  const dueToday = sortDay(rest.filter((t) => t.due === today && t.status !== 'done'), today);
  if (dueToday.length) {
    out.push({ id: 'tasks-today', severity: 'soon', title: `${plural(dueToday.length, 'task')} due today`, subtitle: firstPlus(dueToday), actionLabel: 'Open' });
  }
  if (blood) {
    const last = blood.history?.[0];
    out.push({ id: 'tasks-blood', severity: 'soon', title: 'Eligible to donate', subtitle: last ? `Last donated ${formatDate(last.date)}` : 'Ready when you are', actionLabel: 'Log' });
  }
  return out;
}

export function tasksUpcoming(s, today = todayISO(), max = 3) {
  return sortDay((s?.items || []).filter((t) => t.status !== 'done' && t.due > today), today)
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, max)
    .map((t) => ({
      id: `task-${t.id}`,
      date: t.due,
      title: isBlood(t) ? 'Eligible to donate blood' : t.title,
      subtitle: t.time ? timeLabel(t.time) : t.amount != null ? inr(t.amount) : '',
    }));
}

// ---------- labels ----------
// "Today" / "Tomorrow" / "Yesterday" / "Mon, 14 Dec" (year added when it isn't this year).
export function dueLabel(due, today = todayISO()) {
  if (due === today) return 'Today';
  if (due === addDays(today, 1)) return 'Tomorrow';
  if (due === addDays(today, -1)) return 'Yesterday';
  return formatDate(due, { weekday: 'short', day: 'numeric', month: 'short', ...(due.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });
}
