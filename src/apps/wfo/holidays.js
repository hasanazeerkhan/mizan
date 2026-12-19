// Holiday suggestions for the WFO holiday list (Tamil Nadu holidays; pick the
// ones the office gives). Fixed dates are built here; the moving ones
// (Ramzan, Deepavali, Vinayakar Chathurthi...) come from Google's public
// "Holidays in India" calendar, fetched on the phone (no key, no server) and
// refreshed once a year (or monthly, to pick up corrected tentative dates).
//
// data.holidayFeed = { fetchedOn: 'YYYY-MM-DD', events: [{ date, name, tentative }], ramadan: [{ date, tentative }] }
import { isNative } from '../../core/platform.js';
import { addDays, daysBetween } from '../../core/dates.js';
import { parseRamadanStarts } from './ramadan.js';

export const FEED_URL = 'https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics';

// Feed name → our name.
const FEED_NAMES = {
  'Pongal': 'Pongal',
  'Maha Shivaratri': 'Maha Shivaratri',
  'Holi': 'Holi',
  'Rama Navami': 'Rama Navami',
  'Buddha Purnima': 'Buddha Purnima',
  'Raksha Bandhan': 'Raksha Bandhan',
  'Onam': 'Onam',
  'Guru Nanak Jayanti': 'Guru Nanak Jayanti',
  'Ugadi': 'Telugu New Year',
  'Ramzan Id': 'Ramzan',
  'Mahavir Jayanti': 'Mahavir Jayanti',
  'Good Friday': 'Good Friday',
  'Bakrid': 'Bakrid',
  'Muharram/Ashura': 'Muharram',
  'Janmashtami': 'Krishna Jayanthi',
  'Ganesh Chaturthi': 'Vinayakar Chathurthi',
  'Milad un-Nabi': 'Milad-un-Nabi',
  'Dussehra': 'Vijayadasami',
  'Diwali/Deepavali': 'Deepavali',
};

const FIXED = [
  ['01-01', "New Year's Day"],
  ['01-26', 'Republic Day'],
  ['04-14', 'Tamil New Year'],
  ['04-14', 'Ambedkar Jayanti'],
  ['05-01', 'May Day'],
  ['08-15', 'Independence Day'],
  ['10-02', 'Gandhi Jayanti'],
  ['12-24', 'Christmas Eve'],
  ['12-25', 'Christmas'],
  ['12-31', "New Year's Eve"],
];

// ---------- feed ----------
// Pull the holidays we care about out of the .ics text.
export function parseFeed(ics) {
  const text = ics.replace(/\r?\n[ \t]/g, '');
  const out = [];
  for (const ev of text.split('BEGIN:VEVENT').slice(1)) {
    const d = /DTSTART;VALUE=DATE:(\d{4})(\d{2})(\d{2})/.exec(ev);
    const s = /SUMMARY:(.*)/.exec(ev);
    if (!d || !s) continue;
    const raw = s[1].trim();
    const tentative = /\(tentative\)/i.test(raw);
    const name = FEED_NAMES[raw.replace(/\s*\(tentative\)\s*/i, '').trim()];
    if (name) out.push({ date: `${d[1]}-${d[2]}-${d[3]}`, name, tentative });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function needsFetch(feed, today) {
  if (!feed?.fetchedOn) return true;
  if (!feed.ramadan) return true; // saved before Ramadan start dates were kept
  if (feed.fetchedOn.slice(0, 4) !== today.slice(0, 4)) return true; // new year
  return daysBetween(feed.fetchedOn, today) >= 30;
}

export async function fetchFeed(today) {
  if (!isNative()) throw new Error('Holiday dates load inside the Android app.');
  const { CapacitorHttp } = await import('@capacitor/core');
  const res = await CapacitorHttp.get({ url: FEED_URL, connectTimeout: 10000, readTimeout: 15000 });
  if (res.status < 200 || res.status >= 300) throw new Error(`Holiday calendar returned HTTP ${res.status}.`);
  const text = typeof res.data === 'string' ? res.data : String(res.data);
  const events = parseFeed(text);
  if (!events.length) throw new Error('No holidays found in the calendar.');
  return { fetchedOn: today, events, ramadan: parseRamadanStarts(text) };
}

// ---------- suggestions ----------
// Every holiday we know for a year: fixed dates + the feed's moving ones.
export function yearHolidays(feed, year) {
  const y = String(year);
  const list = FIXED.map(([md, name]) => ({ date: `${y}-${md}`, name }));
  const fromFeed = (feed?.events || []).filter((e) => e.date.startsWith(y));
  const seen = new Set();
  for (const e of fromFeed) {
    if (seen.has(e.name)) continue; // one of each (the feed can list a name twice)
    seen.add(e.name);
    list.push({ date: e.date, name: e.name, ...(e.tentative ? { tentative: true } : {}) });
    if (e.name === 'Pongal') {
      list.push({ date: addDays(e.date, 1), name: 'Thiruvalluvar Day' });
      list.push({ date: addDays(e.date, 2), name: 'Uzhavar Thirunal' });
    }
    if (e.name === 'Vijayadasami') list.push({ date: addDays(e.date, -1), name: 'Ayudha Pooja' });
  }
  // Pongal is usually 14 Jan: use it until the feed says otherwise.
  if (!seen.has('Pongal')) {
    list.push({ date: `${y}-01-14`, name: 'Pongal' }, { date: `${y}-01-15`, name: 'Thiruvalluvar Day' }, { date: `${y}-01-16`, name: 'Uzhavar Thirunal' });
  }
  // Two on one day (e.g. Independence Day + Milad-un-Nabi) become one row.
  const byDate = new Map();
  for (const h of list.sort((a, b) => a.date.localeCompare(b.date))) {
    const prev = byDate.get(h.date);
    if (!prev) byDate.set(h.date, { ...h, names: [h.name] });
    else byDate.set(h.date, { ...prev, name: `${prev.name} / ${h.name}`, names: [...prev.names, h.name] });
  }
  return [...byDate.values()];
}

// What's left to suggest: weekdays only (weekends are already off), not past,
// not already on the list.
export function suggestions(data, year, today) {
  const taken = new Set((data.holidays || []).map((h) => h.date));
  const workDays = data.workDays || [1, 2, 3, 4, 5];
  const weekdayOf = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  return yearHolidays(data.holidayFeed, year)
    .filter((h) => workDays.includes(weekdayOf(h.date)))
    .filter((h) => h.date >= today && !taken.has(h.date));
}

// Years worth offering: this year, and next year once its dates are known (or from November).
export function suggestionYears(feed, today) {
  const y = Number(today.slice(0, 4));
  const next = (feed?.events || []).some((e) => e.date.startsWith(String(y + 1))) || Number(today.slice(5, 7)) >= 11;
  return next ? [y, y + 1] : [y];
}
