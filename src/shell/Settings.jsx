import { useEffect, useRef, useState } from 'react';
import { useData } from '../core/store.js';
import { isNative } from '../core/platform.js';
import { exportBackup, restoreBackup, parseBackup, runAutoBackupIfDue } from '../core/backupIO.js';
import { AUTO_BACKUP_EVERY_DAYS } from '../core/backup.js';
import { useToast, useConfirm } from './ui.jsx';
import { IconBack } from './icons.jsx';
import { notificationStatus, sendTestNotification, openExactAlarmSetting, ensurePermission } from '../core/notify.js';
import { syncWfoReminders } from '../apps/wfo/reminders.js';
import { syncTimelineReminders } from '../apps/timeline/reminders.js';
import { syncSonReminders } from '../apps/son/reminders.js';
import { syncWifeReminders } from '../apps/wife/reminders.js';
import { syncTasks, runTaskMigration } from '../apps/tasks/tasks.js';

export default function Settings({ onBack, storageName }) {
  const [meta] = useData('meta');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const toast = useToast();
  const confirm = useConfirm();

  const last = meta.lastAutoBackup ? new Date(meta.lastAutoBackup) : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="back-btn" onClick={onBack} aria-label="Back"><IconBack /></button>
        <div className="tb-text"><h1>Settings</h1><div className="sub">Backup & reminders</div></div>
      </header>
      <main className="screen home">
        <div className="card">
          <h2>Backup</h2>
          <p className="small muted" style={{ lineHeight: 1.5, marginBottom: 12 }}>
            Everything in Assist (Reflect, Holdwise, WFO Planner, Tasks (with blood donations), Timeline, Abdul Ahad, Khadeeja and Cricket) is saved as one JSON file. You can also import a Second Look backup here — it goes into Reflect.
            A backup is saved automatically every {AUTO_BACKUP_EVERY_DAYS} days to <b>Documents/Assist</b> on your phone (the last 4 are kept).
          </p>
          <div className="stat" style={{ marginBottom: 12 }}>
            <div className="label">Last automatic backup</div>
            <div className="value" style={{ fontSize: 15 }}>
              {last ? last.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : isNative() ? 'Not yet' : 'Only runs in the Android app'}
            </div>
          </div>
          <div className="list">
            <button className="btn" disabled={busy} onClick={async () => {
              setBusy(true);
              try { toast(`Exported ${await exportBackup()}`); } catch (e) { toast(e.message || 'Export failed'); }
              setBusy(false);
            }}>Export backup now</button>
            {isNative() && (
              <button className="btn ghost" disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  const name = await runAutoBackupIfDue(new Date(), true);
                  toast(`Saved ${name}`);
                } catch (e) { toast(e.message || 'Backup failed'); }
                setBusy(false);
              }}>Save to Documents/Assist now</button>
            )}
            <button className="btn ghost" onClick={() => fileRef.current?.click()}>Restore / import a backup file</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              const parsed = parseBackup(await file.text());
              if (!parsed.ok) return toast(parsed.error);
              const r = parsed.apps.reflect;
              const desc = parsed.partial
                ? `Second Look backup with ${r.domains.length} section(s) and ${r.entries.length} entries. It replaces what's in Reflect; your other apps are not touched.`
                : 'This replaces everything in Assist: Reflect, Holdwise, WFO Planner, Tasks, Timeline, Abdul Ahad, Khadeeja and Cricket.';
              if (!(await confirm(parsed.partial ? 'Import into Reflect?' : 'Restore this backup?', { desc, okLabel: parsed.partial ? 'Import' : 'Restore' }))) return;
              restoreBackup(parsed);
              // An older backup may still hold Checklist / Reminders / Blood data: convert it.
              if (!parsed.partial) await runTaskMigration().catch(() => {});
              if (!parsed.partial) {
                await syncWfoReminders().catch(() => {});
                await syncTimelineReminders().catch(() => {});
                await syncSonReminders().catch(() => {});
                await syncWifeReminders().catch(() => {});
    await syncTasks().catch(() => {});
              }
              toast(parsed.partial ? 'Second Look data imported into Reflect' : 'Backup restored');
            }} />
          </div>
        </div>
        <NotificationsCard />
        <div className="card">
          <h2>About</h2>
          <p className="small muted" style={{ lineHeight: 1.6 }}>
            Assist 1.0 · Personal app for Hasan<br />
            Storage: {storageName === 'sqlite' ? 'on-device SQLite' : 'browser storage (preview)'}<br />
            Works offline. Only Holdwise uses the internet: Trichy rates from Goodreturns and the fund NAV from mfapi.in.
          </p>
        </div>
      </main>
    </div>
  );
}

function NotificationsCard() {
  const toast = useToast();
  const [st, setSt] = useState(null);
  const [open, setOpen] = useState(false);
  const load = () => notificationStatus().then(setSt).catch((e) => {
    console.error('Notification status failed', e);
    setSt({ display: null, exact: null, pending: null, errors: { all: e?.message || String(e) } });
  });
  useEffect(() => { load(); }, []);
  if (!isNative()) {
    return (
      <div className="card">
        <h2>Notifications</h2>
        <p className="small muted">Only in the Android app.</p>
      </div>
    );
  }
  const resync = async () => {
    await syncWfoReminders().catch(() => {});
    await syncTimelineReminders().catch(() => {});
    await syncSonReminders().catch(() => {});
    await syncWifeReminders().catch(() => {});
    await syncTasks().catch(() => {});
    await load();
  };
  const fmt = (d) => d?.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const err = (key) => st?.errors?.[key] || st?.errors?.all;
  const Err = ({ k }) => <span className="small down" style={{ maxWidth: '60%', textAlign: 'right' }}>{err(k)}</span>;
  return (
    <div className="card">
      <h2>Notifications</h2>
      <div className="list" style={{ marginBottom: 12 }}>
        <div className="row between">
          <span>Allowed</span>
          {!st ? <span className="muted">Checking…</span>
            : err('display') ? <Err k="display" />
            : st.display === 'granted' ? <b className="up">Yes</b> : (
            <button className="chip" onClick={async () => {
              await ensurePermission().catch((e) => toast(e?.message || 'Permission request failed'));
              await resync();
            }}>Allow</button>
          )}
        </div>
        <div className="row between">
          <span>On-time delivery<span className="small muted" style={{ display: 'block' }}>Android "Alarms & reminders"</span></span>
          {!st ? <span className="muted">Checking…</span>
            : err('exact') ? <Err k="exact" />
            : st.exact ? <b className="up">On</b> : (
            <button className="chip" onClick={async () => {
              await openExactAlarmSetting().catch((e) => toast(e?.message || 'Could not open the setting'));
              await resync();
            }}>Turn on</button>
          )}
        </div>
        <div className="row between">
          <span>Scheduled</span>
          {!st ? <span className="muted">Checking…</span>
            : err('pending') ? <Err k="pending" />
            : <button className="chip" onClick={() => setOpen(!open)}>{st.pending.length} {open ? '▲' : '▼'}</button>}
        </div>
      </div>
      {open && st?.pending && (
        <div className="list small" style={{ marginBottom: 12 }}>
          {st.pending.slice(0, 15).map((n) => (
            <div key={n.id}><b>{fmt(n.at)}</b> · {n.title}<div className="muted">{n.body}</div></div>
          ))}
          {!st.pending.length && <div className="muted">Nothing scheduled right now.</div>}
        </div>
      )}
      {st && st.exact === false && (
        <p className="small muted" style={{ lineHeight: 1.5, marginBottom: 12 }}>
          Without on-time delivery Android may delay reminders. If they still don't show, set Assist's battery usage to "Unrestricted".
        </p>
      )}
      <div className="grid2">
        <button className="btn ghost" onClick={async () => {
          const r = await sendTestNotification().catch((e) => ({ error: e?.message || 'failed' }));
          toast(r.denied ? 'Notifications are blocked for Assist'
            : r.error ? `Couldn't schedule: ${r.error}`
            : r.exact ? 'Sent one now and one in 1 minute — lock the phone to check'
            : 'Sent one now; the 1-minute one may be late (on-time delivery is off)');
          load();
        }}>Send a test</button>
        <button className="btn ghost" onClick={async () => { await resync(); toast('Reminders rescheduled'); }}>Reschedule all</button>
      </div>
    </div>
  );
}
