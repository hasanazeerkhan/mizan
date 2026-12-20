// Settings: bring data across from Assist, back up, reminders, prayer-time options.
import { useRef, useState } from 'react';
import { Sheet, useToast, useConfirm } from '../shell/ui.jsx';
import { parseBackup, exportBackup } from '../core/backupIO.js';
import { setData, DEFAULTS, APP_KEYS } from '../core/store.js';
import { useMizan } from './data.js';
import { Switch } from './ui.jsx';
import { syncWfoReminders } from '../apps/wfo/reminders.js';
import { syncTimelineReminders } from '../apps/timeline/reminders.js';
import { syncSonReminders } from '../apps/son/reminders.js';
import { syncWifeReminders } from '../apps/wife/reminders.js';
import { syncTasks, runTaskMigration } from '../apps/tasks/tasks.js';

export const resyncAll = async () => {
  for (const f of [syncWfoReminders, syncTimelineReminders, syncSonReminders, syncWifeReminders, syncTasks]) {
    await f().catch((e) => console.error('Reminder sync failed', e));
  }
};

const LABEL = { holdwise: 'Holdwise', wfo: 'WFO', tasks: 'Tasks', timeline: 'Timeline', cricket: 'Cricket', son: 'Abdul Ahad', wife: 'Khadeeja', reflect: 'Reflect', mizan: 'Mizan' };

export default function SettingsSheet({ onClose, storageName }) {
  const [m, update, patch] = useMizan();
  const fileRef = useRef(null);
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) { toast(parsed.error); return; }
    const keys = APP_KEYS.filter((k) => parsed.apps[k]);
    const names = [...new Set(keys.map((k) => LABEL[k]).filter(Boolean))].join(', ');
    if (!(await confirm(`Bring in ${names || 'this backup'}? It replaces what Mizan has for those apps.`, { okLabel: 'Import', danger: false }))) return;
    setBusy(true);
    for (const k of keys) setData(k, { ...DEFAULTS[k], ...parsed.apps[k] });
    await runTaskMigration().catch(() => {});
    update((d) => ({ ...d, importedAt: new Date().toISOString() }));
    setBusy(false);
    toast('Assist data brought in');
  };

  const setNotify = async (on) => {
    update((d) => ({ ...d, notify: on }));
    setTimeout(() => resyncAll(), 50);
    toast(on ? 'Mizan reminders on. Turn them off in Assist to avoid doubles.' : 'Mizan reminders off');
  };

  return (
    <Sheet title="Mizan settings" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="mz-card" style={{ margin: 0, background: 'var(--t-indigo)', boxShadow: 'none' }}>
          <b style={{ fontFamily: 'var(--mz-serif)', fontSize: 18, fontWeight: 500 }}>Bring your Assist data</b>
          <p className="mz-muted" style={{ color: '#39405A' }}>In Assist, open Settings → Export backup and save the file. Then pick it here: WFO days and trains, Cricket, Holdwise, Tasks, Timeline and the rest come across.</p>
          <button className="mz-btn" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Bringing in…' : 'Import Assist backup'}</button>
          {m.importedAt && <p className="mz-muted">Last imported {new Date(m.importedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>}
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />
        </div>

        <div className="mz-row" style={{ borderTop: 0 }}>
          <div className="tx"><b>Reminders</b><span>Off while Assist is still installed, so you don't get everything twice</span></div>
          <Switch on={m.notify} onChange={setNotify} label="Mizan reminders" />
        </div>

        <div className="mz-row">
          <div className="tx"><b>Prayer card on the lock screen</b><span>Next prayer and "Have you prayed?" with On time / Late / Missed. Works even while Assist is installed.</span></div>
          <Switch on={!!m.prayerCard} onChange={(on) => { update((d) => ({ ...d, prayerCard: on })); toast(on ? 'Prayer card on: look at your lock screen' : 'Prayer card off'); }} label="Prayer card on the lock screen" />
        </div>

        <div className="mz-row">
          <div className="tx"><b>Prayer times</b><span>Calculation method</span></div>
          <select className="mz-input" style={{ width: 150 }} value={m.deen.method} onChange={(e) => patch('deen', (x) => ({ ...x, method: e.target.value }))}>
            <option value="Karachi">Karachi</option><option value="MuslimWorldLeague">Muslim World League</option><option value="Egyptian">Egyptian</option><option value="UmmAlQura">Umm al-Qura</option>
          </select>
        </div>
        <div className="mz-row">
          <div className="tx"><b>Asr</b><span>Juristic method</span></div>
          <select className="mz-input" style={{ width: 150 }} value={m.deen.school} onChange={(e) => patch('deen', (x) => ({ ...x, school: e.target.value }))}>
            <option value="shafi">Shafi'i</option><option value="hanafi">Hanafi</option>
          </select>
        </div>

        <button className="mz-btn soft" onClick={() => exportBackup().catch((e) => toast(e.message || 'Could not export'))}>Export Mizan backup</button>
        <p className="mz-muted" style={{ textAlign: 'center' }}>Mizan · storage: {storageName} · times follow your WFO plan (Chennai on office days, Trichy otherwise)</p>
      </div>
    </Sheet>
  );
}
