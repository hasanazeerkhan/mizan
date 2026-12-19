import { describe, it, expect } from 'vitest';
import {
  emptyWfo, setPlan, planOf, planRange, monthStats, upsertHoliday, deleteHoliday, holidayOn, sortedHolidays,
  migrateHolidays, PICK_PLANS,
} from '../src/apps/wfo/logic.js';

// 2027-01-15 is a Friday, 2027-01-26 a Tuesday.
const withHolidays = () => [
  { id: 'a', date: '2027-01-26', name: 'Republic Day' },
  { id: 'b', date: '2027-01-15', name: 'Pongal' },
].reduce(upsertHoliday, emptyWfo());

describe('holiday list', () => {
  it('marks listed dates as Holiday and counts them', () => {
    const d = withHolidays();
    expect(planOf(d, '2027-01-15')).toBe('holiday');
    expect(holidayOn(d, '2027-01-26').name).toBe('Republic Day');
    const s = monthStats(d, '2027-01', '2026-12-01');
    expect(s.holidays).toBe(2);
    expect(s.free).toBe(s.workdays - 2);
    expect(sortedHolidays(d).map((h) => h.id)).toEqual(['b', 'a']);
  });

  it("the calendar can't change a listed holiday, and ranges skip it", () => {
    let d = withHolidays();
    d = setPlan(d, '2027-01-15', 'office');
    expect(planOf(d, '2027-01-15')).toBe('holiday');
    d = planRange(d, '2027-01-14', '2027-01-18', 'office');
    expect(planOf(d, '2027-01-14')).toBe('office');
    expect(planOf(d, '2027-01-15')).toBe('holiday');
    expect(planOf(d, '2027-01-18')).toBe('office');
    expect(PICK_PLANS.map(([p]) => p)).toEqual(['office', 'wfh', 'leave']);
  });

  it('a new holiday replaces the plan; deleting it leaves WFH', () => {
    let d = setPlan(emptyWfo(), '2027-01-14', 'office');
    d = upsertHoliday(d, { id: 'c', date: '2027-01-14', name: 'Bhogi' });
    expect(planOf(d, '2027-01-14')).toBe('holiday');
    d = deleteHoliday(d, 'c');
    expect(planOf(d, '2027-01-14')).toBe('wfh');
  });

  it('keeps one holiday per date', () => {
    let d = withHolidays();
    d = upsertHoliday(d, { id: 'c', date: '2027-01-15', name: '  ' });
    expect(d.holidays).toHaveLength(2);
    expect(holidayOn(d, '2027-01-15').name).toBe('Holiday');
  });

  it('moves old calendar holidays onto the list', () => {
    const d = { ...emptyWfo(), days: { '2027-01-15': { plan: 'holiday' }, '2027-01-26': { plan: 'wfh' }, '2027-01-27': { plan: 'office' } } };
    const m = migrateHolidays(d);
    expect(m.holidays).toEqual([{ id: 'h-2027-01-15', date: '2027-01-15', name: 'Holiday' }]);
    expect(m.days).toEqual({ '2027-01-27': { plan: 'office' } });
    expect(migrateHolidays(m)).toBe(m);
  });

  it('works on old data without a list', () => {
    const d = { ...emptyWfo() };
    delete d.holidays;
    expect(planOf(d, '2027-01-15')).toBe('wfh');
    expect(upsertHoliday(d, { id: 'x', date: '2027-01-15', name: 'Pongal' }).holidays).toHaveLength(1);
  });
});
