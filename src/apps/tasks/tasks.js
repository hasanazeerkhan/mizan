// Keeps the phone's Tasks notifications in step with the list, and runs the
// one-time Checklist / Reminders / Blood conversion.
// syncTasks runs on every change and every app start/resume.
import { getData, setData } from '../../core/store.js';
import { isNative } from '../../core/platform.js';
import { replaceScheduled } from '../../core/notify.js';
import { taskNotifications } from './logic.js';
import { migrateAll } from './migrate.js';

export async function syncTasks() {
  const data = getData('tasks');
  const next = taskNotifications(data.items);
  if (!isNative()) return { scheduled: next.length, preview: true };
  const res = await replaceScheduled(data.reminderIds || [], next);
  setData('tasks', (d) => ({ ...d, reminderIds: res.denied ? [] : next.map((n) => n.id) }));
  return res;
}

// Convert old Checklist / Reminders / Blood data (start-up and after a restore). The old
// Reminders and Blood notifications are cancelled so nothing fires twice.
export async function runTaskMigration() {
  const before = getData('tasks');
  const { tasks, cancelIds } = migrateAll(before, { checklist: getData('checklist'), reminders: getData('reminders'), blood: getData('blood') });
  if (tasks !== before) setData('tasks', tasks);
  if (cancelIds.length) {
    if (isNative()) await replaceScheduled(cancelIds, []).catch((e) => console.error('Cancelling old notifications failed', e));
    if (getData('reminders')?.reminderIds?.length) setData('reminders', (d) => ({ ...d, reminderIds: [] }));
  }
}
