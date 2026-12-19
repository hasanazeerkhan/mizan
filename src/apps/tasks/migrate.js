// One-time conversion of the old Checklist, Reminders and Blood apps into Tasks.
// Runs on start (and after restoring a backup) while tasks.migrated.<x> is false;
// never changes the source keys. Converted records get ids derived from the
// source ids, so running it twice adds nothing.
//   Checklist: reusable templates → masters · a run in progress → a task due today
//              · history → Done tasks with a { done, total, missed } summary · plain lists dropped
//   Reminders: days / monthly → repeating tasks · open one-time → normal task
//              · finished one-time → Done task. Old Reminders notifications get cancelled.
//   Blood:     the donation log → the blood task (see blood.js). Old 9101/9102 notifications get cancelled.
import { uid } from '../../core/platform.js';
import { todayISO, toISODate } from '../../core/dates.js';
import { cleanQty, itemLabel } from './checklists.js';
import { migrateBlood, LEGACY_BLOOD_IDS } from './blood.js';

export const LEGACY_REMINDER_BASE = 9700000;

// Old records keep their times; a missing or bogus one (before 2001) becomes now.
const iso = (ms) => new Date(Number.isFinite(ms) && ms > 1e12 ? ms : Date.now()).toISOString();
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

function base(t, nid, at, title) {
  return {
    nid, title, emoji: '', description: '', time: null, amount: null, repeat: null, lists: [], history: [],
    createdAt: at, updatedAt: at, completedAt: null, activity: [{ type: 'created', at, to: 'todo' }], ...t,
  };
}

export function migrateChecklist(tasks, checklist, today = todayISO()) {
  if (tasks.migrated?.checklist) return tasks;
  const done = { ...tasks, migrated: { ...tasks.migrated, checklist: true } };
  const lists = (checklist?.lists || []).filter((l) => !l.plain); // plain lists are dropped
  if (!lists.length) return done;
  const masters = [...(tasks.masters || [])];
  const items = [...(tasks.items || [])];
  const has = (id) => items.some((t) => t.id === id);
  let nid = tasks.nextNid || 1;
  for (const l of lists) {
    const emoji = l.icon || '📋';
    if (!masters.some((m) => m.id === l.id)) {
      masters.push({ id: l.id, name: l.name, emoji, items: (l.items || []).map((i) => ({ id: i.id || uid(), text: i.text, qty: cleanQty(i.qty) })) });
    }
    if (l.run && !has(`chk-run-${l.run.id}`)) {
      const runItems = (l.run.items || []).map((i) => ({
        id: i.id || uid(), text: i.text, qty: cleanQty(i.qty), ticked: !!i.done, ...(Array.isArray(i.units) ? { units: i.units } : {}),
      }));
      const ticked = runItems.some((i) => i.ticked || (i.units || []).some(Boolean));
      const at = iso(l.run.startedAt);
      items.push(base({
        id: `chk-run-${l.run.id}`, emoji, due: today, status: ticked ? 'progress' : 'todo',
        lists: [{ id: uid(), masterId: l.id, name: l.name, emoji, items: runItems }],
      }, nid++, at, l.name));
    }
    for (const h of l.history || []) {
      if (has(`chk-hist-${h.id}`)) continue;
      const finished = iso(h.finishedAt);
      items.push(base({
        id: `chk-hist-${h.id}`, emoji, due: toISODate(new Date(finished)), status: 'done', completedAt: finished, updatedAt: finished,
        summary: { done: h.done || 0, total: h.total || 0, missed: (h.missed || []).map(itemLabel) },
        activity: [{ type: 'created', at: iso(h.startedAt), to: 'todo' }, { type: 'status', at: finished, from: 'todo', to: 'done' }],
      }, nid++, iso(h.startedAt), l.name));
    }
  }
  return { ...done, masters, items, nextNid: nid };
}

const REMIND = { 0: 'day', 1: '1', 3: '3' };

export function migrateReminders(tasks, reminders) {
  if (tasks.migrated?.reminders) return tasks;
  const done = { ...tasks, migrated: { ...tasks.migrated, reminders: true } };
  const list = reminders?.items || [];
  if (!list.length) return done;
  const items = [...(tasks.items || [])];
  let nid = tasks.nextNid || 1;
  for (const r of list) {
    const id = `rem-${r.id}`;
    if (items.some((t) => t.id === id) || !r.due) continue;
    const at = iso(r.createdAt);
    const common = { id, emoji: r.emoji || '📌', description: (r.note || '').trim(), due: r.due, amount: num(r.amount) };
    if (r.repeat === 'days' || r.repeat === 'monthly') {
      const remind = REMIND[Number(r.before) || 0] || 'day';
      const repeat = r.repeat === 'monthly'
        ? { kind: 'monthly', dom: r.dom || Number(r.due.slice(8, 10)), remind }
        : { kind: 'days', every: Math.max(1, Number(r.every) || 1), from: r.from === 'done' ? 'done' : 'due', remind };
      const history = (r.history || []).slice(0, 24).map((h) => ({ date: h.date, due: h.due, amount: num(h.amount) }));
      items.push(base({ ...common, status: 'todo', repeat, history }, nid++, at, r.title));
    } else if (r.finished) {
      const finished = new Date(`${r.finished}T12:00:00`).toISOString();
      items.push(base({ ...common, status: 'done', completedAt: finished, updatedAt: finished,
        activity: [{ type: 'created', at, to: 'todo' }, { type: 'status', at: finished, from: 'todo', to: 'done' }] }, nid++, at, r.title));
    } else {
      items.push(base({ ...common, status: 'todo' }, nid++, at, r.title));
    }
  }
  return { ...done, items, nextNid: nid };
}

// The Reminders app's notification ids (ten per item), to cancel once they're migrated.
export function legacyReminderIds(reminders) {
  const n = Math.max(reminders?.items?.length || 0, 1);
  const ids = new Set(reminders?.reminderIds || []);
  for (let i = 0; i < n * 10; i++) ids.add(LEGACY_REMINDER_BASE + i);
  return [...ids];
}

// All migrations. cancelIds = old Reminders / Blood notifications to cancel (only when converted now).
export function migrateAll(tasks, { checklist, reminders, blood } = {}, today = todayISO()) {
  const wasReminders = !!tasks.migrated?.reminders;
  const wasBlood = !!tasks.migrated?.blood;
  let next = migrateChecklist(tasks, checklist, today);
  next = migrateReminders(next, reminders);
  next = migrateBlood(next, blood);
  const cancelIds = [
    ...(!wasReminders && reminders?.items?.length ? legacyReminderIds(reminders) : []),
    ...(!wasBlood ? LEGACY_BLOOD_IDS : []),
  ];
  return { tasks: next, cancelIds };
}
