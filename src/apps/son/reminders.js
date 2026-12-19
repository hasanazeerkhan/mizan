// Keeps the phone's vaccination reminders in step with the schedule.
import { getData, setData } from '../../core/store.js';
import { isNative } from '../../core/platform.js';
import { replaceScheduled } from '../../core/notify.js';
import { sonNotifications } from './logic.js';

export async function syncSonReminders() {
  const data = getData('son');
  const next = sonNotifications(data);
  if (!isNative()) return { scheduled: next.length, preview: true };
  const res = await replaceScheduled(data.reminderIds || [], next);
  setData('son', (d) => ({ ...d, reminderIds: res.denied ? [] : next.map((n) => n.id) }));
  return res;
}
