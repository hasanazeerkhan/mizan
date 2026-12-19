import { describe, it, expect } from 'vitest';
import {
  parseRamadanStarts, calcRamadans, ramadansIn, ramadansBetween, ramadanDay, nextRamadan, setRamadanStart, setRamadanShown, showRamadan,
} from '../src/apps/wfo/ramadan.js';
import { parseFeed } from '../src/apps/wfo/holidays.js';
import { emptyWfo } from '../src/apps/wfo/logic.js';

const ev = (d, s) => `BEGIN:VEVENT\r\nDTSTART;VALUE=DATE:${d}\r\nSUMMARY:${s}\r\nEND:VEVENT\r\n`;
const ICS = 'BEGIN:VCALENDAR\r\n' + [
  ev('20260219', 'Ramadan Start'),
  ev('20260321', 'Ramzan Id'),
  ev('20270209', 'Ramadan Start (tentative)'),
  ev('20270310', 'Ramzan Id (tentative)'),
  ev('20270209', 'Ramadan Start (tentative)'),
].join('') + 'END:VCALENDAR';
const feed = { fetchedOn: '2026-12-17', events: parseFeed(ICS), ramadan: parseRamadanStarts(ICS) };
const data = { ...emptyWfo(), holidayFeed: feed };

describe('Ramadan', () => {
  it('reads the start dates from the feed, once each', () => {
    expect(feed.ramadan).toEqual([{ date: '2026-02-19', tentative: false }, { date: '2027-02-09', tentative: true }]);
  });

  it('works dates out offline (Umm al-Qura + 1 day)', () => {
    expect(calcRamadans(2027)).toEqual([{ start: '2027-02-09', eid: '2027-03-10' }]);
    expect(calcRamadans(2030).length).toBe(2); // starts in January and again in December
  });

  it('builds the month from the feed: start to the day before Eid, last 10 from day 21', () => {
    const [r] = ramadansIn(data, [2027]);
    expect(r).toMatchObject({ start: '2027-02-09', end: '2027-03-09', lastFrom: '2027-03-01', days: 29, eid: '2027-03-10', tentative: true, source: 'feed' });
  });

  it('falls back to the Islamic calendar without a feed', () => {
    const [r] = ramadansIn(emptyWfo(), [2028]);
    expect(r.source).toBe('calc');
    expect(r.start >= '2028-01-26' && r.start <= '2028-02-01').toBe(true);
  });

  it('marks days, with the last 10 darker', () => {
    const p = ramadansBetween(data, '2027-02-01', '2027-03-13');
    expect(p.length).toBe(1);
    expect(ramadanDay(p, '2027-02-08')).toBeNull();
    expect(ramadanDay(p, '2027-02-09')).toMatchObject({ day: 1, last: false });
    expect(ramadanDay(p, '2027-02-28')).toMatchObject({ day: 20, last: false });
    expect(ramadanDay(p, '2027-03-01')).toMatchObject({ day: 21, last: true });
    expect(ramadanDay(p, '2027-03-09')).toMatchObject({ day: 29, last: true });
    expect(ramadanDay(p, '2027-03-10')).toBeNull();
  });

  it('your own start date moves the whole month, and can be undone', () => {
    const r = nextRamadan(data, '2026-12-17');
    expect(r.start).toBe('2027-02-09');
    const mine = setRamadanStart(data, r.id, '2027-02-10');
    const m = nextRamadan(mine, '2026-12-17');
    expect(m).toMatchObject({ start: '2027-02-10', end: '2027-03-10', lastFrom: '2027-03-02', source: 'mine', tentative: false, base: '2027-02-09' });
    expect(nextRamadan(setRamadanStart(mine, r.id, null), '2026-12-17').source).toBe('feed');
  });

  it('can be hidden', () => {
    expect(showRamadan(data)).toBe(true);
    expect(showRamadan(setRamadanShown(data, false))).toBe(false);
  });

  it('nextRamadan is the current one while fasting', () => {
    expect(nextRamadan(data, '2027-03-05').start).toBe('2027-02-09');
    expect(nextRamadan(data, '2027-03-10').start > '2027-03-10').toBe(true);
  });
});
