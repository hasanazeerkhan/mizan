import { describe, it, expect } from 'vitest';
import {
  addTask, updateTask, setStatus, deleteTask, isOverdue, sortDay, tasksForDay, monthCounts, monthSummary, monthGrid,
  shiftMonth, badge, doneStats, doneGroups, weekStart, overdueLabel, timeLabel, activityText, taskNotifications,
  tasksAttention, tasksUpcoming, notifId, ID_BASE,
} from '../src/apps/tasks/logic.js';

const TODAY = '2026-12-12'; // Saturday
const empty = () => ({ items: [], nextNid: 1 });
const at = (iso) => new Date(iso);
const task = (extra = {}) => ({
  id: extra.id || Math.random().toString(36).slice(2), nid: 1, title: 'T', status: 'todo', due: TODAY, time: null, amount: null,
  createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', completedAt: null, activity: [], ...extra,
});

describe('addTask', () => {
  it('adds a To do task due today with a created entry and a fresh nid', () => {
    const s = addTask(empty(), { title: '  Pay rent ', due: TODAY }, at('2026-12-12T04:00:00Z'));
    expect(s.items).toHaveLength(1);
    const t = s.items[0];
    expect(t).toMatchObject({ title: 'Pay rent', status: 'todo', due: TODAY, nid: 1, time: null, amount: null, completedAt: null });
    expect(t.activity).toEqual([{ type: 'created', at: '2026-12-12T04:00:00.000Z', to: 'todo' }]);
    expect(s.nextNid).toBe(2);
    expect(addTask(s, { title: 'B' }).items[1].nid).toBe(2);
  });
  it('ignores an empty title', () => {
    const s = empty();
    expect(addTask(s, { title: '   ' })).toBe(s);
  });
  it('keeps time and amount, and a Done task gets completedAt', () => {
    const t = addTask(empty(), { title: 'X', time: '09:30', amount: '301', status: 'done' }, at('2026-12-12T04:00:00Z')).items[0];
    expect(t).toMatchObject({ time: '09:30', amount: 301, status: 'done', completedAt: '2026-12-12T04:00:00.000Z' });
  });
});

describe('setStatus / updateTask / deleteTask', () => {
  it('logs status changes; Done sets completedAt and leaving Done clears it', () => {
    let s = { items: [task({ id: 'a' })] };
    s = setStatus(s, 'a', 'progress', at('2026-12-12T05:00:00Z'));
    s = setStatus(s, 'a', 'done', at('2026-12-12T06:00:00Z'));
    expect(s.items[0].completedAt).toBe('2026-12-12T06:00:00.000Z');
    s = setStatus(s, 'a', 'todo', at('2026-12-12T07:00:00Z'));
    expect(s.items[0].completedAt).toBeNull();
    expect(s.items[0].activity.map((a) => `${a.from}>${a.to}`)).toEqual(['todo>progress', 'progress>done', 'done>todo']);
  });
  it('same status is a no-op', () => {
    const s = { items: [task({ id: 'a' })] };
    expect(setStatus(s, 'a', 'todo').items[0]).toBe(s.items[0]);
  });
  it('logs rescheduled and edited separately, nothing when unchanged', () => {
    const s = { items: [task({ id: 'a' })] };
    expect(updateTask(s, 'a', { title: 'T' }).items[0]).toBe(s.items[0]);
    const moved = updateTask(s, 'a', { due: '2026-12-20', title: 'New' }).items[0];
    expect(moved.due).toBe('2026-12-20');
    expect(moved.activity.map((a) => a.type)).toEqual(['rescheduled', 'edited']);
  });
  it('refuses an empty title on edit', () => {
    const s = { items: [task({ id: 'a' })] };
    expect(updateTask(s, 'a', { title: ' ' }).items[0].title).toBe('T');
  });
  it('deletes', () => {
    expect(deleteTask({ items: [task({ id: 'a' }), task({ id: 'b' })] }, 'a').items.map((t) => t.id)).toEqual(['b']);
  });
});

describe('overdue and day lists', () => {
  const items = [
    task({ id: 'old', due: '2026-12-09' }),
    task({ id: 'older', due: '2026-12-08' }),
    task({ id: 'doneOld', due: '2026-12-08', status: 'done', completedAt: '2026-12-08T10:00:00Z' }),
    task({ id: 'notime', createdAt: '2026-12-02T00:00:00Z' }),
    task({ id: 'late', time: '18:00' }),
    task({ id: 'early', time: '08:00' }),
    task({ id: 'done', status: 'done', completedAt: '2026-12-12T03:00:00Z' }),
    task({ id: 'tomorrow', due: '2026-12-13' }),
  ];
  it('overdue = not done and due before today', () => {
    expect(isOverdue(items[0], TODAY)).toBe(true);
    expect(isOverdue(items[2], TODAY)).toBe(false);
    expect(isOverdue(items[3], TODAY)).toBe(false);
  });
  it('today lists overdue (oldest first) → timed → untimed → done', () => {
    expect(tasksForDay(items, TODAY, TODAY).map((t) => t.id)).toEqual(['older', 'old', 'early', 'late', 'notime', 'done']);
  });
  it('other days list only their own tasks', () => {
    expect(tasksForDay(items, '2026-12-13', TODAY).map((t) => t.id)).toEqual(['tomorrow']);
    expect(tasksForDay(items, '2026-12-08', TODAY).map((t) => t.id)).toEqual(['older', 'doneOld']);
  });
  it('overdue tag uses the weekday of the original due date', () => {
    expect(overdueLabel(items[0])).toBe('Overdue · Wed');
  });
  it('sortDay keeps creation order for untimed tasks', () => {
    const a = task({ id: 'a', createdAt: '2026-12-05T00:00:00Z' });
    const b = task({ id: 'b', createdAt: '2026-12-03T00:00:00Z' });
    expect(sortDay([a, b], TODAY).map((t) => t.id)).toEqual(['b', 'a']);
  });
});

describe('month view', () => {
  const items = [task({ due: '2026-12-01' }), task({ due: '2026-12-01', status: 'done' }), task({ due: '2026-12-20' }), task({ due: '2027-01-02' })];
  it('counts tasks per date in the month (all statuses)', () => {
    expect(monthCounts(items, '2026-12')).toEqual({ '2026-12-01': 2, '2026-12-20': 1 });
    expect(monthSummary(items, '2026-12')).toEqual({ total: 3, done: 1 });
  });
  it('grid covers whole Sun–Sat weeks', () => {
    const g = monthGrid('2026-12'); // 1 Dec 2026 is a Tuesday, 31 Dec a Thursday
    expect(g.length % 7).toBe(0);
    expect(g[0]).toEqual({ date: '2026-11-29', inMonth: false });
    expect(g[2]).toEqual({ date: '2026-12-01', inMonth: true });
    expect(g[g.length - 1]).toEqual({ date: '2027-01-02', inMonth: false });
  });
  it('moves across years and caps badges', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(badge(100)).toBe('99+');
    expect(badge(7)).toBe('7');
  });
});

describe('Done tab', () => {
  const local = (y, m, d, h = 12) => new Date(y, m - 1, d, h).toISOString();
  const items = [
    task({ id: 'a', status: 'done', completedAt: local(2026, 12, 12, 9) }),
    task({ id: 'b', status: 'done', completedAt: local(2026, 12, 12, 15) }),
    task({ id: 'c', status: 'done', completedAt: local(2026, 12, 7) }), // Monday
    task({ id: 'd', status: 'done', completedAt: local(2026, 12, 6) }), // Sunday, last week
    task({ id: 'e', status: 'progress' }),
  ];
  it('weeks start on Monday', () => {
    expect(weekStart(TODAY)).toBe('2026-12-07');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
  });
  it('stats: today, this week, in progress', () => {
    expect(doneStats(items, TODAY)).toEqual({ today: 2, week: 3, progress: 1 });
  });
  it('groups by completion day, newest first', () => {
    const g = doneGroups(items);
    expect(g.map((x) => x.day)).toEqual(['2026-12-12', '2026-12-07', '2026-12-06']);
    expect(g[0].entries.map((e) => e.task.id)).toEqual(['b', 'a']);
    expect(doneGroups(items, '2026-12-07').map((x) => x.day)).toEqual(['2026-12-12', '2026-12-07']);
  });
});

describe('labels', () => {
  it('formats times and activity', () => {
    expect(timeLabel('09:05')).toBe('9:05 am');
    expect(timeLabel('00:30')).toBe('12:30 am');
    expect(timeLabel('13:00')).toBe('1:00 pm');
    expect(activityText({ type: 'status', to: 'progress' })).toBe('Moved to In progress');
    expect(activityText({ type: 'created', to: 'todo' })).toBe('Created');
  });
});

describe('notifications', () => {
  it('one per undone timed task at due + time, in the Tasks range', () => {
    const n = taskNotifications([
      task({ id: 'a', nid: 3, time: '10:15', title: 'Call bank' }),
      task({ id: 'b', nid: 4 }),
      task({ id: 'c', nid: 5, time: '10:15', status: 'done' }),
    ]);
    expect(n).toHaveLength(1);
    expect(n[0].id).toBe(ID_BASE + 30);
    expect(n[0].id).toBe(notifId(3));
    expect(n[0].at).toEqual(new Date(2026, 11, 12, 10, 15));
    expect(n[0].extra).toEqual({ app: 'tasks', taskId: 'a' });
  });
  it('ten slots per task keep ids apart', () => {
    expect(notifId(1, 9)).toBeLessThan(notifId(2, 0));
  });
});

describe('home providers', () => {
  const items = [
    task({ id: 'o1', title: 'Old', due: '2026-12-10' }),
    task({ id: 'o2', title: 'Older', due: '2026-12-09' }),
    task({ id: 't1', title: 'Today one' }),
    task({ id: 't2', title: 'Today done', status: 'done' }),
    task({ id: 'f1', title: 'Later', due: '2026-12-20', amount: 301 }),
    task({ id: 'f2', title: 'Soon', due: '2026-12-14', time: '09:00' }),
  ];
  it('attention: overdue is critical, due today is soon', () => {
    expect(tasksAttention({ items }, TODAY)).toEqual([
      { id: 'tasks-overdue', severity: 'critical', title: '2 tasks overdue', subtitle: 'Older +1', actionLabel: 'Open' },
      { id: 'tasks-today', severity: 'soon', title: '1 task due today', subtitle: 'Today one', actionLabel: 'Open' },
    ]);
    expect(tasksAttention({ items: [] }, TODAY)).toEqual([]);
  });
  it('upcoming: next undone tasks after today, soonest first', () => {
    expect(tasksUpcoming({ items }, TODAY)).toEqual([
      { id: 'task-f2', date: '2026-12-14', title: 'Soon', subtitle: '9:00 am' },
      { id: 'task-f1', date: '2026-12-20', title: 'Later', subtitle: '₹301' },
    ]);
  });
});
