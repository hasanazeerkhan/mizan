// Ramadan on the WFO calendar (tentative fasting month + its last 10 days).
//
// Where the start date comes from, first match wins:
//   1. your own date (WFO settings → Ramadan): data.ramadan.starts[<id>]
//   2. Google's "Holidays in India" feed ("Ramadan Start", fetched with the holidays): feed.ramadan
//   3. worked out on the phone: Umm al-Qura calendar + 1 day (India usually sights the moon a day later)
// Its length: start → Eid ("Ramzan Id" in the feed, else the Islamic calendar), 30 days if unknown.
// Last 10 days = day 21 to the end.
//
// data.ramadan = { show: true, starts: { '1448': '2027-02-10' } }   // keyed by Hijri year
import { addDays, daysBetween } from '../../core/dates.js';

export const LAST_FROM_DAY = 21;
const INDIA_LAG = 1; // days after Umm al-Qura

// ---------- feed ----------
// "Ramadan Start" dates from the .ics text.
export function parseRamadanStarts(ics) {
  const text = ics.replace(/\r?\n[ \t]/g, '');
  const out = [];
  for (const ev of text.split('BEGIN:VEVENT').slice(1)) {
    const d = /DTSTART;VALUE=DATE:(\d{4})(\d{2})(\d{2})/.exec(ev);
    const s = /SUMMARY:(.*)/.exec(ev);
    if (!d || !s || !/^Ramadan Start\b/i.test(s[1].trim())) continue;
    const date = `${d[1]}-${d[2]}-${d[3]}`;
    if (!out.some((x) => x.date === date)) out.push({ date, tentative: /\(tentative\)/i.test(s[1]) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Islamic calendar (offline) ----------
let fmt;
function hijri(iso) {
  try {
    fmt = fmt || new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const parts = fmt.formatToParts(new Date(iso + 'T12:00:00Z'));
    const get = (t) => Number(parts.find((p) => p.type === t)?.value);
    if (fmt.resolvedOptions().calendar !== 'islamic-umalqura') return null;
    return { d: get('day'), m: get('month'), y: get('year') };
  } catch {
    return null;
  }
}

// Hijri year of a Ramadan (a date well inside it), or the Gregorian year if the phone has no Islamic calendar.
const keyOf = (start) => String(hijri(addDays(start, 10))?.y || 'g' + start.slice(0, 4));

const calcCache = new Map();
// Ramadans that start in a Gregorian year, from the Islamic calendar: [{ start, eid }].
export function calcRamadans(year) {
  if (calcCache.has(year)) return calcCache.get(year);
  const out = [];
  if (hijri(`${year}-01-01`)) {
    for (let iso = `${year}-01-01`; iso.startsWith(String(year)); iso = addDays(iso, 1)) {
      const h = hijri(iso);
      if (h.m === 9 && h.d === 1) {
        let eid = addDays(iso, 28);
        while (hijri(eid).m === 9) eid = addDays(eid, 1);
        out.push({ start: addDays(iso, INDIA_LAG), eid: addDays(eid, INDIA_LAG) });
        iso = addDays(iso, 300);
      }
    }
  }
  calcCache.set(year, out);
  return out;
}

const near = (a, b, days = 12) => Math.abs(daysBetween(a, b)) <= days;

// Every Ramadan starting in these Gregorian years, before your own dates: [{ id, start, eid, tentative, source }].
function baseRamadans(feed, years) {
  const fromFeed = (feed?.ramadan || []).filter((r) => years.includes(Number(r.date.slice(0, 4))));
  const eids = (feed?.events || []).filter((e) => e.name === 'Ramzan').map((e) => e.date);
  const list = fromFeed.map((r) => ({
    start: r.date,
    eid: eids.find((e) => e > r.date && daysBetween(r.date, e) <= 31) || null,
    tentative: r.tentative, source: 'feed',
  }));
  for (const y of years) {
    for (const c of calcRamadans(y)) {
      const hit = list.find((r) => near(r.start, c.start));
      if (hit) { if (!hit.eid) hit.eid = addDays(hit.start, daysBetween(c.start, c.eid)); }
      else list.push({ start: c.start, eid: c.eid, tentative: true, source: 'calc' });
    }
  }
  return list.map((r) => ({ ...r, id: keyOf(r.start) })).sort((a, b) => a.start.localeCompare(b.start));
}

// Ramadans (your date applied) starting in the given Gregorian years:
// [{ id, start, end, lastFrom, eid, days, tentative, source: 'mine'|'feed'|'calc', base }]
export function ramadansIn(data, years) {
  const mine = data.ramadan?.starts || {};
  return baseRamadans(data.holidayFeed, years).map((r) => {
    const days = r.eid ? daysBetween(r.start, r.eid) : 30;
    const own = mine[r.id];
    const start = own || r.start;
    return {
      id: r.id, base: r.start, start, days,
      end: addDays(start, days - 1),
      lastFrom: addDays(start, LAST_FROM_DAY - 1),
      eid: addDays(start, days),
      tentative: own ? false : r.tentative,
      source: own ? 'mine' : r.source,
    };
  });
}

// The Ramadans touching the dates from..to (inclusive).
export function ramadansBetween(data, from, to) {
  const years = [];
  for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)); y++) years.push(y);
  return ramadansIn(data, years).filter((r) => r.start <= to && r.end >= from);
}

// What a date is: null | { r, day, last }.
export function ramadanDay(periods, iso) {
  const r = periods.find((p) => iso >= p.start && iso <= p.end);
  if (!r) return null;
  return { r, day: daysBetween(r.start, iso) + 1, last: iso >= r.lastFrom };
}

export const showRamadan = (data) => data.ramadan?.show !== false;

// The Ramadan going on now, or the next one.
export function nextRamadan(data, today) {
  const y = Number(today.slice(0, 4));
  return ramadansIn(data, [y - 1, y, y + 1, y + 2]).find((r) => r.end >= today) || null;
}

// Set your own start date (null = go back to the fetched / worked-out one).
export function setRamadanStart(data, id, start) {
  const starts = { ...(data.ramadan?.starts || {}) };
  if (start) starts[id] = start; else delete starts[id];
  return { ...data, ramadan: { ...(data.ramadan || {}), starts } };
}

export const setRamadanShown = (data, show) => ({ ...data, ramadan: { ...(data.ramadan || {}), show } });
