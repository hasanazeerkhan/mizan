// Keeps the phone's reminders for Khadeeja (appointments, medicines, period) in step.
import { getData, setData } from '../../core/store.js';
import { isNative } from '../../core/platform.js';
import { replaceScheduled } from '../../core/notify.js';
import { wifeNotifications } from './logic.js';

export async function syncWifeReminders() {
  const data = getData('wife');
  const next = wifeNotifications(data);
  if (!isNative()) return { scheduled: next.length, preview: true };
  const res = await replaceScheduled(data.reminderIds || [], next);
  setData('wife', (d) => ({ ...d, reminderIds: res.denied ? [] : next.map((n) => n.id) }));
  return res;
}
