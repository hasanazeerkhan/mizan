// Keeps the phone's scheduled WFO notifications (planning, booking opens,
// "did you book?") in step with the plan. Recomputed on every change and app open.
import { getData, setData } from '../../core/store.js';
import { isNative } from '../../core/platform.js';
import { replaceScheduled } from '../../core/notify.js';
import { wfoNotifications } from './logic.js';

export async function syncWfoReminders() {
  const data = getData('wfo');
  const next = wfoNotifications(data);
  if (!isNative()) return { scheduled: next.length, preview: true };
  const res = await replaceScheduled(data.reminderIds || [], next);
  setData('wfo', (d) => ({ ...d, reminderIds: res.denied ? [] : next.map((n) => n.id) }));
  return res;
}
