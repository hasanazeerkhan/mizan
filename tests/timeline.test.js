import { describe, it, expect } from 'vitest';
import {
  nextOccurrence, upcoming, byYear, saveEntry, deleteEntry, timelineNotifications, timelineUpcoming, ID_BASE, isOnce, categoryLabel, comingUp,
} from '../src/apps/timeline/logic.js';

const e = (id, date, extra = {}) => ({ id, date, title: id, category: 'birth', notes: '', remind: false, ...extra });

describe('timeline dates', () => {
  it('past dates come round every year with the year count', () => {
    expect(nextOccurrence('1974-12-05', '2026-11-27')).toEqual({ on: '2026-12-05', years: 52, daysLeft: 8 });
    expect(nextOccurrence('2021-02-10', '2026-11-27')).toEqual({ on: '2027-02-10', years: 6, daysLeft: 75 });
  });
  it('today counts as upcoming', () => {
    expect(nextOccurrence('2020-11-27', '2026-11-27')).toMatchObject({ on: '2026-11-27', years: 6, daysLeft: 0 });
  });
  it('future dates are one-off until they happen', () => {
    expect(nextOccurrence('2027-01-15', '2026-11-27')).toEqual({ on: '2027-01-15', years: 0, daysLeft: 49 });
  });
  it('29 Feb falls on 28 Feb in other years', () => {
    expect(nextOccurrence('2024-02-29', '2026-11-27').on).toBe('2027-02-28');
    expect(nextOccurrence('2024-02-29', '2027-11-27').on).toBe('2028-02-29');
  });
  it('upcoming is soonest first', () => {
    const list = upcoming([e('a', '2000-03-01'), e('b', '1990-12-01'), e('c', '2026-11-28')], '2026-11-27');
    expect(list.map((x) => x.entry.id)).toEqual(['c', 'b', 'a']);
  });
  it('groups by year, newest first', () => {
    const g = byYear([e('a', '2024-05-01'), e('b', '2026-01-01'), e('c', '2024-09-01')]);
    expect(g.map((x) => [x.year, x.entries.map((y) => y.id)])).toEqual([['2026', ['b']], ['2024', ['c', 'a']]]);
  });
});

describe('one-time events', () => {
  it('one-time dates do not come round again', () => {
    expect(nextOccurrence('2024-05-12', '2026-11-27', true)).toBe(null);
    expect(nextOccurrence('2026-12-12', '2026-11-27', true)).toMatchObject({ on: '2026-12-12', daysLeft: 15 });
    const list = upcoming([e('trip', '2025-12-01', { once: true }), e('bday', '2000-12-01')], '2026-11-27');
    expect(list.map((x) => x.entry.id)).toEqual(['bday']);
  });
  it('Upcoming is always one-time and reads as Event once passed', () => {
    const s = saveEntry({ entries: [] }, { category: 'upcoming', date: '2026-12-12', title: 'Cousin wedding', once: false });
    expect(isOnce(s.entries[0])).toBe(true);
    expect(categoryLabel(s.entries[0], '2026-11-27')).toBe('Upcoming');
    expect(categoryLabel(s.entries[0], '2026-12-13')).toBe('Event');
  });
  it('no reminders for a one-time date that has passed', () => {
    expect(timelineNotifications([e('old', '2025-12-01', { once: true, remind: true })], '2026-11-27')).toEqual([]);
  });
});

describe('timeline entries', () => {
  it('adds, edits and deletes', () => {
    let s = saveEntry({ entries: [] }, { category: 'milestone', date: '2025-06-01', title: ' First job ', notes: ' TCS ', remind: true });
    const id = s.entries[0].id;
    expect(s.entries[0]).toMatchObject({ title: 'First job', notes: 'TCS', remind: true });
    s = saveEntry(s, { ...s.entries[0], title: 'First job!' });
    expect(s.entries).toHaveLength(1);
    expect(s.entries[0].title).toBe('First job!');
    expect(deleteEntry(s, id).entries).toHaveLength(0);
  });
});

describe('timeline reminders', () => {
  it('day before and on the day at 9 am, only for bell entries', () => {
    const n = timelineNotifications([e('Dad', '1974-12-05', { remind: true }), e('Quiet', '1980-12-01')], '2026-11-27');
    expect(n).toHaveLength(2);
    expect(n[0]).toMatchObject({ id: ID_BASE, title: 'Tomorrow: Dad' });
    expect(n[0].at).toEqual(new Date(2026, 11, 4, 9));
    expect(n[1]).toMatchObject({ id: ID_BASE + 1, title: 'Today: Dad', body: 'Birth · 52 years today' });
    expect(n[1].at).toEqual(new Date(2026, 11, 5, 9));
  });
});

describe('timeline on home', () => {
  it('lists the next dates without emoji', () => {
    expect(timelineUpcoming({ entries: [] })).toEqual([]);
    const list = timelineUpcoming({ entries: [e('Wedding', '2021-12-07', { category: 'anniversary' }), e('X', '2000-05-01')] }, '2026-11-27');
    expect(list[0]).toMatchObject({ date: '2026-12-07', title: 'Wedding', subtitle: 'Marriage · 5 years · In 10 days' });
    expect(list).toHaveLength(2);
  });
});

describe('coming up strip', () => {
  it('lists the next dates within 90 days, soonest first, max 5', () => {
    const list = comingUp([e('far', '2000-06-01'), e('a', '1990-12-01'), e('b', '2026-11-28'), e('old', '2025-01-01', { once: true })], '2026-11-27');
    expect(list.map((x) => x.entry.id)).toEqual(['b', 'a']);
  });
  it('falls back to the single next date', () => {
    expect(comingUp([e('far', '2000-06-01'), e('farther', '2000-08-01')], '2026-11-27').map((x) => x.entry.id)).toEqual(['far']);
    expect(comingUp([e('old', '2025-01-01', { once: true })], '2026-11-27')).toEqual([]);
  });
});
