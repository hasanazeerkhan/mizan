import { describe, it, expect } from 'vitest';
import {
  addMonths, ageLabel, setChild, vaccineGroups, markGiven, markPastGiven, markGroupGiven, saveVaccine,
  sonNotifications, sonAttention, sonUpcoming, addAllergy, ID_BASE,
} from '../src/apps/son/logic.js';

const empty = { version: 1, child: null, vaccines: [], visits: [], fevers: [], allergies: [], notes: [], reminderIds: [] };
const DOB = '2026-08-12';
const setup = () => setChild(empty, 'Ayaan', DOB);

describe('son dates', () => {
  it('adds months, clamping month ends', () => {
    expect(addMonths('2026-08-12', 6)).toBe('2027-02-12');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });
  it('age labels', () => {
    expect(ageLabel(DOB, '2026-08-20')).toBe('8 days');
    expect(ageLabel(DOB, '2026-11-27')).toBe('3 months 15 days');
    expect(ageLabel(DOB, '2028-10-12')).toBe('2 years 2 months');
  });
});

describe('vaccination schedule', () => {
  it('is built from the date of birth (IAP ages)', () => {
    const g = vaccineGroups(setup().vaccines, '2026-11-27');
    expect(g.slice(0, 5).map((x) => [x.label, x.due])).toEqual([
      ['Birth', '2026-08-12'], ['6 weeks', '2026-09-23'], ['10 weeks', '2026-10-21'], ['14 weeks', '2026-11-18'], ['6 months', '2027-02-12'],
    ]);
    expect(g[0].items.map((v) => v.name)).toEqual(['BCG', 'OPV-0', 'Hepatitis B-1']);
    expect(g[3].state).toBe('overdue');
    expect(g[4].state).toBe('upcoming');
  });
  it('marks every earlier dose given on its due date', () => {
    const s = markPastGiven(setup(), '2026-11-27');
    const g = vaccineGroups(s.vaccines, '2026-11-27');
    expect(g.slice(0, 4).every((x) => x.state === 'done')).toBe(true);
    expect(g[1].items[0].given).toBe('2026-09-23');
    expect(g[4].state).toBe('upcoming');
  });
  it('marks one dose or a whole visit given', () => {
    let s = setup();
    const v = s.vaccines.find((x) => x.name === 'BCG');
    s = markGiven(s, v.id, '2026-08-13');
    expect(s.vaccines.find((x) => x.id === v.id).given).toBe('2026-08-13');
    s = markGroupGiven(s, '2026-09-23', '2026-09-25');
    expect(vaccineGroups(s.vaccines, '2026-11-27')[1].state).toBe('done');
  });
  it('changing the date of birth moves scheduled doses but not re-dated ones', () => {
    let s = setup();
    const flu = s.vaccines.find((x) => x.name === 'Influenza-1');
    s = saveVaccine(s, { ...flu, due: '2027-03-01' });
    s = setChild(s, 'Ayaan', '2026-08-10');
    expect(s.vaccines.find((x) => x.name === 'BCG').due).toBe('2026-08-10');
    expect(s.vaccines.find((x) => x.name === 'Influenza-1').due).toBe('2027-03-01');
  });
  it('can add an extra dose', () => {
    const s = saveVaccine(setup(), { name: ' Flu shot ', due: '2027-06-01' });
    expect(s.vaccines.at(-1)).toMatchObject({ name: 'Flu shot', label: 'Extra', due: '2027-06-01', given: null });
  });
});

describe('son reminders and home tile', () => {
  it('a week before and on the day at 9 am, one pair per date', () => {
    const n = sonNotifications(markPastGiven(setup(), '2026-11-27'), '2026-11-27');
    expect(n[0]).toMatchObject({ id: ID_BASE, title: 'Ayaan: vaccines due next week' });
    expect(n[0].at).toEqual(new Date(2027, 1, 5, 9));
    expect(n[1]).toMatchObject({ id: ID_BASE + 1, title: 'Ayaan: vaccines due today', body: '6 months · Influenza-1, OPV-1' });
    expect(n[1].at).toEqual(new Date(2027, 1, 12, 9));
  });
  it('no reminders before setup', () => {
    expect(sonNotifications(empty)).toEqual([]);
  });
  it('home: overdue doses need attention, the next visit is coming up', () => {
    expect(sonAttention(setup(), '2026-11-27')[0]).toMatchObject({ id: 'son-overdue', severity: 'critical', actionLabel: 'Review' });
    expect(sonAttention(setup(), '2026-11-27')[0].title).toMatch(/^\d+ vaccine doses overdue$/);
    const done = markPastGiven(setup(), '2026-11-27');
    expect(sonAttention(done, '2026-11-27')).toEqual([]);
    expect(sonUpcoming(done, '2026-11-27')[0]).toMatchObject({ date: '2027-02-12', title: '6 months vaccines' });
  });
  it('home: no birth date → set up the schedule, never count birth doses as overdue', () => {
    const items = sonAttention(empty, '2026-11-27');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'son-setup', title: 'Set up vaccine schedule', severity: 'soon' });
    expect(sonUpcoming(empty, '2026-11-27')).toEqual([]);
  });
  it('allergies are unique', () => {
    expect(addAllergy(addAllergy(empty, 'Peanuts'), 'peanuts').allergies).toEqual(['Peanuts']);
  });
});
