// Prayer times worked out on the phone (no internet), for Trichy or Chennai depending on the WFO plan.
import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from 'adhan';
import { getData } from '../core/store.js';
import { planOf } from '../apps/wfo/logic.js';
import { parseISODate, todayISO } from '../core/dates.js';

export const PLACES = {
  Trichy: new Coordinates(10.7905, 78.7047),
  Chennai: new Coordinates(13.0827, 80.2707),
};
export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

// Office days are spent in Chennai; every other day at home in Trichy.
export function placeOn(day = todayISO()) {
  const wfo = getData('wfo');
  try { return wfo && planOf(wfo, day) === 'office' ? 'Chennai' : 'Trichy'; } catch { return 'Trichy'; }
}

export function timesOn(day = todayISO(), opts = {}) {
  const place = opts.place || placeOn(day);
  const params = (CalculationMethod[opts.method] || CalculationMethod.Karachi)();
  params.madhab = opts.school === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const pt = new PrayerTimes(PLACES[place], parseISODate(day), params);
  return {
    place,
    sunrise: pt.sunrise,
    list: PRAYERS.map((name) => ({ name, at: pt[name.toLowerCase()] })),
  };
}

export const fmt = (d) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// The next prayer from now (rolls to tomorrow's Fajr after Isha).
export function nextPrayer(now = new Date(), opts = {}) {
  const t = timesOn(todayISO(now), opts);
  const next = t.list.find((p) => p.at > now);
  if (next) return { ...next, place: t.place };
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  const t2 = timesOn(todayISO(tomorrow), opts);
  return { ...t2.list[0], place: t2.place };
}

export function untilLabel(at, now = new Date()) {
  const m = Math.max(0, Math.round((at - now) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}
