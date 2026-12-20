import { createRoot } from 'react-dom/client';
import './emoji.css';
import './styles.css';
import Mizan from './mizan/Mizan.jsx';
import { initStore } from './core/store.js';
import { runAutoBackupIfDue } from './core/backupIO.js';
import { isNative } from './core/platform.js';
import { initNotifications } from './core/notify.js';
import { syncWfoReminders } from './apps/wfo/reminders.js';
import { syncTimelineReminders } from './apps/timeline/reminders.js';
import { syncSonReminders } from './apps/son/reminders.js';
import { syncWifeReminders } from './apps/wife/reminders.js';
import { syncTasks, runTaskMigration } from './apps/tasks/tasks.js';

async function start() {
  const storageName = await initStore();
  // Old Checklist / Reminders / Blood data moves into Tasks (once).
  await runTaskMigration().catch((e) => console.error('Tasks migration failed', e));
  createRoot(document.getElementById('root')).render(<Mizan storageName={storageName} />);

  // Weekly automatic backup, checked every time the app opens or resumes.
  const backup = () => runAutoBackupIfDue().catch((e) => console.error('Auto backup failed', e));
  // Reminders are recomputed on every open/resume, so time-based ones (WFO
  // planning nudges, evening digests) always reflect the current plan.
  const reminders = async () => {
    await initNotifications().catch((e) => console.error('Notification channel setup failed', e));
    await syncWfoReminders().catch((e) => console.error('WFO reminder sync failed', e));
    await syncTimelineReminders().catch((e) => console.error('Timeline reminder sync failed', e));
    await syncSonReminders().catch((e) => console.error('Son reminder sync failed', e));
    await syncWifeReminders().catch((e) => console.error('Khadeeja reminder sync failed', e));
    await syncTasks().catch((e) => console.error('Tasks sync failed', e));
  };
  // Answers given on the lock-screen prayer card come into Deen, then the card is rebuilt.
  const card = async () => {
    const { takeCardMarks, syncPrayerCard } = await import('./mizan/prayerCard.js');
    await takeCardMarks();
    await syncPrayerCard();
  };
  backup();
  reminders();
  card();
  if (isNative()) {
    const { App: CapApp } = await import('@capacitor/app');
    CapApp.addListener('resume', () => { backup(); reminders(); card(); });
  }
}

start();
