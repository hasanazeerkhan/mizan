// Lock-screen prayer card (Android): a silent, ongoing notification "Next: Asr · 15:31" asking
// "Have you prayed Dhuhr?" with On time / Late / Missed. The native side (PrayerCard*.java) swaps it
// at each prayer time from the items given here; answers made on the lock screen come back through
// takeMarks() and land in Deen's prayer log. Off unless switched on in Mizan settings.
import { registerPlugin } from '@capacitor/core';
import { getData, setData } from '../core/store.js';
import { todayISO, addDays } from '../core/dates.js';
import { isNative } from '../core/platform.js';
import { timesOn, fmt } from './prayer.js';
import { dailyVerse } from './dailyVerse.js';

const PrayerCard = registerPlugin('PrayerCard');

/** One item per prayer from yesterday's Isha to three days ahead: at that prayer's time the card
 *  asks about it and names the one after. */
export function cardItems(m, today = todayISO(), verse = '') {
  const opts = { method: m?.deen?.method, school: m?.deen?.school };
  const days = [-1, 0, 1, 2, 3].map((n) => addDays(today, n));
  const all = days.flatMap((d) => { const t = timesOn(d, opts); return t.list.map((p) => ({ ...p, date: d, place: t.place })); });
  const out = [];
  for (let i = 0; i < all.length - 1; i += 1) {
    const p = all[i];
    const n = all[i + 1];
    if (p.date === days[0] && p.name !== 'Isha') continue;
    out.push({
      at: p.at.getTime(), ask: p.name, date: p.date, place: p.place,
      next: n.name, nextTime: fmt(n.at),
      done: m?.deen?.prayers?.[p.date]?.[p.name] || '',
      verse: p.date === today ? verse : '',
    });
  }
  return out;
}

export async function syncPrayerCard() {
  if (!isNative()) return;
  const m = getData('mizan');
  try {
    if (!m?.prayerCard) { await PrayerCard.set({ enabled: false, items: [] }); return; }
    const v = await dailyVerse().catch(() => null);
    const verse = v ? `“${v.en}” (${v.sura} ${v.ref})` : '';
    await PrayerCard.set({ enabled: true, items: cardItems(m, todayISO(), verse) });
  } catch (e) { console.error('Prayer card sync failed', e); }
}

/** Bring answers given on the lock screen into Deen's prayer log. */
export async function takeCardMarks() {
  if (!isNative()) return 0;
  try {
    const { marks = [] } = await PrayerCard.takeMarks();
    if (!marks.length) return 0;
    setData('mizan', (d) => {
      const prayers = { ...d.deen.prayers };
      for (const k of marks) prayers[k.date] = { ...(prayers[k.date] || {}), [k.prayer]: k.status };
      return { ...d, deen: { ...d.deen, prayers } };
    });
    return marks.length;
  } catch { return 0; }
}
