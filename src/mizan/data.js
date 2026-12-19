// Mizan's own data lives under the 'mizan' store key (it is part of every backup).
import { useData, getData, setData, DEFAULTS } from '../core/store.js';
import { todayISO, addDays, parseISODate } from '../core/dates.js';

const D = DEFAULTS.mizan;
// Fill in sections added after a backup was made, so tabs never read undefined.
export function withDefaults(m) {
  const out = { ...D, ...(m || {}) };
  for (const k of ['deen', 'health', 'plans', 'library', 'journal']) out[k] = { ...D[k], ...(m?.[k] || {}) };
  out.deen.quran = { ...D.deen.quran, ...(out.deen.quran || {}) };
  out.quran = { ...D.quran, ...(m?.quran || {}) };
  out.quran.set = { ...D.quran.set, ...(out.quran.set || {}) };
  out.health.sleep = { ...D.health.sleep, ...(out.health.sleep || {}) };
  return out;
}

export function useMizan() {
  const [raw, set] = useData('mizan');
  const m = withDefaults(raw);
  const update = (fn) => set((d) => fn(withDefaults(d)));
  // Update one section: patch('deen', (deen) => ({ ...deen, x }))
  const patch = (section, fn) => update((d) => ({ ...d, [section]: fn(d[section]) }));
  return [m, update, patch];
}

export const getMizan = () => withDefaults(getData('mizan'));
export const setMizan = (fn) => setData('mizan', (d) => fn(withDefaults(d)));

// Toggle a value in a dated set: { '2026-12-19': ['a', 'b'] }
export function toggleIn(map, day, value) {
  const cur = new Set(map[day] || []);
  if (cur.has(value)) cur.delete(value); else cur.add(value);
  return { ...map, [day]: [...cur] };
}

export const DEFAULT_HABITS = [
  { id: 'water', name: 'Water', target: '8 glasses', tint: 'blue' },
  { id: 'read', name: 'Read', target: '20 pages', tint: 'purple' },
  { id: 'walk', name: 'Walk', target: '30 minutes', tint: 'green' },
  { id: 'quran', name: "Qur'an", target: '5 pages', tint: 'teal' },
  { id: 'journal', name: 'Journal', target: '3 lines', tint: 'orange' },
  { id: 'sleep', name: 'Sleep by 11', target: 'Lights out', tint: 'indigo' },
];
export const habitsOf = (m) => m.habits || DEFAULT_HABITS;

// Consecutive days up to today (or yesterday, if today isn't done yet).
export function streak(log, id, today = todayISO()) {
  let day = (log[today] || []).includes(id) ? today : addDays(today, -1);
  let n = 0;
  while ((log[day] || []).includes(id)) { n += 1; day = addDays(day, -1); }
  return n;
}

// Monday-first week containing `day`.
export function weekDays(day = todayISO()) {
  const d = parseISODate(day).getDay();
  const mon = addDays(day, -((d + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
}

export const toMin = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
export const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export function durLabel(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}
