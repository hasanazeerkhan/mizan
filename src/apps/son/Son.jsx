// Son — vaccinations with reminders, health log (fever, doctor visits, allergies) and notes.
import { useEffect, useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, toISODate, parseISODate, formatDate } from '../../core/dates.js';
import { AppFrame, Sheet, Seg, useToast, useConfirm } from '../../shell/ui.jsx';
import { CalendarSheet } from '../../shell/DatePicker.jsx';
import { IconCalendar, IconCheck, IconPencil, IconTrash, IconMore, IconTimeline, IconSyringe, IconHeart, IconX, IconChevDown, IconChevUp } from '../../shell/icons.jsx';
import { syncSonReminders } from './reminders.js';
import {
  ageLabel, setChild, vaccineGroups, markGiven, markPending, saveVaccine, deleteVaccine, markPastGiven, markGroupGiven,
  addVisit, updateVisit, deleteVisit, addFever, updateFever, deleteFever,
  addAllergy, removeAllergy, newestFirst, notesToTimeline,
} from './logic.js';
import { MiniTimeline, MomentSheet } from '../../shell/MiniTimeline.jsx';
import { saveMoment, deleteMoment } from '../../core/miniTimeline.js';

const AHAD_EMOJI = ['⭐', '💬', '😄', '🏆', '🎂', '👣', '🦷', '🍼', '🏥', '📅', '✈️', '❤️', '✨'];

import { SON_NAME, SON_DOB } from './logic.js';
const DEFAULT_DOB = SON_DOB;
const short = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const daysTo = (iso, today) => Math.round((parseISODate(iso) - parseISODate(today)) / 86400000);
// "Tomorrow", "In 12 days", "In 5 months", "In 3 years"
const inLabel = (n) => {
  if (n === 1) return 'Tomorrow';
  if (n <= 60) return `In ${n} days`;
  const m = Math.round(n / 30.44);
  if (m < 24) return `In ${m} months`;
  return `In ${Math.round(n / 365.25)} years`;
};
const NEXT_VISITS = 3;

// A date chip that opens the calendar (with year jump).
function DateButton({ value, onChange, allowFuture = false, label }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="date-chip on" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)} aria-label={label}>
        <IconCalendar /><span>{short(value)}</span>
      </button>
      {open && (
        <CalendarSheet title={label} value={parseISODate(value).getTime()} allowFuture={allowFuture} yearJump
          onClose={() => setOpen(false)} onPick={(ms) => { onChange(toISODate(new Date(ms))); setOpen(false); }} />
      )}
    </>
  );
}

const sheetActions = (onSave, onDelete) => (
  <>
    {onDelete && <button type="button" className="sheet-icon" onClick={onDelete} aria-label="Delete"><IconTrash /></button>}
    <button type="button" className="sheet-icon primary" onClick={onSave} aria-label="Save"><IconCheck /></button>
  </>
);

// ---------- setup / edit details ----------
function ChildSheet({ child, first, onClose, onSave }) {
  const [name, setName] = useState(child?.name || SON_NAME);
  const [dob, setDob] = useState(child?.dob || DEFAULT_DOB);
  const [error, setError] = useState('');
  const save = () => (name.trim() ? onSave(name, dob) : setError('Add his name.'));
  return (
    <Sheet title={first ? 'Set up' : 'His details'} onClose={onClose} actions={sheetActions(save)}>
      <div className="field">
        <label htmlFor="son-name">Name</label>
        <input id="son-name" type="text" autoFocus maxLength={30} value={name} placeholder="His name" onChange={(e) => { setName(e.target.value); setError(''); }}
          onKeyDown={(e) => e.key === 'Enter' && save()} />
      </div>
      <div className="field">
        <span className="label">Date of birth</span>
        <DateButton value={dob} onChange={setDob} label="Date of birth" />
      </div>
      {error && <div className="form-error">{error}</div>}
      <p className="small muted" style={{ lineHeight: 1.5 }}>
        {first ? 'His vaccination schedule (IAP) is set up from this date. You can change any dose later.' : 'Changing the date of birth moves the scheduled doses with it.'}
      </p>
    </Sheet>
  );
}

// ---------- vaccines ----------
function statusPill(g, today) {
  if (g.state === 'done') return <span className="v-pill done">Given</span>;
  if (g.state === 'overdue') return <span className="v-pill late">Overdue</span>;
  if (g.state === 'today') return <span className="v-pill now">Today</span>;
  const n = daysTo(g.due, today);
  return <span className={'v-pill' + (n <= 7 ? ' soon' : '')}>{inLabel(n)}</span>;
}

function GroupCard({ g, today, onToggle, onEdit, onGroupGiven }) {
  return (
    <div className={'card v-group ' + g.state}>
      <div className="v-head">
        <div>
          <div className="v-label">{g.label}</div>
          <div className="small muted" style={{ fontWeight: 600 }}>{short(g.due)}</div>
        </div>
        {statusPill(g, today)}
      </div>
      <div className="v-list">
        {g.items.map((v) => (
          <div key={v.id} className={'tick-row v-row' + (v.given ? ' on' : '') + (v.skipped ? ' skipped' : '')}>
            <button type="button" className="tick-hit" aria-pressed={!!v.given} onClick={() => onToggle(v)}>
              <span className="tick"><IconCheck /></span>
              <span className="grow">
                {v.name}
                {(v.given || v.skipped) && <span className="v-meta">{v.given ? `Given ${formatDate(v.given, { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Skipped'}</span>}
              </span>
            </button>
            <button type="button" className="row-edit" onClick={() => onEdit(v)} aria-label={`Edit ${v.name}`}><IconPencil /></button>
          </div>
        ))}
      </div>
      {g.pending.length > 1 && g.due <= today && (
        <button type="button" className="chip" style={{ marginTop: 10 }} onClick={() => onGroupGiven(g)}>Mark all {g.pending.length} given…</button>
      )}
    </div>
  );
}

function VaccinesTab({ data, today, onToggle, onEdit, onGroupGiven, onPastGiven }) {
  const [showDone, setShowDone] = useState(false);
  const [showLater, setShowLater] = useState(false);
  const groups = vaccineGroups(data.vaccines, today);
  const open = groups.filter((g) => g.state !== 'done');
  // Overdue and today always show; then the next few visits; the rest fold away.
  const urgent = open.filter((g) => g.state !== 'upcoming');
  const upcoming = open.filter((g) => g.state === 'upcoming');
  const next = upcoming.slice(0, NEXT_VISITS);
  const later = upcoming.slice(NEXT_VISITS);
  const done = groups.filter((g) => g.state === 'done');
  const overdue = groups.filter((g) => g.state === 'overdue').reduce((n, g) => n + g.pending.length, 0);
  return (
    <>
      {overdue > 0 && (
        <div className="banner warn">
          <b>{overdue} earlier dose{overdue === 1 ? ' isn’t' : 's aren’t'} marked.</b> Already given?
          <button type="button" className="btn" style={{ marginTop: 10 }} onClick={onPastGiven}>Mark all as given (on their due dates)</button>
        </div>
      )}
      {[...urgent, ...next].map((g) => <GroupCard key={g.due} g={g} today={today} onToggle={onToggle} onEdit={onEdit} onGroupGiven={onGroupGiven} />)}
      {later.length > 0 && (
        <>
          <button type="button" className="group-toggle" onClick={() => setShowLater(!showLater)}>
            Later · {later.length} visit{later.length === 1 ? '' : 's'} up to {later[later.length - 1].label} {showLater ? <IconChevUp /> : <IconChevDown />}
          </button>
          {showLater && later.map((g) => <GroupCard key={g.due} g={g} today={today} onToggle={onToggle} onEdit={onEdit} onGroupGiven={onGroupGiven} />)}
        </>
      )}
      {done.length > 0 && (
        <>
          <button type="button" className="group-toggle" onClick={() => setShowDone(!showDone)}>
            Given · {done.length} visit{done.length === 1 ? '' : 's'} {showDone ? <IconChevUp /> : <IconChevDown />}
          </button>
          {showDone && done.slice().reverse().map((g) => <GroupCard key={g.due} g={g} today={today} onToggle={onToggle} onEdit={onEdit} onGroupGiven={onGroupGiven} />)}
        </>
      )}
      <p className="small muted" style={{ textAlign: 'center', lineHeight: 1.5 }}>
        Based on the IAP schedule; follow your paediatrician's advice. Tap ✏️ to change a date, skip or delete a dose. Reminders: 9 am a week before and on the day.
      </p>
    </>
  );
}

function VaccineSheet({ v, onClose, onSave, onDelete }) {
  const today = todayISO();
  const [f, setF] = useState(v ? { ...v, status: v.given ? 'given' : v.skipped ? 'skipped' : 'pending' } : { name: '', due: today, given: null, status: 'pending' });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  const save = () => {
    if (!f.name.trim()) return setError('Add the vaccine name.');
    onSave({ ...f, given: f.status === 'given' ? (f.given || today) : null, skipped: f.status === 'skipped' });
  };
  return (
    <Sheet title={v ? 'Edit dose' : 'Add a dose'} onClose={onClose} actions={sheetActions(save, v && onDelete)}>
      <div className="field">
        <label htmlFor="v-name">Vaccine</label>
        <input id="v-name" type="text" maxLength={50} value={f.name} autoFocus={!v} placeholder="e.g. Influenza" onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <span className="label">Due on</span>
        <DateButton value={f.due} onChange={(due) => set({ due })} allowFuture label="Due date" />
      </div>
      <div className="field">
        <Seg options={[['pending', 'Not yet'], ['given', 'Given'], ['skipped', 'Skipped']]} value={f.status} onChange={(status) => set({ status })} />
      </div>
      {f.status === 'given' && (
        <div className="field">
          <span className="label">Given on</span>
          <DateButton value={f.given || today} onChange={(given) => set({ given })} label="Given on" />
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

// Ask when a dose (or a whole visit) was given: due date, today or another day.
function GivenSheet({ title, due, today, onClose, onPick }) {
  const [picking, setPicking] = useState(false);
  const dueDone = due <= today;
  return (
    <Sheet title="Given on" onClose={onClose}>
      <p className="small muted" style={{ marginTop: -8, marginBottom: 12, fontWeight: 600 }}>{title}</p>
      <div className="menu-list">
        {dueDone && due !== today && <button onClick={() => onPick(due)}><span className="tile sm brand"><IconCalendar /></span>On its due date · {short(due)}</button>}
        <button onClick={() => onPick(today)}><span className="tile sm brand"><IconCheck /></span>Today · {short(today)}</button>
        <button onClick={() => setPicking(true)}><span className="tile sm brand"><IconPencil /></span>Other date…</button>
      </div>
      {picking && (
        <CalendarSheet title="Given on" value={parseISODate(dueDone ? due : today).getTime()} yearJump
          onClose={() => setPicking(false)} onPick={(ms) => { setPicking(false); onPick(toISODate(new Date(ms))); }} />
      )}
    </Sheet>
  );
}

// ---------- health ----------
const fmtWhen = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function HealthTab({ data, onAllergy, onRemoveAllergy, onEditFever, onEditVisit }) {
  const [text, setText] = useState('');
  const fevers = newestFirst(data.fevers, 'at');
  const visits = newestFirst(data.visits);
  return (
    <>
      <div className="card">
        <div className="card-title"><h2>Allergies</h2></div>
        {data.allergies.length > 0 ? (
          <div className="suggest" style={{ marginBottom: 10 }}>
            {data.allergies.map((a) => (
              <span key={a} className="allergy">{a}<button type="button" onClick={() => onRemoveAllergy(a)} aria-label={`Remove ${a}`}><IconX /></button></span>
            ))}
          </div>
        ) : <p className="small muted" style={{ marginBottom: 10 }}>None noted.</p>}
        <div className="row" style={{ gap: 8 }}>
          <input className="input" style={{ flex: 1 }} value={text} placeholder="Add an allergy" onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) { onAllergy(text); setText(''); } }} />
          <button type="button" className="chip" disabled={!text.trim()} onClick={() => { onAllergy(text); setText(''); }}>Add</button>
        </div>
      </div>

      <div className="group-heading">Fever log</div>
      {fevers.length === 0 ? <p className="small muted">Nothing logged. Tap + to log a fever.</p> : (
        <div className="list">
          {fevers.map((f) => (
            <button key={f.id} className="item" onClick={() => onEditFever(f)}>
              <div className="grow">
                <div className="row between"><span className="title">{f.temp ? `${f.temp}°F` : 'Fever'}</span><span className="small muted">{fmtWhen(f.at)}</span></div>
                {(f.medicine || f.dose) && <div className="meta">{[f.medicine, f.dose].filter(Boolean).join(' · ')}</div>}
                {f.notes && <p>{f.notes}</p>}
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="group-heading">Doctor visits</div>
      {visits.length === 0 ? <p className="small muted">No visits yet. Tap + to add one.</p> : (
        <div className="list">
          {visits.map((v) => (
            <button key={v.id} className="item" onClick={() => onEditVisit(v)}>
              <div className="grow">
                <div className="row between"><span className="title">{v.reason || 'Visit'}</span><span className="small muted">{formatDate(v.date)}</span></div>
                {v.doctor && <div className="meta">{v.doctor}</div>}
                {v.notes && <p>{v.notes}</p>}
              </div>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function FeverSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { at: nowLocal(), temp: '', medicine: '', dose: '', notes: '' });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  return (
    <Sheet title={item ? 'Edit fever' : 'Log a fever'} onClose={onClose} actions={sheetActions(() => onSave(f), item && onDelete)}>
      <div className="grid2">
        <div className="field"><label htmlFor="f-at">When</label><input id="f-at" className="input" type="datetime-local" value={f.at} onChange={(e) => e.target.value && set({ at: e.target.value })} /></div>
        <div className="field"><label htmlFor="f-temp">Temp (°F)</label><input id="f-temp" type="number" inputMode="decimal" step="0.1" value={f.temp} placeholder="100.4" onChange={(e) => set({ temp: e.target.value })} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label htmlFor="f-med">Medicine given</label><input id="f-med" type="text" value={f.medicine} placeholder="Optional" onChange={(e) => set({ medicine: e.target.value })} /></div>
        <div className="field"><label htmlFor="f-dose">Dose</label><input id="f-dose" type="text" value={f.dose} placeholder="e.g. 2.5 ml" onChange={(e) => set({ dose: e.target.value })} /></div>
      </div>
      <div className="field"><label htmlFor="f-notes">Notes</label><textarea id="f-notes" rows={2} value={f.notes} placeholder="Optional" onChange={(e) => set({ notes: e.target.value })} /></div>
    </Sheet>
  );
}

function VisitSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { date: todayISO(), doctor: '', reason: '', notes: '' });
  const set = (p) => setF((x) => ({ ...x, ...p }));
  return (
    <Sheet title={item ? 'Edit visit' : 'Doctor visit'} onClose={onClose} actions={sheetActions(() => onSave(f), item && onDelete)}>
      <div className="field"><span className="label">Date</span><DateButton value={f.date} onChange={(date) => set({ date })} label="Visit date" /></div>
      <div className="field"><label htmlFor="vi-reason">Reason</label><input id="vi-reason" type="text" autoFocus={!item} value={f.reason} placeholder="e.g. Cold and cough" onChange={(e) => set({ reason: e.target.value })} /></div>
      <div className="field"><label htmlFor="vi-doc">Doctor</label><input id="vi-doc" type="text" value={f.doctor} placeholder="Optional" onChange={(e) => set({ doctor: e.target.value })} /></div>
      <div className="field"><label htmlFor="vi-notes">Notes</label><textarea id="vi-notes" rows={2} value={f.notes} placeholder="Advice, medicines prescribed…" onChange={(e) => set({ notes: e.target.value })} /></div>
    </Sheet>
  );
}

// ---------- the app ----------
export default function Son({ onBack }) {
  const [data, setData] = useData('son');
  const [tab, setTab] = useState('timeline');
  const [sheet, setSheet] = useState(null);
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();

  useEffect(() => { if (!data.child && !sheet) setSheet({ kind: 'child', first: true }); }, [data.child]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (data.notes?.length) setData((s) => notesToTimeline(s)); }, [data.notes?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    window.__assistBack = () => { if (tab !== 'timeline') { setTab('timeline'); return true; } return false; };
    return () => { window.__assistBack = null; };
  });

  // Vaccine changes reschedule reminders.
  const commitVaccines = async (next, message) => {
    setData(next);
    const res = await syncSonReminders().catch(() => null);
    toast(res?.denied ? 'Saved. Turn on notifications for Assist to get reminders.' : message);
  };
  const close = () => setSheet(null);
  const remove = async (what, fn) => { if (await confirm(`Delete this ${what}?`)) { setData(fn); close(); toast('Deleted'); } };

  const name = data.child?.name || SON_NAME;
  return (
    <AppFrame
      title={name}
      subtitle={data.child ? `${ageLabel(data.child.dob, today)} old` : 'Vaccines, health & notes'}
      accent="var(--son)" accentSoft="var(--son-soft)"
      onBack={onBack}
      right={data.child && <button className="icon-btn" aria-label="His details" onClick={() => setSheet({ kind: 'child' })}><IconMore /></button>}
      hideNav={!data.child}
      tabs={[
        { id: 'timeline', label: 'Timeline', icon: <IconTimeline /> },
        { id: 'vaccines', label: 'Vaccines', icon: <IconSyringe /> },
        { id: 'health', label: 'Health', icon: <IconHeart /> },
      ]}
      tab={tab} onTab={(t) => { setTab(t); window.scrollTo(0, 0); }}
      onAdd={() => setSheet(tab === 'vaccines' ? { kind: 'vaccine' } : tab === 'timeline' ? { kind: 'moment' } : { kind: 'healthPick' })}
    >
      {!data.child ? (
        <div className="empty">Add his name and date of birth to set up his vaccination schedule.
          <button className="btn" style={{ marginTop: 14 }} onClick={() => setSheet({ kind: 'child', first: true })}>Set up</button>
        </div>
      ) : (
        <>
          {tab === 'vaccines' && (
            <VaccinesTab data={data} today={today}
              onToggle={(v) => (v.given ? commitVaccines(markPending(data, v.id), `${v.name} unmarked`) : setSheet({ kind: 'given', ids: [v.id], due: v.due, title: v.name }))}
              onEdit={(v) => setSheet({ kind: 'vaccine', item: v })}
              onGroupGiven={(g) => setSheet({ kind: 'given', group: g.due, due: g.due, title: `${g.label} · ${g.pending.length} doses` })}
              onPastGiven={() => commitVaccines(markPastGiven(data, today), 'Earlier doses marked as given')}
            />
          )}
          {tab === 'health' && (
            <HealthTab data={data}
              onAllergy={(t) => setData((s) => addAllergy(s, t))}
              onRemoveAllergy={(a) => setData((s) => removeAllergy(s, a))}
              onEditFever={(item) => setSheet({ kind: 'fever', item })}
              onEditVisit={(item) => setSheet({ kind: 'visit', item })}
            />
          )}
          {tab === 'timeline' && (
            <MiniTimeline entries={data.timeline || []} onOpen={(item) => setSheet({ kind: 'moment', item })} onAdd={() => setSheet({ kind: 'moment' })}
              ageOf={(d) => (d < data.child.dob ? '' : d === data.child.dob ? 'born' : ageLabel(data.child.dob, d))}
              emptyText="His firsts, funny things he says, birthdays and little moments, each with his age at the time." />
          )}
        </>
      )}

      {sheet?.kind === 'child' && (
        <ChildSheet child={data.child} first={sheet.first}
          onClose={() => (data.child ? close() : onBack())}
          onSave={(n, dob) => { close(); commitVaccines(setChild(data, n, dob), data.child ? 'Updated' : `Schedule ready for ${n.trim()}`); }} />
      )}
      {sheet?.kind === 'given' && (
        <GivenSheet title={sheet.title} due={sheet.due} today={today} onClose={close}
          onPick={(on) => {
            close();
            const next = sheet.group ? markGroupGiven(data, sheet.group, on) : sheet.ids.reduce((s, id) => markGiven(s, id, on), data);
            commitVaccines(next, `Given on ${formatDate(on, { day: 'numeric', month: 'short', year: 'numeric' })}`);
          }} />
      )}
      {sheet?.kind === 'vaccine' && (
        <VaccineSheet v={sheet.item} onClose={close}
          onSave={(f) => { close(); commitVaccines(saveVaccine(data, f), sheet.item ? 'Updated' : 'Dose added'); }}
          onDelete={async () => { if (await confirm(`Delete ${sheet.item.name}?`, { desc: 'It is removed from his schedule.' })) { close(); commitVaccines(deleteVaccine(data, sheet.item.id), 'Dose deleted'); } }} />
      )}
      {sheet?.kind === 'healthPick' && (
        <Sheet title="Add to health" onClose={close}>
          <div className="menu-list">
            <button onClick={() => setSheet({ kind: 'fever' })}><span className="tile sm coral">🌡️</span>Log a fever</button>
            <button onClick={() => setSheet({ kind: 'visit' })}><span className="tile sm brand">🩺</span>Doctor visit</button>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Allergies are added on the Health tab itself.</p>
        </Sheet>
      )}
      {sheet?.kind === 'fever' && (
        <FeverSheet item={sheet.item} onClose={close}
          onSave={(f) => { setData((s) => (sheet.item ? updateFever(s, sheet.item.id, f) : addFever(s, f))); close(); toast('Saved'); }}
          onDelete={() => remove('entry', (s) => deleteFever(s, sheet.item.id))} />
      )}
      {sheet?.kind === 'visit' && (
        <VisitSheet item={sheet.item} onClose={close}
          onSave={(f) => { setData((s) => (sheet.item ? updateVisit(s, sheet.item.id, f) : addVisit(s, f))); close(); toast('Saved'); }}
          onDelete={() => remove('visit', (s) => deleteVisit(s, sheet.item.id))} />
      )}
      {sheet?.kind === 'moment' && (
        <MomentSheet item={sheet.item} presets={AHAD_EMOJI} onClose={close}
          onSave={(f) => { close(); commitVaccines({ ...data, timeline: saveMoment(data.timeline || [], f) }, sheet.item ? 'Updated' : 'Added to his timeline'); }}
          onDelete={async () => { if (await confirm('Delete this from his timeline?')) { close(); commitVaccines({ ...data, timeline: deleteMoment(data.timeline || [], sheet.item.id) }, 'Deleted'); } }} />
      )}
    </AppFrame>
  );
}
