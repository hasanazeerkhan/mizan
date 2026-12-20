// In-memory store shared by every mini-app. Data is loaded once at startup,
// read synchronously by components, and written through to the backend.
import { useSyncExternalStore } from 'react';
import { openBackend } from './storage.js';
import { setChild, SON_NAME, SON_DOB } from '../apps/son/logic.js';

export const DEFAULTS = {
  reflect: { version: 1, activeDomainId: null, domains: [], entries: [] },
  blood: { version: 1, donations: [] },
  holdwise: {
    version: 1,
    openingBalances: { gold: { grams: 0, invested: 0 }, silver: { grams: 0, invested: 0 } },
    purchases: { gold: [], silver: [] },
    sips: [],
    lastRates: null,
    history: [],
    fund: null, // { nav, date, ts } — Tata Ethical Fund Direct Growth
  },
  wfo: {
    version: 1, target: 12, workDays: [1, 2, 3, 4, 5], bookingReminders: true, planReminders: true,
    days: {}, trains: [], holidays: [], reminderIds: [],
  },
  // Checklist and Reminders are now part of Tasks. Their old data stays here (and in
  // backups) only so it can be converted (tasks/migrate.js); nothing else reads it.
  checklist: { version: 1, activeId: null, lists: [], hideDone: false },
  timeline: { version: 1, entries: [], reminderIds: [] },
  // Abdul Ahad: set up from the start (name + date of birth → vaccination schedule).
  son: setChild({ version: 1, child: null, vaccines: [], visits: [], fevers: [], allergies: [], notes: [], timeline: [], reminderIds: [] }, SON_NAME, SON_DOB),
  wife: { version: 1, name: 'Khadeeja', periods: [], periodReminder: false, appointments: [], medicines: [], likes: [], ideas: [], gifts: [], timeline: [], reminderIds: [] },
  cricket: { version: 1, matches: [], profile: { name: 'Hasan', country: 'India', dob: '', birthPlace: '', role: '', batting: '', bowling: '', team: '', photo: '' } },
  reminders: { version: 1, items: [], reminderIds: [] },
  tasks: { version: 1, items: [], masters: [], calendarSources: {}, view: 'three', hideTicked: false, nextNid: 1, reminderIds: [], migrated: { checklist: false, reminders: false, blood: false } },
  meta: { version: 1, lastAutoBackup: null, lastBackupFile: null },
  // Mizan's own tabs (Today, Deen, Health, Plans, Library, Journal).
  mizan: {
    version: 1, notify: false, importedAt: null, pinned: ['tasks', 'wfo', 'deen'], prayerCard: false, quran: { last: null, marks: [], notes: {}, set: { wbw: true, wl: 'en', en: true, ta: false, size: 30 } },
    blocks: {}, top: {}, habits: null, habitLog: {}, mood: {}, notes: [], closed: {},
    deen: { prayers: {}, method: 'Karachi', school: 'shafi', quran: { page: 1, perDay: 5, log: {} }, fasts: {}, sadaqah: [], sadaqahGoal: 3000 },
    health: { water: {}, waterGoal: 8, steps: {}, stepGoal: 8000, workouts: null, gymLog: {}, sleep: { bed: '23:00', wake: '06:30', log: {} }, plate: {}, meals: {}, grocery: [] },
    plans: { goals: [], trips: [], week: {}, reviews: {} },
    library: { books: [], current: null, goal: 24, log: {} },
    journal: { good: {}, entries: [] },
  },
};

export const APP_KEYS = ['reflect', 'blood', 'holdwise', 'wfo', 'checklist', 'timeline', 'son', 'wife', 'cricket', 'reminders', 'tasks', 'mizan'];

const cache = { ...DEFAULTS };
const listeners = new Set();
let backend = null;

export async function initStore() {
  backend = await openBackend();
  for (const key of Object.keys(DEFAULTS)) {
    try {
      const value = await backend.get(key);
      if (value !== undefined) cache[key] = { ...DEFAULTS[key], ...value };
    } catch (err) {
      console.error(`Could not load ${key}`, err);
    }
  }
  return backend.name;
}

export function getData(key) {
  return cache[key];
}

export function setData(key, valueOrUpdater) {
  const next =
    typeof valueOrUpdater === 'function' ? valueOrUpdater(cache[key]) : valueOrUpdater;
  cache[key] = next;
  listeners.forEach((fn) => fn());
  if (backend) {
    backend.set(key, next).catch((err) => console.error(`Could not save ${key}`, err));
  }
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useData(key) {
  const value = useSyncExternalStore(subscribe, () => cache[key]);
  return [value, (v) => setData(key, v)];
}
