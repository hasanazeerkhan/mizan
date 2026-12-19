// Keeps the phone's Timeline reminders in step with entries that have the bell on.
import { getData, setData } from '../../core/store.js';
import { isNative } from '../../core/platform.js';
import { replaceScheduled } from '../../core/notify.js';
import { timelineNotifications } from './logic.js';

export async function syncTimelineReminders() {
  const data = getData('timeline');
  const next = timelineNotifications(data.entries);
  if (!isNative()) return { scheduled: next.length, preview: true };
  const res = await replaceScheduled(data.reminderIds || [], next);
  setData('timeline', (d) => ({ ...d, reminderIds: res.denied ? [] : next.map((n) => n.id) }));
  return res;
}
