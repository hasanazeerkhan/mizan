import { describe, it, expect } from 'vitest';
import {
  wfoAttention, wfoUpcoming, wfoAgenda, emptyWfo, setPlan, monthStats, officeRuns, journeysToBook, bookingReminders,
  bookingOpensOn, upsertTrain, monthDates, shiftMonth, reminderId, officeDays,
} from '../src/apps/wfo/logic.js';

const plan = (data, dates, kind = 'office') => dates.reduce((d, iso) => setPlan(d, iso, kind), data);

describe('month helpers', () => {
  it('lists days and moves between months', () => {
    expect(monthDates('2027-02')).toHaveLength(28);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
});

describe('monthStats (target always 12)', () => {
  // January 2027: 21 weekdays (Fri 1st … Fri 29th)
  const today = '2027-01-01';
  it('counts WFO days, leaves and free weekdays', () => {
    let d = plan(emptyWfo(), ['2027-01-04', '2027-01-05', '2027-01-06']);
    d = plan(d, ['2027-01-14', '2027-01-15'], 'leave');
    const s = monthStats(d, '2027-01', today);
    expect(s).toMatchObject({ target: 12, planned: 3, leaves: 2, toPlan: 9, reachable: true, onTrack: false });
    expect(s.free).toBe(21 - 3 - 2);
  });
  it('leaves do not lower the target', () => {
    const d = plan(emptyWfo(), ['2027-01-11', '2027-01-12', '2027-01-13'], 'leave');
    expect(monthStats(d, '2027-01', today).target).toBe(12);
  });
  it('flags when 12 can no longer be reached', () => {
    const d = plan(emptyWfo(), ['2027-01-27']);
    expect(monthStats(d, '2027-01', '2027-01-25').reachable).toBe(false); // Mon 25 → 5 weekdays left
  });
  it('WFH clears a day; WFO and Leave set it', () => {
    let d = setPlan(emptyWfo(), '2027-01-04', 'office');
    expect(d.days['2027-01-04']).toEqual({ plan: 'office' });
    d = setPlan(d, '2027-01-04', 'leave');
    expect(d.days['2027-01-04']).toEqual({ plan: 'leave' });
    expect(setPlan(d, '2027-01-04', null).days['2027-01-04']).toBeUndefined();
  });
});

describe('booking reminders', () => {
  it('booking opens 60 days before the journey', () => {
    expect(bookingOpensOn('2027-03-01')).toBe('2026-12-31');
  });
  it('groups consecutive office days into trips', () => {
    const d = plan(emptyWfo(), ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-08']);
    expect(officeRuns(d)).toEqual([{ start: '2027-03-01', end: '2027-03-03' }, { start: '2027-03-08', end: '2027-03-08' }]);
  });
  it('needs an onward and a return ticket per trip; a train the night before counts', () => {
    let d = plan(emptyWfo(), ['2027-03-01', '2027-03-02', '2027-03-03']);
    expect(journeysToBook(d).map((j) => [j.journey, j.kind])).toEqual([['2027-03-01', 'onward'], ['2027-03-03', 'return']]);
    d = upsertTrain(d, { id: 'a', date: '2027-02-28', status: 'CNF' }); // Sunday night train
    expect(journeysToBook(d).map((j) => j.kind)).toEqual(['return']);
      });
  it('a single office day is one reminder', () => {
    const d = plan(emptyWfo(), ['2027-03-08']);
    expect(journeysToBook(d)).toHaveLength(1);
    expect(journeysToBook(d)[0].kind).toBe('both');
  });
  it('schedules 8 am on the opening day, only in the future, and can be turned off', () => {
    const d = plan(emptyWfo(), ['2027-03-01', '2027-03-02']);
    const r = bookingReminders(d, new Date('2026-11-26T10:00:00'));
    expect(r).toHaveLength(2);
    expect(r[0].id).toBe(reminderId('2027-03-01'));
    // onward: 60 days before the night-before train (Sun 28 Feb) = 30 Dec
    expect([r[0].at.getFullYear(), r[0].at.getMonth(), r[0].at.getDate(), r[0].at.getHours(), r[0].at.getMinutes()]).toEqual([2026, 11, 30, 8, 0]);
    expect(bookingReminders(d, new Date('2027-01-05T10:00:00'))).toEqual([]);
    expect(bookingReminders({ ...d, bookingReminders: false })).toEqual([]);
  });
});

describe('wfo on home', () => {
  const base = { target: 12, workDays: [1, 2, 3, 4, 5], days: {}, trains: [] };
  it('booking is coming up until its window opens, then needs attention', () => {
    expect(wfoAttention(base, '2026-11-29')).toEqual([]);
    expect(wfoUpcoming(base, '2026-11-29')).toEqual([]);
    // Office Tue 2 Feb 2027: onward (night before, Mon 1 Feb) opens 3 Dec.
    const d = { ...base, days: { '2027-02-02': { plan: 'office' } } };
    expect(wfoAttention(d, '2026-11-29')).toEqual([]);
    expect(wfoUpcoming(d, '2026-11-29')[0]).toMatchObject({ date: '2026-12-03', title: 'IRCTC booking opens, 8 am', subtitle: 'Day trip (both ways) · Tue, 2 Feb' });
    expect(wfoUpcoming(d, '2026-12-03')).toEqual([]);
    expect(wfoAttention(d, '2026-12-03')[0]).toMatchObject({ severity: 'soon', title: 'Book 2 train tickets', subtitle: 'Day trip (both ways) · Tue, 2 Feb', actionLabel: 'Book' });
  });
  it('names the soonest journey to book; the next opening still shows in Coming up', () => {
    // Tue 2 Feb opens 3 Dec (bookable on 5 Dec); Tue 9 Feb opens 10 Dec.
    const d = { ...base, days: { '2027-02-02': { plan: 'office' }, '2027-02-09': { plan: 'office' } } };
    const [row] = wfoAttention(d, '2026-12-05');
    expect(row.title).toBe('Book 2 train tickets');
    expect(row.subtitle).toBe('Day trip (both ways) · Tue, 2 Feb');
    expect(wfoUpcoming(d, '2026-12-05')[0]).toMatchObject({ date: '2026-12-10', subtitle: 'Day trip (both ways) · Tue, 9 Feb' });
  });
  it('agenda names the journey each booking is for: on its opening day, then today while open', () => {
    const d = { ...base, days: { '2027-02-02': { plan: 'office' }, '2027-02-09': { plan: 'office' } } };
    const rows = wfoAgenda(d, '2026-12-05', '2026-12-18', '2026-12-05').filter((r) => r.id.startsWith('wfo-book') || r.id.startsWith('wfo-opens'));
    expect(rows.map((r) => [r.date, r.title, r.subtitle])).toEqual([
      ['2026-12-05', 'Book day-trip tickets · Tue, 2 Feb', 'Booking open'],
      ['2026-12-10', 'Book day-trip tickets · Tue, 9 Feb', 'Booking opens'],
    ]);
    expect(rows.map((r) => r.time)).toEqual([undefined, '08:00']);
    // on its opening day it is the 8 am row
    const day = wfoAgenda(d, '2026-12-10', '2026-12-10', '2026-12-10').filter((r) => r.id.startsWith('wfo-book'));
    expect(day.find((r) => r.title.includes('9 Feb'))).toMatchObject({ subtitle: 'Booking opens', time: '08:00' });
    // a range without today has no 'open' rows
    expect(wfoAgenda(d, '2026-12-06', '2026-12-18', '2026-12-05').some((r) => r.id.startsWith('wfo-book'))).toBe(false);
  });
  it('agenda leaves out confirmed journeys; waiting list and not booked stay', () => {
    let d = { ...base, days: { '2026-12-15': { plan: 'office' }, '2026-12-16': { plan: 'office' } } };
    d = upsertTrain(d, { id: 'a', date: '2026-12-15', kind: 'onward', status: 'CNF' });
    d = upsertTrain(d, { id: 'b', date: '2026-12-16', kind: 'return', status: 'WL' });
    const trains = wfoAgenda(d, '2026-12-13', '2026-12-20', '2026-12-13').filter((r) => r.title.startsWith('Train'));
    expect(trains.map((r) => [r.date, r.title, r.subtitle])).toEqual([['2026-12-16', 'Train home', 'Waiting list']]);
  });
  it('officeDays lists WFO days in range only', () => {
    const d = { ...base, days: { '2026-12-14': { plan: 'office' }, '2026-12-15': { plan: 'leave' }, '2026-12-30': { plan: 'office' } } };
    expect([...officeDays(d, '2026-12-13', '2026-12-20')]).toEqual(['2026-12-14']);
    expect(officeDays(undefined, '2026-12-13', '2026-12-20').size).toBe(0);
  });
  it('a "To home" ticket covers only the way home', () => {
    let d = { ...base, days: { '2027-02-02': { plan: 'office' } } };
    d = upsertTrain(d, { id: 'r', date: '2027-02-02', kind: 'return', status: 'CNF' });
    const [row] = wfoAttention(d, '2026-12-05');
    expect(row.title).toBe('Book 1 train ticket');
    expect(row.subtitle).toBe('To office · Tue, 2 Feb');
    d = upsertTrain(d, { id: 'o', date: '2027-02-02', kind: 'onward', status: 'WL' });
    expect(wfoAttention(d, '2026-12-05')).toEqual([]);
  });
  it('turns red when the journey is 3 days away or less', () => {
    const d = { ...base, days: { '2026-12-08': { plan: 'office' } } };
    expect(wfoAttention(d, '2026-12-05')[0].severity).toBe('critical');
  });
});
