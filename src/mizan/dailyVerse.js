// A verse a day: one ayah from a hand-picked list of short, self-contained verses, the same all day,
// moving on at midnight. Text comes from the bundled Qur'an (public/quran).
import { todayISO } from '../core/dates.js';
import { loadSura, loadIndex } from './quran.js';

export const DAILY = [
  '2:152', '2:153', '2:186', '2:201', '2:216', '2:286', '2:45', '2:156', '2:110', '3:8', '3:26', '3:31', '3:92', '3:139',
  '3:159', '3:173', '3:185', '3:191', '3:200', '4:28', '6:162', '7:23', '7:56', '7:199', '8:30', '8:46', '9:51', '9:129',
  '10:62', '11:115', '12:64', '12:87', '13:11', '13:28', '13:29', '14:7', '14:34', '15:99', '16:18', '16:97', '16:128',
  '17:23', '17:24', '17:80', '17:82', '18:10', '18:46', '20:46', '20:114', '21:83', '21:87', '23:115', '25:63', '25:74',
  '26:80', '28:24', '29:45', '29:69', '31:17', '33:41', '33:70', '35:2', '39:10', '39:36', '39:53', '40:44', '40:60',
  '41:30', '42:30', '47:7', '49:10', '49:13', '50:16', '51:56', '55:13', '57:4', '59:18', '64:11', '65:2', '65:3', '67:2',
  '87:14', '93:5', '94:5', '94:6', '103:3', '112:1',
];

const dayNumber = (iso) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
export const dailyRef = (day = todayISO()) => DAILY[((dayNumber(day) % DAILY.length) + DAILY.length) % DAILY.length];

/** { s, a, ref, sura, ar, en, ta } for the day. */
export async function dailyVerse(day = todayISO()) {
  const ref = dailyRef(day);
  const [s, a] = ref.split(':').map(Number);
  const [idx, verses] = await Promise.all([loadIndex(), loadSura(s)]);
  const v = verses[a - 1];
  return { s, a, ref, sura: idx[s - 1][1], ar: v[0], en: v[3], ta: v[4] };
}
