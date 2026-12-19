import { describe, it, expect } from 'vitest';
import {
  cycleInfo, logPeriod, removePeriod, upcomingAppts, addAppt, addMed, addIdea, giveIdea, wifeNotifications, wifeUpcoming, ID_BASE, DEFAULT_CYCLE,
} from '../src/apps/wife/logic.js';
import { DEFAULTS } from '../src/core/store.js';

const empty = () => JSON.parse(JSON.stringify(DEFAULTS.wife));

describe('defaults', () => {
  it('Khadeeja and Abdul Ahad are set up from the start', () => {
    expect(DEFAULTS.wife.name).toBe('Khadeeja');
    expect(DEFAULTS.son.child).toEqual({ name: 'Abdul Ahad', dob: '2026-08-12' });
    expect(DEFAULTS.son.vaccines.length).toBeGreaterThan(30);
  });
});

describe('cycle', () => {
  it('uses 28 days until there are two starts', () => {
    const c = cycleInfo(['2026-11-10'], '2026-11-27');
    expect(c).toMatchObject({ length: DEFAULT_CYCLE, estimated: true, next: '2026-12-08', daysLeft: 11, day: 18 });
  });
  it('averages her own recent cycles and ignores odd gaps', () => {
    const c = cycleInfo(['2026-08-01', '2026-08-31', '2026-09-30', '2026-10-05', '2026-11-04'], '2026-11-10');
    // gaps 30, 30, (5 ignored), 30 → 30
    expect(c).toMatchObject({ length: 30, estimated: false, next: '2026-12-04' });
  });
  it('rolls forward if a start was not logged', () => {
    expect(cycleInfo(['2026-09-01'], '2026-11-27').next).toBe('2026-12-22');
  });
  it('log and remove are unique and sorted', () => {
    let s = logPeriod(logPeriod(empty(), '2026-11-04'), '2026-10-05');
    s = logPeriod(s, '2026-11-04');
    expect(s.periods).toEqual(['2026-10-05', '2026-11-04']);
    expect(removePeriod(s, '2026-10-05').periods).toEqual(['2026-11-04']);
  });
});

describe('gifts', () => {
  it('an idea she got moves into gift history', () => {
    let s = addIdea(empty(), { text: 'Jhumkas', notes: 'gold', date: '2026-11-01' });
    s = giveIdea(s, s.ideas[0].id, { date: '2026-12-01', occasion: 'Birthday' });
    expect(s.ideas).toHaveLength(0);
    expect(s.gifts[0]).toMatchObject({ what: 'Jhumkas', occasion: 'Birthday', date: '2026-12-01', notes: 'gold' });
  });
});

describe('reminders and home tile', () => {
  it('appointments: 9 am the day before and on the day; medicines daily for a week; period 2 days before', () => {
    let s = { ...empty(), periodReminder: true, periods: ['2026-11-10'] };
    s = addAppt(s, { title: 'Check-up', date: '2026-12-03', time: '11:30', doctor: 'Dr. Meena', remind: true });
    s = addAppt(s, { title: 'No bell', date: '2026-12-04', remind: false });
    s = addMed(s, { name: 'Iron', dose: '1 tablet', time: '21:00', remind: true, active: true });
    s = addMed(s, { name: 'Old', time: '08:00', remind: true, active: false });
    const n = wifeNotifications(s, '2026-11-27');
    expect(n[0]).toMatchObject({ id: ID_BASE, title: 'Khadeeja: period expected in 2 days' });
    expect(n[0].at).toEqual(new Date(2026, 11, 6, 9));
    const appt = n.filter((x) => x.title.includes('Check-up'));
    expect(appt.map((x) => x.at)).toEqual([new Date(2026, 11, 2, 9), new Date(2026, 11, 3, 9)]);
    const meds = n.filter((x) => x.title === 'Khadeeja: Iron');
    expect(meds).toHaveLength(7);
    expect(meds[0].at).toEqual(new Date(2026, 10, 27, 21));
    expect(n.some((x) => x.title.includes('Old') || x.title.includes('No bell'))).toBe(false);
  });
  it('home: appointments and timeline dates are coming up', () => {
    expect(wifeUpcoming(empty(), '2026-11-27')).toEqual([]);
    const s = addAppt(empty(), { title: 'Scan', date: '2026-12-20', time: '10:30' });
    expect(wifeUpcoming(s, '2026-11-27')[0]).toMatchObject({ date: '2026-12-20', title: 'Scan', subtitle: 'In 23 days · 10:30' });
    const t = { ...s, timeline: [{ id: 't', emoji: '🎂', text: 'Her birthday', date: '1998-12-10', once: false }] };
    expect(wifeUpcoming(t, '2026-11-27')).toContainEqual(expect.objectContaining({ date: '2026-12-10', title: 'Her birthday', subtitle: '28 years · In 13 days' }));
    expect(upcomingAppts(s.appointments, '2026-12-21')).toHaveLength(0);
  });
});
