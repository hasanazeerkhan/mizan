import { describe, it, expect, vi } from 'vitest';
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }));
import { cardItems } from '../src/mizan/prayerCard.js';
import { dailyRef, DAILY } from '../src/mizan/dailyVerse.js';

describe('lock-screen prayer card', () => {
  const items = cardItems({ deen: { method: 'Karachi', school: 'shafi', prayers: { '2026-12-20': { Fajr: 'on' } } } }, '2026-12-20', 'v');
  it("starts with yesterday's Isha, then each prayer asks about itself and names the next", () => {
    expect(items[0]).toMatchObject({ ask: 'Isha', date: '2026-12-19', next: 'Fajr' });
    expect(items[1]).toMatchObject({ ask: 'Fajr', date: '2026-12-20', next: 'Dhuhr', done: 'on', verse: 'v' });
    expect(items[2]).toMatchObject({ ask: 'Dhuhr', done: '' });
  });
  it('is in time order, four days of prayers', () => {
    expect(items.length).toBe(1 + 5 * 4 - 1); // the last Isha has no next prayer
    for (let i = 1; i < items.length; i += 1) expect(items[i].at).toBeGreaterThan(items[i - 1].at);
  });
});

describe('verse of the day', () => {
  it('stays the same all day and moves on the next', () => {
    expect(dailyRef('2026-12-20')).toBe(dailyRef('2026-12-20'));
    expect(dailyRef('2026-12-21')).not.toBe(dailyRef('2026-12-20'));
    expect(DAILY).toContain(dailyRef('2027-03-01'));
  });
});
