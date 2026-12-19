import { describe, it, expect } from 'vitest';
import {
  emptyWfo, setPlan, planRange, workdaysIn, upsertTrain, followUpReminders, overdueDigests,
  planningReminders, wfoNotifications, followUpId, reminderId, planningMonth, bookingPlan, monthStats, monthTrips,
} from '../src/apps/wfo/logic.js';

const plan = (data, dates, kind = 'office') => dates.reduce((d, iso) => setPlan(d, iso, kind), data);
const mdh = (d) => [d.getMonth() + 1, d.getDate(), d.getHours()];

describe('planning a range', () => {
  it('sets every weekday between two dates, either order, skipping weekends', () => {
    // Thu 7 Jan 2027 → Tue 12 Jan 2027
    expect(workdaysIn(emptyWfo(), '2027-01-12', '2027-01-07')).toEqual(['2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12']);
    const d = planRange(emptyWfo(), '2027-01-07', '2027-01-12', 'office');
    expect(Object.keys(d.days)).toHaveLength(4);
    expect(d.days['2027-01-09']).toBeUndefined();
  });
  it('WFH over a range clears it', () => {
    const d = planRange(planRange(emptyWfo(), '2027-01-04', '2027-01-08', 'leave'), '2027-01-05', '2027-01-06', null);
    expect(Object.keys(d.days).sort()).toEqual(['2027-01-04', '2027-01-07', '2027-01-08']);
  });
});

describe('booking follow-ups', () => {
  // Trip Mon 1 – Tue 2 Mar 2027: booking opens 30 Dec (onward, counting the
  // Sunday-night train) and 1 Jan (return on the Tuesday).
  const d = plan(emptyWfo(), ['2027-03-01', '2027-03-02']);
  it('asks "did you book?" at 8 pm on the opening day and the day after', () => {
    const f = followUpReminders(d, new Date('2026-11-26T10:00:00'));
    expect(f).toHaveLength(4);
    expect(f[0].id).toBe(followUpId('2027-03-01', 1));
    expect(mdh(f[0].at)).toEqual([12, 30, 20]);
    expect(mdh(f[1].at)).toEqual([12, 31, 20]);
    expect(mdh(f[2].at)).toEqual([1, 1, 20]);
    expect(new Set(f.map((n) => n.id)).size).toBe(4);
  });
  it('ids never clash with opening-day reminders and fit in a 32-bit int', () => {
    const id = followUpId('2099-12-31', 2);
    expect(id).not.toBe(reminderId('2099-12-31'));
    expect(id).toBeLessThan(2 ** 31);
  });
  it('a booked ticket stops the reminders', () => {
    const booked = upsertTrain(upsertTrain(d, { id: 'a', date: '2027-03-01', status: 'WL' }), { id: 'b', date: '2027-03-02', status: 'CNF' });
    expect(wfoNotifications({ ...booked, planReminders: false }, new Date('2026-11-26T10:00:00'))).toEqual([]);
  });
  it('after the follow-ups, one evening digest a day lists what is still unbooked', () => {
    const g = overdueDigests(d, new Date('2027-01-10T09:00:00'));
    expect(g).toHaveLength(3);
    expect(g[0].title).toBe('2 trains still to book');
    expect(mdh(g[0].at)).toEqual([1, 10, 20]);
  });
});

describe('planning nudges (60 days ahead)', () => {
  it('nudges every 3 days at 9 am while the month 60 days out is short of target', () => {
    // 27 Nov 2026 + 60 = 26 Jan 2027
    const n = planningReminders(emptyWfo(), new Date('2026-11-27T08:00:00'));
    expect(n.length).toBeGreaterThan(0);
    expect(n[0].title).toBe('Plan your January WFO days');
    expect(mdh(n[0].at)).toEqual([11, 27, 9]);
    expect(mdh(n[1].at)).toEqual([11, 30, 9]);
    expect(planningMonth(emptyWfo(), '2026-11-27').ym).toBe('2027-01');
  });
  it('stops once that month has 12 WFO days', () => {
    const jan = planRange(emptyWfo(), '2027-01-04', '2027-01-19', 'office'); // 12 weekdays
    const n = planningReminders(jan, new Date('2026-11-27T08:00:00'));
    expect(n.every((x) => x.month !== '2027-01')).toBe(true);
  });
  it('can be turned off', () => {
    expect(planningReminders({ ...emptyWfo(), planReminders: false })).toEqual([]);
  });
});

describe('booking open now vs opens soon', () => {
  const d = plan(emptyWfo(), ['2027-03-01', '2027-03-02']);
  it('splits unbooked journeys by whether the IRCTC window has opened', () => {
    const a = bookingPlan(d, '2026-12-30'); // onward window open, return not yet
    expect(a.open.map((j) => j.kind)).toEqual(['onward']);
    expect(a.soon.map((j) => [j.kind, j.opens])).toEqual([['return', '2027-01-01']]);
    expect(bookingPlan(d, '2027-01-01').open).toHaveLength(2);
  });
  it('logging a ticket removes it from the list', () => {
    const booked = upsertTrain(d, { id: 'x', date: '2027-02-28', status: 'CNF' });
    expect(bookingPlan(booked, '2027-01-01').open.map((j) => j.kind)).toEqual(['return']);
  });
});

describe('working-day split', () => {
  it('counts weekdays as WFO / WFH / Leave / Holiday', () => {
    let d = planRange(emptyWfo(), '2027-01-04', '2027-01-08', 'office');
    d = setPlan(d, '2027-01-11', 'leave');
    d = setPlan(d, '2027-01-26', 'holiday');
    const s = monthStats(d, '2027-01', '2027-01-01');
    expect(s).toMatchObject({ workdays: 21, planned: 5, leaves: 1, holidays: 1, wfh: 14 });
  });
});

describe('one-day trip needs two tickets', () => {
  const d = plan(emptyWfo(), ['2027-03-10']); // Wed
  const kinds = (x) => bookingPlan(x, '2027-01-20').open.map((j) => j.kind);
  it('one ticket that day still leaves the other direction', () => {
    expect(kinds(d)).toEqual(['both']);
    const one = upsertTrain(d, { id: 'a', date: '2027-03-10', status: 'CNF' });
    expect(kinds(one)).toEqual(['return']);
    const two = upsertTrain(one, { id: 'b', date: '2027-03-10', status: 'WL' });
    expect(kinds(two)).toEqual([]);
  });
  it('night-before train plus a same-day return is complete', () => {
    let x = upsertTrain(d, { id: 'a', date: '2027-03-09', status: 'CNF' });
    expect(kinds(x)).toEqual(['return']);
    x = upsertTrain(x, { id: 'b', date: '2027-03-10', status: 'CNF' });
    expect(kinds(x)).toEqual([]);
  });
});

describe('trips listed per month', () => {
  it('date first, one row per direction, opens date until IRCTC opens', async () => {
    const { monthJourneys } = await import('../src/apps/wfo/logic.js');
    let d = plan(emptyWfo(), ['2027-01-12', '2027-01-13', '2027-01-20']);
    d = upsertTrain(d, { id: 'a', date: '2027-01-12', kind: 'onward', status: 'WL' });
    const rows = monthJourneys(d, '2027-01', '2026-11-20');
    expect(rows.map((r) => [r.date, r.dir, r.ticket?.status || null])).toEqual([
      ['2027-01-12', 'onward', 'WL'],
      ['2027-01-13', 'return', null],
      ['2027-01-20', 'onward', null],
      ['2027-01-20', 'return', null],
    ]);
    expect(rows[1]).toMatchObject({ opens: '2026-11-14', open: true });
    expect(rows[2]).toMatchObject({ opens: '2026-11-20', open: true });
    expect(rows[3]).toMatchObject({ opens: '2026-11-21', open: false });
  });
});

describe('trains grouped by trip (monthTrips)', () => {
  const base = { target: 12, workDays: [1, 2, 3, 4, 5], holidays: [], trains: [],
    days: { '2027-01-05': { plan: 'office' }, '2027-01-06': { plan: 'office' }, '2027-01-07': { plan: 'office' }, '2027-01-12': { plan: 'office' } } };
  it('puts each journey under its trip, the night-before ticket included', () => {
    const data = { ...base, trains: [{ id: 'a', date: '2027-01-04', kind: 'onward', status: 'CNF' }] };
    const g = monthTrips(data, '2027-01', '2027-01-01');
    expect(g.map((x) => [x.start, x.end, x.days])).toEqual([['2027-01-05', '2027-01-07', 3], ['2027-01-12', '2027-01-12', 1]]);
    expect(g[0].rows.map((r) => [r.date, r.dir, !!r.ticket])).toEqual([['2027-01-04', 'onward', true], ['2027-01-07', 'return', false]]);
    expect(g[1].rows.map((r) => r.dir)).toEqual(['onward', 'return']);
  });
  it('lists a ticket whose trip was removed under "Other tickets"', () => {
    const data = { ...base, trains: [{ id: 'z', date: '2027-01-20', kind: 'onward', status: 'WL' }] };
    const g = monthTrips(data, '2027-01', '2027-01-01');
    expect(g[g.length - 1]).toMatchObject({ id: 'other', start: null });
    expect(g[g.length - 1].rows[0].ticket.id).toBe('z');
  });
});
