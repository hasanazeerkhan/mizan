import { describe, it, expect } from 'vitest';
import { collectAttention, collectComingUp, homeSummary, homeWidgets, compactInr, portfolioChange, rateChange, sipChange } from '../src/core/home.js';

const app = (id, attention, upcoming) => ({ id, attention: attention && (() => attention), upcoming: upcoming && (() => upcoming) });

describe('needs attention', () => {
  it('gathers every app\'s items, critical first, app order kept within a severity', () => {
    const apps = [
      app('wfo', [{ id: 'a', severity: 'soon', title: 'Book' }]),
      app('blood'),
      app('son', [{ id: 'b', severity: 'critical', title: 'Overdue' }, { id: 'c', severity: 'soon', title: 'Today' }]),
      app('x', [{ id: 'd', severity: 'critical', title: 'Other' }]),
    ];
    const list = collectAttention(apps, {}, '2026-11-29');
    expect(list.map((i) => i.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(list[0].app).toBe('son');
    expect(collectAttention([app('none', [])], {}, '2026-11-29')).toEqual([]);
  });
});

describe('coming up', () => {
  it('sorts by date, drops past items and keeps 3', () => {
    const apps = [
      app('a', null, [{ id: '1', date: '2027-07-26', title: 'Anniversary' }, { id: '2', date: '2026-11-28', title: 'Past' }]),
      app('b', null, [{ id: '3', date: '2026-12-15', title: 'Blood' }, { id: '4', date: '2026-11-29', title: 'Today' }]),
      app('c', null, [{ id: '5', date: '2027-01-01', title: 'New year' }]),
    ];
    const list = collectComingUp(apps, {}, '2026-11-29');
    expect(list.map((i) => i.id)).toEqual(['4', '3', '5']);
    expect(list[1].app).toBe('b');
    expect(collectComingUp([app('a', null, [])], {}, '2026-11-29')).toEqual([]);
  });
});


describe('portfolio change', () => {
  const holdings = {
    openingBalances: { gold: { grams: 10, invested: 100000 }, silver: { grams: 100, invested: 15000 } },
    purchases: { gold: [], silver: [] },
    sips: [],
  };
  it('is hidden (null) when there is no earlier snapshot', () => {
    expect(portfolioChange({ ...holdings, lastRates: null })).toBeNull();
    expect(portfolioChange({ ...holdings, lastRates: { g24: 13000, s: 170, g24prev: 0, sprev: 0 } })).toBeNull();
    expect(portfolioChange({ ...holdings, lastRates: { g24: 13000, s: 170 }, fund: { nav: 400 } })).toBeNull();
  });
  it('uses the previous rates for gold and silver', () => {
    const h = { ...holdings, lastRates: { g24: 13050, g24prev: 13000, s: 170, sprev: 171 } };
    expect(portfolioChange(h)).toBeCloseTo(10 * 50 - 100 * 1);
  });
  it('adds the SIP change when a previous NAV is saved', () => {
    const h = { ...holdings, sips: [{ amt: 1000, units: 10 }], fund: { nav: 102, prevNav: 100 }, lastRates: null };
    expect(portfolioChange(h)).toBeCloseTo(20);
    expect(sipChange(h)).toBeCloseTo(20);
    expect(sipChange({ ...h, fund: { nav: 102 } })).toBeNull();
  });
  it('rate change needs a previous rate', () => {
    expect(rateChange(13050, 13000)).toBe(50);
    expect(rateChange(13050, 0)).toBeNull();
    expect(rateChange(13050, undefined)).toBeNull();
  });
});

describe('today summary', () => {
  const T = (id, extra) => ({ id, title: id, emoji: '', status: 'todo', due: '2026-12-12', time: null, createdAt: '2026-12-01T00:00:00Z', ...extra });
  const tasks = { items: [
    T('late', { due: '2026-12-10' }),
    T('call', { status: 'progress', time: '11:30' }),
    T('buy'),
    T('done', { status: 'done' }),
    T('pack', { due: '2026-12-13' }),
    T('recharge', { due: '2026-12-14' }),
    T('far', { due: '2027-01-20' }),
    T('blood', { kind: 'blood', title: 'Donate blood', due: '2026-12-11', repeat: { kind: 'days', every: 90 } }),
  ] };
  const apps = [
    { id: 'tasks', attention: () => [{ id: 'tasks-overdue', severity: 'critical', title: 'x' }] },
    { id: 'wfo', attention: () => [{ id: 'book', severity: 'soon', title: 'Book 2 train tickets', actionLabel: 'Book' }],
      agenda: () => [{ id: 'j1', date: '2026-12-14', title: 'Train to office' }, { id: 'j0', date: '2026-12-12', title: 'Train to home' }] },
    { id: 'timeline', upcoming: () => [{ id: 'bday', date: '2027-03-01', title: "Dad's birthday" }] },
  ];
  const sum = homeSummary(apps, { tasks }, '2026-12-12');

  it('counts today\'s tasks and leaves out the attention rows', () => {
    expect(sum.counts).toEqual({ total: 5, done: 1, overdue: 2, progress: 1 });
    expect(sum.actions).toBeUndefined();
  });

  it('lists open tasks overdue first, then today\'s other-app dates', () => {
    expect(sum.rows.map((r) => r.id)).toEqual(['task-late', 'task-blood', 'task-call', 'task-buy', 'wfo-j0']);
    expect(sum.rows[0]).toMatchObject({ tone: 'overdue', taskId: 'late', meta: 'Overdue · Thu' });
    expect(sum.rows[1]).toMatchObject({ tone: 'blood', title: 'Eligible to donate blood', meta: 'Eligible since Fri' });
    expect(sum.rows[2].meta).toBe('11:30 am');
  });

  it('shows today only: later tasks and other days\' dates are left out', () => {
    expect(sum.rows.some((r) => r.title === 'pack' || r.title === 'Train to office')).toBe(false);
    expect(sum.next).toBeUndefined();
  });

});

describe('home widgets', () => {
  const wfo = { target: 12, workDays: [1, 2, 3, 4, 5], days: { '2026-12-14': { plan: 'office' }, '2026-12-15': { plan: 'office' } }, holidays: [],
    trains: [{ id: 't1', date: '2026-12-14', kind: 'onward', status: 'CNF' }, { id: 't2', date: '2026-12-15', kind: 'return', status: 'CNF' }] };
  const blood = { id: 'blood', kind: 'blood', title: 'Donate blood', status: 'todo', due: '2026-12-15', repeat: { kind: 'days', every: 90 }, history: [{ date: '2026-09-16', hospital: 'GH' }] };

  it('shows WFO progress and the blood countdown, and leaves out apps with nothing to show', () => {
    const w = homeWidgets({ wfo, tasks: { items: [blood] }, cricket: { matches: [] }, son: { child: null } }, '2026-12-12');
    expect(w.map((x) => x.id)).toEqual(['w-wfo', 'w-blood']);
    expect(w[0]).toMatchObject({ value: '2', unit: '/ 12 days', tone: 'warn', sub: '10 more to plan' });
    expect(w[1]).toMatchObject({ app: 'tasks', taskId: 'blood', value: '3', unit: 'days', sub: 'Eligible 15 Dec' });
    expect(w[1].progress).toBeCloseTo(87 / 90);
  });

  it('reads Ready once eligible, and an empty WFO month out of reach', () => {
    const w = homeWidgets({ wfo: { ...wfo, days: {} }, tasks: { items: [{ ...blood, due: '2026-12-12' }] } }, '2026-12-28');
    expect(w[0]).toMatchObject({ value: '0', tone: 'bad', sub: 'Target out of reach' });
    expect(w[1]).toMatchObject({ value: 'Ready', unit: '', sub: 'You can donate now', tone: 'ok' });
  });
});

describe('WFO tile once the target is met: train booking', () => {
  // 12 office days in Jan 2027: three Tue–Fri trips.
  const runs = [['2027-01-05', '2027-01-08'], ['2027-01-12', '2027-01-15'], ['2027-01-19', '2027-01-22']];
  const days = {};
  for (const [a] of runs) for (let k = 0; k < 4; k++) days[`2027-01-${String(Number(a.slice(8)) + k).padStart(2, '0')}`] = { plan: 'office' };
  const base = { target: 12, workDays: [1, 2, 3, 4, 5], days, trains: [], holidays: [] };
  const tickets = (status = 'CNF') => runs.flatMap(([a, b], i) => [
    { id: `o${i}`, date: a, kind: 'onward', status }, { id: `r${i}`, date: b, kind: 'return', status: i === 2 ? status : 'CNF' },
  ]);
  const tile = (wfo, today) => homeWidgets({ wfo }, today).find((w) => w.id === 'w-wfo');

  it('shows tickets to book (open windows) instead of 12 / 12', () => {
    expect(tile(base, '2027-01-04')).toMatchObject({ label: 'WFO trains', value: '6', unit: 'to book', sub: 'To office · Tue, 5 Jan', tone: 'bad' });
  });
  it('shows when booking next opens when nothing can be booked yet', () => {
    const wfo = { ...base, days: { ...days, '2027-03-30': { plan: 'office' } }, trains: tickets() };
    expect(tile(wfo, '2027-01-04')).toMatchObject({ value: '28 Jan', unit: '', sub: 'Booking opens · Day trip' });
  });
  it('shows tickets booked, flagging the waiting list', () => {
    expect(tile({ ...base, trains: tickets() }, '2027-01-04')).toMatchObject({ value: '6', unit: 'booked', sub: 'All confirmed', tone: 'ok' });
    expect(tile({ ...base, trains: tickets('WL') }, '2027-01-04')).toMatchObject({ sub: '4 on waiting list', tone: 'warn' });
  });
  it('shows tickets to book even before the target is met', () => {
    const short = { ...base, days: { '2027-01-05': { plan: 'office' }, '2027-01-06': { plan: 'office' } } };
    expect(tile(short, '2027-01-04')).toMatchObject({ label: 'WFO trains', value: '2', unit: 'to book' });
    // Nothing to book yet and short of target: the target tile.
    expect(tile({ ...short, trains: [{ id: 'a', date: '2027-01-05', kind: 'onward', status: 'CNF' }, { id: 'b', date: '2027-01-06', kind: 'return', status: 'CNF' }] }, '2027-01-04'))
      .toMatchObject({ label: 'WFO · Jan', value: '2', unit: '/ 12 days' });
  });
  it('keeps the target tile when there are no trips ahead', () => {
    expect(tile({ ...base, trains: tickets() }, '2027-01-28')).toMatchObject({ label: 'WFO · Jan', value: '12', sub: 'Target met' });
  });
});

describe('portfolio widget', () => {
  it('formats rupees short: lakhs as L, crores as Cr', () => {
    expect(compactInr(823450)).toEqual({ value: '₹8.23', unit: 'L' });
    expect(compactInr(795989)).toEqual({ value: '₹7.95', unit: 'L' });
    expect(compactInr(12999999)).toEqual({ value: '₹1.29', unit: 'Cr' });
    expect(compactInr(800000)).toEqual({ value: '₹8', unit: 'L' });
    expect(compactInr(12500000)).toEqual({ value: '₹1.25', unit: 'Cr' });
    expect(compactInr(45300)).toEqual({ value: '₹45.3', unit: 'K' });
    expect(compactInr(820)).toEqual({ value: '₹820', unit: '' });
  });

  it('comes first with the total and the change, only once rates are loaded', () => {
    const hw = { openingBalances: { gold: { grams: 60, invested: 0 }, silver: { grams: 0, invested: 0 } }, purchases: {}, sip: [],
      lastRates: { g24: 13000, s: 170, g24prev: 13050, sprev: 170, ts: '2026-12-12T08:00:00' } };
    const [w] = homeWidgets({ holdwise: hw, cricket: { matches: [] } }, '2026-12-12');
    expect(w).toMatchObject({ id: 'w-holdwise', app: 'holdwise', value: '₹7.8', unit: 'L', change: -3000, changeWhen: 'today', tone: 'bad' });
    expect(homeWidgets({ holdwise: { ...hw, lastRates: null } }, '2026-12-12')).toEqual([]);
  });
});

describe('cricket widget', () => {
  it('shows career runs with strike rate and average', () => {
    const m = (id, date, runs, balls) => ({ id, date, ground: 'G', status: 'out', runs, balls, fours: 0, sixes: 0, dismissal: 'bowled', result: 'won' });
    const [w] = homeWidgets({ cricket: { matches: [m('a', '2026-11-01', 30, 20), m('b', '2026-11-08', 10, 20)] } }, '2026-12-12');
    expect(w).toMatchObject({ id: 'w-cricket', value: '40', unit: 'runs' });
    expect(w.sub).toBe('SR 100.00 · Avg 20.00');
  });
});
