import { describe, it, expect } from 'vitest';
import { parseFeed, yearHolidays, suggestions, needsFetch, suggestionYears } from '../src/apps/wfo/holidays.js';
import { emptyWfo, upsertHoliday } from '../src/apps/wfo/logic.js';

const ev = (d, s, desc = 'Public holiday') => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${d}\r\nDESCRIPTION:${desc}\r\nSUMMARY:${s}\r\nEND:VEVENT\r\n`;
const ICS = 'BEGIN:VCALENDAR\r\n' + [
  ev('20270115', 'Pongal', 'Observance'),
  ev('20270310', 'Ramzan Id (tentative)'),
  ev('20270825', 'Janmashtami'),
  ev('20270825', 'Janmashtami (Smarta)', 'Observance'),
  ev('20270904', 'Ganesh Chaturthi', 'Observance'),
  ev('20271009', 'Dussehra'),
  ev('20271029', 'Diwali/Deepavali'),
  ev('20270322', 'Holi'),
  ev('20270211', 'Vasant Panchami', 'Observance'),
].join('') + 'END:VCALENDAR';

describe('holiday feed', () => {
  it('keeps only the holidays we know, renamed', () => {
    const e = parseFeed(ICS);
    expect(e.map((x) => x.name)).toEqual(['Pongal', 'Ramzan', 'Holi', 'Krishna Jayanthi', 'Vinayakar Chathurthi', 'Vijayadasami', 'Deepavali']);
    expect(e[1]).toEqual({ date: '2027-03-10', name: 'Ramzan', tentative: true });
  });

  it('builds the Tamil Nadu year from fixed dates + the feed', () => {
    const y = yearHolidays({ events: parseFeed(ICS) }, 2027);
    const on = (n) => y.find((h) => h.names.includes(n))?.date;
    expect(on('Pongal')).toBe('2027-01-15');
    expect(on('Thiruvalluvar Day')).toBe('2027-01-16');
    expect(on('Uzhavar Thirunal')).toBe('2027-01-17');
    expect(on('Ayudha Pooja')).toBe('2027-10-08');
    expect(on('Tamil New Year')).toBe('2027-04-14');
    expect(y.find((h) => h.date === '2027-04-14').name).toBe('Tamil New Year / Ambedkar Jayanti');
    expect(on('Holi')).toBe('2027-03-22');
    expect(on('Christmas Eve')).toBe('2027-12-24');
    expect(y.filter((h) => h.name === 'Krishna Jayanthi')).toHaveLength(1);
  });

  it('falls back to 14 Jan Pongal and fixed days with no feed', () => {
    const y = yearHolidays(null, 2028);
    expect(y.find((h) => h.name === 'Pongal').date).toBe('2028-01-14');
    expect(y.some((h) => h.name === 'Deepavali')).toBe(false);
  });

  it('suggests every weekday holiday, skipping weekends, past and added dates', () => {
    let d = { ...emptyWfo(), holidayFeed: { events: parseFeed(ICS) } };
    d = upsertHoliday(d, { id: 'x', date: '2027-01-26', name: 'Republic Day' });
    const s = suggestions(d, 2027, '2027-01-10');
    expect(s.some((h) => h.name === 'Ramzan')).toBe(true); // Wed
    expect(s.some((h) => h.name === 'Uzhavar Thirunal')).toBe(false); // 17 Jan 2027 is a Sunday
    expect(s.some((h) => h.name === 'Vijayadasami')).toBe(false); // 9 Oct 2027 is a Saturday
    expect(s.some((h) => h.name === 'Republic Day')).toBe(false); // added
    expect(s.some((h) => h.name === "New Year's Day")).toBe(false); // past
  });

  it('refetches each new year and monthly', () => {
    expect(needsFetch(null, '2027-01-02')).toBe(true);
    expect(needsFetch({ fetchedOn: '2026-12-20' }, '2027-01-02')).toBe(true);
    expect(needsFetch({ fetchedOn: '2027-01-02', ramadan: [] }, '2027-01-20')).toBe(false);
    expect(needsFetch({ fetchedOn: '2027-01-02', ramadan: [] }, '2027-02-05')).toBe(true);
  });

  it('refetches a saved feed that has no Ramadan dates yet', () => {
    expect(needsFetch({ fetchedOn: '2027-01-02' }, '2027-01-20')).toBe(true);
  });

  it('offers next year once known or from November', () => {
    expect(suggestionYears({ events: [] }, '2027-05-01')).toEqual([2027]);
    expect(suggestionYears({ events: [] }, '2027-11-01')).toEqual([2027, 2028]);
    expect(suggestionYears({ events: [{ date: '2028-01-15' }] }, '2027-05-01')).toEqual([2027, 2028]);
  });
});

describe('same-day holidays', () => {
  it('merges two holidays on one date', () => {
    const ics = ev('20270815', 'Milad un-Nabi (tentative)');
    const y = yearHolidays({ events: parseFeed(ics) }, 2027);
    const aug = y.filter((h) => h.date === '2027-08-15');
    expect(aug).toHaveLength(1);
    expect(aug[0].name).toBe('Independence Day / Milad-un-Nabi');
  });
});
