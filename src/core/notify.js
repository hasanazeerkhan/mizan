import { getData } from './store.js';
// Local notifications (no server). Each app gets its own block of IDs so
// rescheduling one app never cancels another app's reminders.
//   (9101–9102 was the old Blood app; blood is a Tasks task now) · WFO digests 9201–9203 · WFO planning 9301–9307
//   WFO booking: journey date as yyyymmdd (+100000000 / +200000000 for follow-ups)
//   Timeline 9400000+ (two per entry with the bell on) · Son vaccines 9500000+ (two per due date) · Khadeeja 9600000+ (period, appointments +100, medicines +1000)
//   9700000+ was the old Reminders app (cancelled when it moved into Tasks)
//   Tasks 9800000+ (9800000 + nid * 10 + slot; ten per task)
//   Test 9998 (immediate) / 9999 (in 1 minute)
//
// Imported statically on purpose. A Capacitor plugin is a Proxy that answers
// every property, including `then`, so returning it from an async function (or
// awaiting it) makes JS treat it as a thenable and call LocalNotifications.then()
// on the native side. That call is "not implemented" and never resolves, so
// every await hung forever: no channel, no permission check, nothing scheduled.
import { LocalNotifications as LN } from '@capacitor/local-notifications';
import { isNative } from './platform.js';

export const CHANNEL = 'reminders';
const TEST_NOW_ID = 9998;
const TEST_LATER_ID = 9999;

const errText = (e) => e?.message || String(e);

// High importance so reminders show as heads-up banners with sound, not just a
// silent icon in the status bar. Retried on the next call if it fails.
let channel = null;
function ensureChannel() {
  if (!channel) {
    channel = LN.createChannel({
      id: CHANNEL,
      name: 'Reminders',
      description: 'Tasks, blood donation, train booking, bills and timeline reminders',
      importance: 4,
      visibility: 1,
      vibration: true,
    }).catch((e) => {
      console.error('Notification channel could not be created', e);
      channel = null;
      throw e;
    });
  }
  return channel;
}

// App start: create the channel before anything is scheduled.
export async function initNotifications() {
  if (!isNative()) return;
  await ensureChannel();
}

let asking = null;
export async function ensurePermission() {
  if (!isNative()) return false;
  let { display } = await LN.checkPermissions();
  if (display !== 'granted') {
    asking = asking || LN.requestPermissions().finally(() => { asking = null; });
    ({ display } = await asking);
  }
  return display === 'granted';
}

async function exactAllowed() {
  try {
    return (await LN.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch (e) {
    console.error('Exact alarm check failed', e);
    return false;
  }
}

const toNative = (n, exact) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  channelId: CHANNEL,
  // Exact only when the phone already allows it: asking here would pop the
  // "Alarms & reminders" screen on every reschedule. Settings has a button.
  isExactNotification: exact,
  // Data handed back when the notification is tapped (e.g. which task to open).
  ...(n.extra ? { extra: n.extra } : {}),
  // No `at` = show right away.
  ...(n.at ? { schedule: { at: n.at, allowWhileIdle: true } } : {}),
});

// App start, resume and Settings can all resync at once; interleaved
// cancel/schedule calls could cancel alarms another call just set. Run in turn.
let queue = Promise.resolve();
const serial = (fn) => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};

// notifications: [{ id, title, body, at: Date }]
export function replaceScheduled(ids, notifications) {
  if (!isNative()) return Promise.resolve({ scheduled: 0, preview: true });
  return serial(() => doReplace(ids, notifications));
}

async function doReplace(ids, notifications) {
  if (ids.length) await LN.cancel({ notifications: ids.map((id) => ({ id })) });
  // Mizan runs beside Assist for now: its reminders stay off until switched on in Settings,
  // so the phone doesn't get every reminder twice.
  if (!getData('mizan')?.notify) return { scheduled: 0, off: true };
  const future = notifications.filter((n) => n.at.getTime() > Date.now());
  if (!future.length) return { scheduled: 0 };
  if (!(await ensurePermission())) return { scheduled: 0, denied: true };
  await ensureChannel();
  const exact = await exactAllowed();
  await LN.schedule({ notifications: future.map((n) => toNative(n, exact)) });
  return { scheduled: future.length, exact };
}

// Each part is read on its own, so one failing call shows its error in
// Settings instead of blanking the whole card.
export async function notificationStatus() {
  if (!isNative()) return null;
  const st = { display: null, exact: null, pending: null, errors: {} };
  try {
    st.display = (await LN.checkPermissions()).display;
  } catch (e) {
    console.error('checkPermissions failed', e);
    st.errors.display = errText(e);
  }
  try {
    st.exact = (await LN.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch (e) {
    console.error('checkExactNotificationSetting failed', e);
    st.errors.exact = errText(e);
  }
  try {
    const { notifications } = await LN.getPending();
    st.pending = notifications
      .map((n) => ({ id: n.id, title: n.title, body: n.body, at: n.schedule?.at ? new Date(n.schedule.at) : null }))
      .sort((a, b) => (a.at?.getTime() || 0) - (b.at?.getTime() || 0));
  } catch (e) {
    console.error('getPending failed', e);
    st.errors.pending = errText(e);
  }
  return st;
}

// One notification right now (display path) and one in a minute (the alarm
// path real reminders use). Lock the phone to check the second one fires
// while idle.
export async function sendTestNotification() {
  try {
    if (!(await ensurePermission())) return { denied: true };
    await ensureChannel();
    const exact = await exactAllowed();
    await LN.cancel({ notifications: [{ id: TEST_NOW_ID }, { id: TEST_LATER_ID }] });
    await LN.schedule({
      notifications: [
        toNative({ id: TEST_NOW_ID, title: 'Assist test', body: 'Instant notification works.' }, false),
        toNative({ id: TEST_LATER_ID, title: 'Assist test (1 min)', body: 'Scheduled reminders work.', at: new Date(Date.now() + 60 * 1000) }, exact),
      ],
    });
    return { ok: true, exact };
  } catch (e) {
    console.error('Test notification failed', e);
    return { error: errText(e) };
  }
}

// Tapping a notification: onOpen(extra) with the data it was scheduled with.
export function onNotificationTap(onOpen) {
  if (!isNative()) return () => {};
  let handle = null;
  let removed = false;
  LN.addListener('localNotificationActionPerformed', (a) => {
    const extra = a?.notification?.extra;
    if (extra?.app) onOpen(extra);
  }).then((h) => { handle = h; if (removed) h.remove(); });
  return () => { removed = true; handle?.remove(); };
}

export async function openExactAlarmSetting() {
  return LN.changeExactNotificationSetting();
}
