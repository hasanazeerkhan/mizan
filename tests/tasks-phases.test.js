import { describe, it, expect } from 'vitest';
import { addTask, updateTask, setLists, setStatus, markRepeatDone, deleteTask, taskNotifications, doneEntries, doneStats, doneGroups, notifId, summaryText, ID_BASE } from '../src/apps/tasks/logic.js';
import { addMonths, nextDue, cleanRepeat, repeatLabel, HISTORY_KEEP } from '../src/apps/tasks/repeat.js';
import {
  saveMaster, deleteMaster, reorderMasters, addToMaster, blockFromMaster, toggleItem, addBlockItem, editBlockItem, deleteBlockItem,
  listProgress, missedItems, clearTicks, unitsOf, newBlock, ownBlock, addOwnItem, removeOwnItem,
} from '../src/apps/tasks/checklists.js';
import { collectAgenda, agendaByDay } from '../src/apps/tasks/agenda.js';
import { migrateChecklist, migrateReminders, migrateAll, legacyReminderIds } from '../src/apps/tasks/migrate.js';
import { occurrencesIn, timelineAgenda } from '../src/apps/timeline/logic.js';
import { wifeAgenda } from '../src/apps/wife/logic.js';
import { momentsAgenda } from '../src/core/miniTimeline.js';

const TODAY = '2026-12-12';
const fresh = () => ({ items: [], masters: [], nextNid: 1, migrated: { checklist: false, reminders: false } });

// ---------- Phase 2: checklists ----------
describe('master checklists', () => {
  it('save, edit, reorder, delete; empty names refused', () => {
    let s = saveMaster(fresh(), { name: ' Chennai ', emoji: '🚆', items: [{ text: 'Charger' }, { text: ' ' }, { text: 'Shirts', qty: '3' }] });
    expect(s.masters).toHaveLength(1);
    const m = s.masters[0];
    expect(m).toMatchObject({ name: 'Chennai', emoji: '🚆' });
    expect(m.items.map((i) => [i.text, i.qty])).toEqual([['Charger', null], ['Shirts', 3]]);
    s = saveMaster(s, { ...m, name: 'Chennai trip' });
    expect(s.masters).toHaveLength(1);
    expect(s.masters[0].name).toBe('Chennai trip');
    s = saveMaster(s, { name: 'Event' });
    s = reorderMasters(s, [s.masters[1].id, s.masters[0].id]);
    expect(s.masters.map((x) => x.name)).toEqual(['Event', 'Chennai trip']);
    expect(saveMaster(s, { name: '  ' })).toBe(s);
    expect(deleteMaster(s, m.id).masters.map((x) => x.name)).toEqual(['Event']);
  });
  it('"also add to the master" skips duplicates', () => {
    let s = saveMaster(fresh(), { name: 'Trip', items: [{ text: 'Charger' }] });
    const id = s.masters[0].id;
    s = addToMaster(s, id, { text: 'charger' });
    s = addToMaster(s, id, { text: 'Umbrella', qty: 1 });
    expect(s.masters[0].items.map((i) => i.text)).toEqual(['Charger', 'Umbrella']);
  });
});

describe('checklist blocks in a task', () => {
  const master = { id: 'm1', name: 'Chennai', emoji: '🚆', items: [{ id: 'a', text: 'Charger', qty: null }, { id: 'b', text: 'Laptop', qty: 2 }, { id: 'c', text: 'Socks', qty: 3 }] };
  it('copy from master is a snapshot', () => {
    const block = blockFromMaster(master);
    master.items[0].text = 'Changed';
    expect(block.items[0].text).toBe('Charger');
    expect(block.masterId).toBe('m1');
    master.items[0].text = 'Charger';
  });
  it('units tick one at a time; main tick ticks all', () => {
    let lists = [blockFromMaster(master)];
    const b = lists[0];
    const laptop = b.items[1];
    lists = toggleItem(lists, b.id, laptop.id, 0);
    expect(unitsOf(lists[0].items[1])).toEqual([true, false]);
    expect(lists[0].items[1].ticked).toBe(false);
    lists = toggleItem(lists, b.id, laptop.id, 1);
    expect(lists[0].items[1].ticked).toBe(true);
    lists = toggleItem(lists, b.id, laptop.id);
    expect(unitsOf(lists[0].items[1])).toEqual([false, false]);
    lists = toggleItem(lists, b.id, b.items[0].id);
    expect(listProgress(lists)).toEqual({ done: 1, total: 3, all: false });
  });
  it('missed summary counts unticked units', () => {
    let lists = [blockFromMaster(master)];
    const b = lists[0];
    lists = toggleItem(lists, b.id, b.items[0].id);
    lists = toggleItem(lists, b.id, b.items[2].id, 0);
    expect(missedItems(lists)).toEqual(['Laptop ×2', 'Socks ×2']);
    expect(listProgress(clearTicks(lists)).done).toBe(0);
  });
  it('one-off items, edits and removal touch this task only', () => {
    let lists = [blockFromMaster(master)];
    const b = lists[0];
    lists = addBlockItem(lists, b.id, { text: 'Umbrella' });
    expect(lists[0].items).toHaveLength(4);
    lists = editBlockItem(lists, b.id, b.items[0].id, { text: 'USB-C charger', qty: 2 });
    expect(lists[0].items[0]).toMatchObject({ text: 'USB-C charger', qty: 2, units: [false, false] });
    lists = deleteBlockItem(lists, b.id, b.items[1].id);
    expect(lists[0].items.map((i) => i.text)).toEqual(['USB-C charger', 'Socks', 'Umbrella']);
    expect(master.items).toHaveLength(3);
  });
  it('first tick moves To do → In progress (logged); later ticks do not', () => {
    let s = addTask(fresh(), { title: 'Pack', lists: [blockFromMaster(master)] });
    const t = s.items[0];
    expect(t.status).toBe('todo');
    s = setLists(s, t.id, toggleItem(t.lists, t.lists[0].id, t.lists[0].items[0].id));
    expect(s.items[0].status).toBe('progress');
    expect(s.items[0].activity.at(-1)).toMatchObject({ type: 'status', from: 'todo', to: 'progress', auto: true });
    s = setStatus(s, t.id, 'todo');
    const n = s.items[0].activity.length;
    s = setLists(s, t.id, toggleItem(s.items[0].lists, t.lists[0].id, t.lists[0].items[2].id, 0));
    expect(s.items[0].status).toBe('todo'); // already had a tick
    expect(s.items[0].activity).toHaveLength(n);
  });
  it('a done checklist task shows done/total and missed in the Done tab', () => {
    let s = addTask(fresh(), { title: 'Pack', lists: [blockFromMaster(master)] });
    const t = s.items[0];
    s = setLists(s, t.id, toggleItem(t.lists, t.lists[0].id, t.lists[0].items[0].id));
    s = setStatus(s, t.id, 'done');
    const e = doneEntries(s.items)[0];
    expect(summaryText(e.summary)).toBe('1/3 · missed: Laptop ×2, Socks ×3');
  });
});

// ---------- Phase 3: repeating ----------
const rep = (extra = {}) => ({ id: 'r', nid: 4, title: 'Jio', emoji: '📱', status: 'todo', due: '2026-12-10', amount: 299, lists: [], history: [], activity: [], repeat: { kind: 'days', every: 28, from: 'done', remind: '1' }, ...extra });

describe('repeat rules (ported from Reminders)', () => {
  it('addMonths clamps to short months and returns to the anchor day', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(addMonths('2028-01-30', 1, 30)).toBe('2028-02-29');
  });
  it('every N days from the done date', () => {
    expect(nextDue(rep(), '2026-12-08')).toBe('2027-01-05');
  });
  it('every N days from the due date keeps the cycle, skipping missed cycles', () => {
    expect(nextDue(rep({ repeat: { kind: 'days', every: 28, from: 'due' } }), '2026-12-08')).toBe('2027-01-07');
    expect(nextDue(rep({ repeat: { kind: 'days', every: 7, from: 'due' } }), '2026-12-20')).toBe('2026-12-24');
  });
  it('monthly keeps its day, 31st → month end and back', () => {
    const bill = rep({ due: '2026-12-05', repeat: { kind: 'monthly', dom: 5 } });
    expect(nextDue(bill, '2026-12-03')).toBe('2027-01-05');
    expect(nextDue(bill, '2027-01-09')).toBe('2027-02-05');
    const eom = rep({ due: '2027-01-31', repeat: { kind: 'monthly', dom: 31 } });
    expect(nextDue(eom, '2027-01-31')).toBe('2027-02-28');
    expect(nextDue({ ...eom, due: '2027-02-28' }, '2027-02-28')).toBe('2027-03-31');
  });
  it('cleans the form repeat and labels it', () => {
    expect(cleanRepeat({ kind: 'off' })).toBeNull();
    expect(cleanRepeat({ kind: 'monthly', remind: '3' }, '2026-12-31')).toEqual({ kind: 'monthly', dom: 31, remind: '3' });
    expect(cleanRepeat({ kind: 'days', every: '0', from: 'x' }, TODAY)).toEqual({ kind: 'days', every: 1, from: 'due', remind: 'day' });
    expect(repeatLabel(rep())).toBe('Every 28 days');
    expect(repeatLabel(rep({ due: '2026-12-01', repeat: { kind: 'monthly', dom: 1 } }))).toBe('Monthly on the 1st');
  });
});

describe('repeating tasks', () => {
  it('a repeating task drops its time and is never created Done', () => {
    const t = addTask(fresh(), { title: 'Bill', time: '10:00', status: 'done', repeat: { kind: 'monthly', remind: '1' }, due: '2026-12-05' }).items[0];
    expect(t).toMatchObject({ time: null, status: 'todo', repeat: { kind: 'monthly', dom: 5, remind: '1' } });
  });
  it('mark done: history, next due, back to To do, ticks cleared, activity', () => {
    const block = blockFromMaster({ id: 'm', name: 'L', emoji: '📋', items: [{ id: 'x', text: 'A' }] });
    let s = { items: [rep({ status: 'progress', lists: toggleItem([block], block.id, block.items[0].id) })] };
    s = markRepeatDone(s, 'r', '2026-12-12', '301', new Date('2026-12-12T05:00:00Z'));
    const t = s.items[0];
    expect(t.due).toBe('2027-01-09');
    expect(t.status).toBe('todo');
    expect(t.completedAt).toBeNull();
    expect(listProgress(t.lists).done).toBe(0);
    expect(t.history[0]).toMatchObject({ date: '2026-12-12', due: '2026-12-10', amount: 301 });
    expect(t.activity.at(-1)).toMatchObject({ type: 'cycle', date: '2026-12-12', next: '2027-01-09' });
    const e = doneEntries(s.items);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ day: '2026-12-12', amount: 301, occurrence: true });
    expect(doneStats(s.items, TODAY).today).toBe(1);
    expect(doneGroups(s.items)[0].entries[0].task.id).toBe('r');
  });
  it('history keeps the last 24', () => {
    let s = { items: [rep()] };
    for (let i = 0; i < HISTORY_KEEP + 3; i++) s = markRepeatDone(s, 'r', s.items[0].due);
    expect(s.items[0].history).toHaveLength(HISTORY_KEEP);
  });
  it('plain Done is refused for a series', () => {
    const s = { items: [rep()] };
    expect(setStatus(s, 'r', 'done').items[0].status).toBe('todo');
  });
  it('editing the repeat is logged', () => {
    const s = updateTask({ items: [rep()] }, 'r', { repeat: { kind: 'days', every: 30, from: 'done', remind: '1' } });
    expect(s.items[0].activity.at(-1).type).toBe('edited');
    expect(s.items[0].repeat.every).toBe(30);
  });
  it('notifications: heads-up, on the day, 7 nudges in the task slots', () => {
    const n = taskNotifications([rep()]);
    expect(n.map((x) => x.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => notifId(4, k)));
    expect(n[0].at).toEqual(new Date(2026, 11, 9, 9));
    expect(n[1].at).toEqual(new Date(2026, 11, 10, 9));
    expect(n[8].at).toEqual(new Date(2026, 11, 17, 9));
    expect(n.every((x) => x.id >= ID_BASE + 40 && x.id < ID_BASE + 50)).toBe(true);
    expect(taskNotifications([rep({ repeat: { kind: 'days', every: 28, from: 'done', remind: 'day' } })])).toHaveLength(8);
  });
  it('deleting cancels: its ids are no longer scheduled', () => {
    expect(taskNotifications(deleteTask({ items: [rep()] }, 'r').items)).toEqual([]);
  });
});

// ---------- Phase 4: agenda ----------
describe('agenda', () => {
  it('occurrencesIn repeats yearly in range, once only on the day', () => {
    expect(occurrencesIn('2020-02-29', '2026-01-01', '2028-12-31')).toEqual([
      { on: '2026-02-28', years: 6 }, { on: '2027-02-28', years: 7 }, { on: '2028-02-29', years: 8 },
    ]);
    expect(occurrencesIn('2026-12-20', '2026-12-01', '2026-12-31', true)).toEqual([{ on: '2026-12-20', years: 0 }]);
    expect(occurrencesIn('2027-01-05', '2026-12-01', '2026-12-31')).toEqual([]);
  });
  it('providers return only dates inside [from, to]', () => {
    const tl = { entries: [{ id: 'a', category: 'birth', date: '1990-12-14', title: 'Mum' }, { id: 'b', category: 'milestone', date: '2025-12-15', title: 'Job', once: true }] };
    expect(timelineAgenda(tl, '2026-12-01', '2026-12-31').map((x) => [x.date, x.subtitle])).toEqual([['2026-12-14', 'Birth · 36 years']]);
    const wife = { appointments: [{ id: 'x', date: '2026-12-20', title: 'Scan', time: '10:00' }, { id: 'y', date: '2027-02-01' }], timeline: [] };
    expect(wifeAgenda(wife, '2026-12-01', '2026-12-31').map((x) => x.title)).toEqual(['Scan']);
    expect(momentsAgenda([{ id: 'm', emoji: '⭐', text: 'First step', date: '2027-08-01', once: true }], '2026-12-01', '2026-12-31', 'p')).toEqual([]);
  });
  it('collectAgenda tags items with their app and respects the source switches', () => {
    const apps = [
      { id: 'a', name: 'A', accent: 'red', agenda: () => [{ id: '1', date: '2026-12-13', title: 'In' }, { id: '2', date: '2027-01-01', title: 'Out' }] },
      { id: 'b', name: 'B', agenda: () => [{ id: '3', date: '2026-12-12', title: 'Hidden' }] },
      { id: 'c', name: 'C' },
    ];
    const all = collectAgenda(apps, {}, '2026-12-12', '2026-12-14');
    expect(all.map((x) => [x.title, x.app])).toEqual([['Hidden', 'b'], ['In', 'a']]);
    expect(collectAgenda(apps, {}, '2026-12-12', '2026-12-14', { b: false }).map((x) => x.title)).toEqual(['In']);
    expect(Object.keys(agendaByDay(all))).toEqual(['2026-12-12', '2026-12-13']);
  });
});

// ---------- Phase 5: migration ----------
const checklistData = {
  lists: [
    {
      id: 'L1', name: 'Chennai', icon: '🚆', items: [{ id: 'i1', text: 'Charger', qty: null }, { id: 'i2', text: 'Shirts', qty: 3 }],
      run: { id: 'R1', startedAt: Date.UTC(2026, 11, 10), items: [{ id: 'x1', text: 'Charger', qty: null, done: true }, { id: 'x2', text: 'Shirts', qty: 3, done: false, units: [true, false, false] }] },
      history: [{ id: 'H1', startedAt: Date.UTC(2026, 10, 1), finishedAt: Date.UTC(2026, 10, 2, 6), done: 18, total: 20, missed: [{ text: 'Socks', qty: null }, { text: 'Shoe', qty: 2 }] }],
    },
    { id: 'L2', name: 'Groceries', icon: '🛒', plain: true, items: [], run: { id: 'R2', items: [{ id: 'g', text: 'Milk', done: false }] }, history: [] },
  ],
};
const remindersData = {
  reminderIds: [9700000, 9700001],
  items: [
    { id: 'a', emoji: '📱', title: 'Jio', repeat: 'days', every: 28, from: 'done', due: '2026-12-20', before: 1, amount: 299, note: 'Plan 299', history: [{ date: '2026-11-22', due: '2026-11-22', amount: 299 }], finished: null, createdAt: 1 },
    { id: 'b', emoji: '🌐', title: 'WiFi', repeat: 'monthly', every: 30, from: 'due', due: '2026-12-31', dom: 31, before: 3, amount: null, note: '', history: [], finished: null },
    { id: 'c', emoji: '📌', title: 'Passport', repeat: 'once', due: '2026-12-15', before: 0, history: [], finished: null },
    { id: 'd', emoji: '📌', title: 'PAN', repeat: 'once', due: '2026-11-01', before: 0, history: [], finished: '2026-11-03' },
  ],
};

describe('migrate Checklist', () => {
  const s = migrateChecklist(fresh(), checklistData, TODAY);
  it('templates → masters (plain lists dropped)', () => {
    expect(s.masters).toEqual([{ id: 'L1', name: 'Chennai', emoji: '🚆', items: [{ id: 'i1', text: 'Charger', qty: null }, { id: 'i2', text: 'Shirts', qty: 3 }] }]);
    expect(s.items.some((t) => t.title === 'Groceries')).toBe(false);
  });
  it('a run in progress → a task today with its ticks', () => {
    const t = s.items.find((x) => x.id === 'chk-run-R1');
    expect(t).toMatchObject({ title: 'Chennai', emoji: '🚆', due: TODAY, status: 'progress' });
    expect(t.lists[0].items.map((i) => [i.text, i.ticked, i.units])).toEqual([['Charger', true, undefined], ['Shirts', false, [true, false, false]]]);
    expect(listProgress(t.lists)).toEqual({ done: 1, total: 2, all: false });
  });
  it('history → Done tasks with a summary', () => {
    const t = s.items.find((x) => x.id === 'chk-hist-H1');
    expect(t).toMatchObject({ status: 'done', completedAt: new Date(Date.UTC(2026, 10, 2, 6)).toISOString(), summary: { done: 18, total: 20, missed: ['Socks', 'Shoe ×2'] } });
    expect(summaryText(doneEntries([t])[0].summary)).toBe('18/20 · missed: Socks, Shoe ×2');
  });
  it('gives every task its own nid and marks itself done', () => {
    expect(new Set(s.items.map((t) => t.nid)).size).toBe(s.items.length);
    expect(s.migrated.checklist).toBe(true);
    expect(migrateChecklist(s, checklistData, TODAY)).toBe(s);
  });
});

describe('migrate Reminders', () => {
  const s = migrateReminders(fresh(), remindersData);
  const byId = (id) => s.items.find((t) => t.id === `rem-${id}`);
  it('days and monthly → repeating tasks', () => {
    expect(byId('a')).toMatchObject({ title: 'Jio', emoji: '📱', due: '2026-12-20', amount: 299, description: 'Plan 299', status: 'todo', repeat: { kind: 'days', every: 28, from: 'done', remind: '1' } });
    expect(byId('a').history).toEqual([{ date: '2026-11-22', due: '2026-11-22', amount: 299 }]);
    expect(byId('b').repeat).toEqual({ kind: 'monthly', dom: 31, remind: '3' });
  });
  it('open one-time → normal task; finished → Done', () => {
    expect(byId('c')).toMatchObject({ status: 'todo', repeat: null, due: '2026-12-15' });
    expect(byId('d')).toMatchObject({ status: 'done' });
    expect(byId('d').completedAt.slice(0, 10)).toMatch(/^2026-11-0[23]$/);
  });
  it('is idempotent', () => {
    expect(migrateReminders(s, remindersData)).toBe(s);
    expect(migrateReminders({ ...s, migrated: { reminders: false } }, remindersData).items).toHaveLength(4);
  });
});

describe('migrateAll', () => {
  it('converts both, and cancels the old Reminders notification range once', () => {
    const { tasks, cancelIds } = migrateAll(fresh(), { checklist: checklistData, reminders: remindersData }, TODAY);
    expect(tasks.items).toHaveLength(2 + 4);
    expect(tasks.migrated).toEqual({ checklist: true, reminders: true, blood: true });
    expect(cancelIds).toEqual(expect.arrayContaining([9700000, 9700001, 9700039]));
    expect(cancelIds.every((id) => (id >= 9700000 && id < 9800000) || id === 9101 || id === 9102)).toBe(true);
    const again = migrateAll(tasks, { checklist: checklistData, reminders: remindersData }, TODAY);
    expect(again.tasks).toBe(tasks);
    expect(again.cancelIds).toEqual([]);
  });
  it('restore path: an old backup (no tasks key) converts onto fresh Tasks data', () => {
    const restored = fresh(); // restoreBackup fills a missing key with its defaults
    const { tasks } = migrateAll(restored, { checklist: checklistData, reminders: { items: [] } }, TODAY);
    expect(tasks.masters).toHaveLength(1);
    expect(tasks.migrated.reminders).toBe(true);
  });
  it('legacy ids cover ten per item', () => {
    expect(legacyReminderIds({ items: [{}, {}] })).toHaveLength(20);
  });
});

// ---------- labels ----------
import { dueLabel } from '../src/apps/tasks/logic.js';

describe('due labels', () => {
  it('labels due dates', () => {
    expect(dueLabel(TODAY, TODAY)).toBe('Today');
    expect(dueLabel('2026-12-13', TODAY)).toBe('Tomorrow');
    expect(dueLabel('2026-12-11', TODAY)).toBe('Yesterday');
    expect(dueLabel('2026-12-14', TODAY)).toBe('Mon, 14 Dec');
    expect(dueLabel('2027-01-04', TODAY)).toBe('Mon, 4 Jan, 2027');
  });
});

// ---------- Blood (folded into Tasks) ----------
import { migrateBlood, addBloodTask, bloodTask, logDonation, removeDonation, donations, donationStats, hospitalSuggestions, eligibleOn, LEGACY_BLOOD_IDS } from '../src/apps/tasks/blood.js';
import { tasksAttention, tasksUpcoming, overdueLabel } from '../src/apps/tasks/logic.js';
import { remindDays } from '../src/apps/tasks/repeat.js';

describe('blood task', () => {
  const blood = { donations: [
    { id: 'd1', date: '2026-03-01', hospital: 'GH Trichy', voluntary: true, createdAt: 1772000000000 },
    { id: 'd2', date: '2026-09-10', hospital: 'Kauvery', voluntary: false, createdAt: 1789000000000 },
  ] };
  const migrated = () => migrateBlood(fresh(), blood);

  it('moves the donation log into one repeating task, eligible 90 days after the latest', () => {
    const s = migrated();
    expect(s.migrated.blood).toBe(true);
    const t = s.items[0];
    expect(t).toMatchObject({ id: 'blood', kind: 'blood', emoji: '🩸', status: 'todo', due: '2026-12-09', repeat: { kind: 'days', every: 90, from: 'done', remind: '2' } });
    expect(t.history.map((h) => h.date)).toEqual(['2026-09-10', '2026-03-01']);
    expect(donationStats(t)).toEqual({ total: 2, voluntary: 1 });
    expect(hospitalSuggestions(t)).toEqual(['Kauvery', 'GH Trichy']);
    expect(migrateBlood(s, blood)).toBe(s); // once only
    expect(migrateBlood(fresh(), { donations: [] }).items).toEqual([]);
  });

  it('migrateAll cancels the old Blood reminders once', () => {
    const r = migrateAll(fresh(), { blood });
    expect(r.cancelIds).toEqual(expect.arrayContaining(LEGACY_BLOOD_IDS));
    expect(migrateAll(r.tasks, { blood }).cancelIds).toEqual([]);
  });

  it('logging today moves the date on; a past donation never moves it back', () => {
    let s = logDonation(migrated(), 'blood', { date: TODAY, hospital: ' Kauvery ', voluntary: true });
    let t = s.items[0];
    expect(t.due).toBe(eligibleOn(TODAY));
    expect(donations(t)[0]).toMatchObject({ date: TODAY, hospital: 'Kauvery', voluntary: true });
    s = logDonation(s, 'blood', { date: '2025-11-01' });
    t = s.items[0];
    expect(t.due).toBe(eligibleOn(TODAY));
    expect(t.history.at(-1).date).toBe('2025-11-01');
    s = removeDonation(s, 'blood', 0);
    expect(s.items[0].due).toBe('2026-12-09');
  });

  it('keeps every donation (no 24 cap)', () => {
    let s = migrated();
    for (let i = 0; i < 30; i++) s = logDonation(s, 'blood', { date: `2020-01-${String(i + 1).padStart(2, '0')}` });
    expect(s.items[0].history).toHaveLength(32);
    s = markRepeatDone(s, 'blood', TODAY);
    expect(s.items[0].history).toHaveLength(33);
  });

  it('reminds 2 days before and on the day, then nudges', () => {
    const t = migrated().items[0];
    expect(remindDays(t.repeat)).toBe(2);
    const n = taskNotifications([t]);
    expect(n[0]).toMatchObject({ id: notifId(t.nid, 0), title: 'Blood donation in 2 days' });
    expect(n[0].at.getDate()).toBe(7);
    expect(n[1]).toMatchObject({ id: notifId(t.nid, 1), title: "You're eligible to donate today" });
    expect(n[1].at.getDate()).toBe(9);
    expect(n[1].body).toContain('Kauvery');
    expect(n).toHaveLength(9);
  });

  it('home: "Eligible to donate" instead of an overdue task; coming up names it', () => {
    const s = migrated();
    expect(tasksAttention(s, TODAY)).toEqual([expect.objectContaining({ id: 'tasks-blood', severity: 'soon', title: 'Eligible to donate' })]);
    expect(tasksAttention(s, '2026-12-01')).toEqual([]);
    expect(tasksUpcoming(s, '2026-12-01')[0]).toMatchObject({ date: '2026-12-09', title: 'Eligible to donate blood' });
    expect(overdueLabel(s.items[0])).toBe('Eligible since Wed');
  });

  it('the Done tab shows each donation with its hospital', () => {
    const e = doneEntries(migrated().items);
    expect(e[0]).toMatchObject({ day: '2026-09-10', occurrence: true, note: 'Kauvery' });
    expect(e[1].note).toBe('GH Trichy · Voluntary');
  });

  it('settings add the card once (eligible today) and it is removed like any task', () => {
    let s = addBloodTask(fresh(), TODAY);
    expect(bloodTask(s)).toMatchObject({ id: 'blood', kind: 'blood', due: TODAY, history: [], repeat: { every: 90, remind: '2' } });
    expect(addBloodTask(s, TODAY)).toBe(s);
    s = logDonation(s, 'blood', { date: TODAY });
    expect(bloodTask(s).due).toBe(eligibleOn(TODAY));
    expect(bloodTask(deleteTask(s, 'blood'))).toBeNull();
  });
  it('kind blood only sticks to a repeating task', () => {
    const s = addTask(fresh(), { title: 'Donate blood', kind: 'blood', due: TODAY, repeat: { kind: 'days', every: 90, from: 'done', remind: '2' } });
    expect(s.items[0].kind).toBe('blood');
    expect(addTask(fresh(), { title: 'X', kind: 'blood', due: TODAY }).items[0].kind).toBeUndefined();
  });
});

describe('a checklist made in the task (not from a master)', () => {
  it('starts empty with no master, takes items and ticks like any block', () => {
    const b = newBlock();
    expect(b).toMatchObject({ name: 'Checklist', emoji: '✅', items: [] });
    expect(b.masterId).toBeUndefined();
    let lists = addBlockItem([b], b.id, { text: 'Passport' });
    lists = addBlockItem(lists, b.id, { text: 'Shirts', qty: 2 });
    lists = toggleItem(lists, b.id, lists[0].items[0].id);
    expect(listProgress(lists)).toEqual({ done: 1, total: 2, all: false });
    expect(missedItems(lists)).toEqual(['Shirts ×2']);
  });
});

describe('the note box checklist (type, Enter, next)', () => {
  const master = blockFromMaster({ id: 'm1', name: 'Trip', emoji: '🧳', items: [{ id: 'a', text: 'Socks', qty: null }] });
  it('the first item makes the task\'s own list; later ones join it', () => {
    let lists = addOwnItem([master], 'Milk');
    lists = addOwnItem(lists, '  Bread ');
    expect(lists).toHaveLength(2);
    expect(ownBlock(lists).items.map((i) => i.text)).toEqual(['Milk', 'Bread']);
    expect(ownBlock(lists).masterId).toBeUndefined();
  });
  it('ignores blanks and the same item twice', () => {
    const lists = addOwnItem([], 'Milk');
    expect(addOwnItem(lists, '   ')).toBe(lists);
    expect(addOwnItem(lists, 'milk')).toBe(lists);
  });
  it('removing the last item removes the list; master blocks stay', () => {
    let lists = addOwnItem([master], 'Milk');
    lists = addOwnItem(lists, 'Bread');
    lists = removeOwnItem(lists, ownBlock(lists).items[0].id);
    expect(ownBlock(lists).items.map((i) => i.text)).toEqual(['Bread']);
    lists = removeOwnItem(lists, ownBlock(lists).items[0].id);
    expect(ownBlock(lists)).toBeNull();
    expect(lists).toEqual([master]);
  });
});
