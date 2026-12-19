// Task sheet ("Create task" + task details / edit, laid out like the mockups) and the "mark done" sheet for repeating tasks.
import { useEffect, useState } from 'react';
import { useData, setData as setStore } from '../../core/store.js';
import { todayISO, parseISODate, toISODate, formatDate, daysBetween } from '../../core/dates.js';
import { Sheet, SheetActions, Seg, useToast, useConfirm } from '../../shell/ui.jsx';
import { CalendarSheet, DateChip } from '../../shell/DatePicker.jsx';
import { IconCheck, IconCalendar, IconX, IconChevDown, IconPlus, IconRepeat, IconCheckSquare } from '../../shell/icons.jsx';
import { syncTasks } from './tasks.js';
import { STATUSES, STATUS_LABEL, addTask, updateTask, setStatus, deleteTask, setLists, markRepeatDone, timeLabel, inr, activityText, whenText, dueLabel } from './logic.js';
import { PRESETS, EMOJIS, REMIND_OPTIONS, nextDue, repeatLabel, cleanRepeat } from './repeat.js';
import { blockFromMaster, listProgress, addToMaster, ownBlock, addOwnItem, removeOwnItem, toggleItem } from './checklists.js';
import { Blocks, MasterPicker, NoteChecklist } from './Checklists.jsx';
import { BLOOD_DAYS, donations, donationStats, hospitalSuggestions, logDonation, removeDonation, eligibleOn } from './blood.js';

// Save to the store, then resync this app's notifications.
export function commit(update) {
  setStore('tasks', (d) => update(d));
  syncTasks().catch((e) => console.error('Tasks sync failed', e));
}

const OFF = { kind: 'off', every: 28, from: 'done', remind: 'day' };
const formOf = (t, due, status = 'todo') => ({
  title: t?.title || '', emoji: t?.emoji || '', description: t?.description || '', due: t?.due || due,
  time: t?.time || '', amount: t?.amount ?? '', status: t?.status || status,
  repeat: t?.repeat ? { ...OFF, ...t.repeat } : OFF, lists: t ? null : [], kind: t?.kind || '',
});
const KEYS = ['title', 'emoji', 'description', 'due', 'time', 'amount'];
const repeatKey = (r) => JSON.stringify(r.kind === 'off' ? null : cleanRepeat(r, '2000-01-01'));
const sameForm = (a, b) => KEYS.every((k) => String(a[k] ?? '').trim() === String(b[k] ?? '').trim()) && repeatKey(a.repeat) === repeatKey(b.repeat);
const toFields = (f) => ({ ...f, repeat: f.repeat.kind === 'off' ? null : f.repeat });

function RepeatFields({ f, set, isNew }) {
  const r = f.repeat;
  const setR = (patch) => set({ repeat: { ...r, ...patch } });
  const applyPreset = (p) => {
    set({
      emoji: p.emoji,
      title: f.title.trim() ? f.title : p.title,
      repeat: p.repeat ? { ...OFF, ...p.repeat } : { ...r, remind: 'day' },
    });
  };
  return (
    <div className="field tk-repeat">
      <span className="label">Repeat</span>
      <Seg value={r.kind} onChange={(kind) => setR({ kind })} options={[['off', 'Off'], ['days', 'Every N days'], ['monthly', 'Monthly']]} />
      {r.kind !== 'off' && (
        <>
          {isNew && (
            <div className="chips no-swipe" style={{ marginTop: 4 }}>
              {PRESETS.map((p) => (
                <button type="button" key={p.id} className="chip" onClick={() => applyPreset(p)}>{p.emoji} {p.label}</button>
              ))}
            </div>
          )}
          {r.kind === 'days' && (
            <>
              <div className="stepper" style={{ marginTop: 4 }}>
                <button type="button" onClick={() => setR({ every: Math.max(1, (Number(r.every) || 1) - 1) })} aria-label="Fewer days">−</button>
                <input type="number" inputMode="numeric" min={1} className="input" value={r.every} aria-label="Every how many days" onChange={(e) => setR({ every: e.target.value })} />
                <button type="button" onClick={() => setR({ every: (Number(r.every) || 0) + 1 })} aria-label="More days">+</button>
                <span className="small muted">days</span>
              </div>
              <span className="label" style={{ marginTop: 4 }}>Next date counts from</span>
              <Seg value={r.from} onChange={(from) => setR({ from })} options={[['done', 'When I mark done'], ['due', 'The due date']]} />
            </>
          )}
          {r.kind === 'monthly' && <span className="small muted">{repeatLabel({ due: f.due, repeat: { kind: 'monthly' } })}, from the due date</span>}
          <span className="label" style={{ marginTop: 4 }}>Remind me</span>
          <Seg value={r.remind} onChange={(remind) => setR({ remind })} options={REMIND_OPTIONS} />
          <span className="small muted">9 am{r.remind !== 'day' ? ' and on the day' : ''}, then daily until it's done</span>
          <span className="label" style={{ marginTop: 4 }}>Icon</span>
          <div className="emoji-strip no-swipe" style={{ marginBottom: 0 }}>
            <input type="text" maxLength={4} value={f.emoji} onChange={(e) => set({ emoji: e.target.value })} aria-label="Emoji" />
            {EMOJIS.map((e) => <button type="button" key={e} className={f.emoji === e ? 'on' : ''} onClick={() => set({ emoji: e })}>{e}</button>)}
          </div>
        </>
      )}
    </div>
  );
}

// Due date as the sheets show it: "Today, 12 Dec" / "Tomorrow, 13 Dec" / "Mon, 14 Dec".
const dueText = (due, today = todayISO()) => {
  const l = dueLabel(due, today);
  return l.includes(',') ? l : `${l}, ${formatDate(due, { day: 'numeric', month: 'short' })}`;
};

// "Moved to In progress" → the status name in its colour.
function ActivityLine({ a }) {
  const text = activityText(a);
  const s = a.type === 'status' || a.type === 'created' ? a.to : null;
  const label = s && STATUS_LABEL[s];
  const i = label ? text.indexOf(label) : -1;
  return (
    <div className="tm-act">
      {i < 0 ? text : <>{text.slice(0, i)}<span className={'tm-act-s ' + s}>{label}</span>{text.slice(i + label.length)}</>}
      {' · '}{whenText(a.at)}
    </div>
  );
}

// taskId → existing task (details / edit); otherwise "Create task", due `due`.
export function TaskSheet({ taskId, due, status: startStatus = 'todo', onClose, onRepeatDone, onManageChecklists }) {
  const [data] = useData('tasks');
  const task = taskId ? data.items.find((t) => t.id === taskId) : null;
  const [initial] = useState(() => formOf(task, due, startStatus));
  const [f, setF] = useState(initial);
  const [statusOpen, setStatusOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [masterPick, setMasterPick] = useState(false);
  const [addingItems, setAddingItems] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const status = task ? task.status : f.status;
  const repeating = f.repeat.kind !== 'off';
  const lists = task ? task.lists || [] : f.lists;
  const dirty = !sameForm(f, initial) || (!task && (f.status !== initial.status || f.lists.length > 0));

  useEffect(() => { if (taskId && !task) onClose(); }, [taskId, task, onClose]);
  if (taskId && !task) return null;
  if (task?.kind === 'blood') return <BloodSheet task={task} onClose={onClose} onLog={() => onRepeatDone(task)} />;

  const close = async () => {
    if (dirty && !(await confirm('Discard changes?', { okLabel: 'Discard' }))) return;
    onClose();
  };
  const save = () => {
    if (!f.title.trim()) return;
    if (task) {
      if (dirty) {
        commit((d) => updateTask(d, task.id, toFields(f)));
        toast('Saved');
      }
    } else {
      commit((d) => addTask(d, toFields(f)));
      toast(f.due === todayISO() ? 'Added for today' : `Added for ${formatDate(f.due, { weekday: 'short', day: 'numeric', month: 'short' })}`);
    }
    onClose();
  };
  const remove = async () => {
    if (!(await confirm(`Delete "${task.title}"?`, task.repeat ? { desc: 'This deletes the whole series and its history.' } : {}))) return;
    commit((d) => deleteTask(d, task.id));
    toast('Deleted');
    onClose();
  };
  const pickStatus = (s) => {
    setStatusOpen(false);
    if (!task) return set({ status: s });
    if (s === task.status) return;
    if (s === 'done' && task.repeat) return onRepeatDone(task);
    commit((d) => setStatus(d, task.id, s)); // applies right away
  };
  // Ticks apply at once on a saved task; the last tick asks to close it.
  const changeLists = async (next) => {
    if (!task) return set({ lists: next });
    const wasAll = listProgress(task.lists).all;
    commit((d) => setLists(d, task.id, next));
    if (!wasAll && listProgress(next).all && task.status !== 'done') {
      const close = await confirm('Close task?', { okLabel: 'Done', cancelLabel: 'Not yet', danger: false, desc: 'Every item is ticked.' });
      if (!close) return;
      if (task.repeat) onRepeatDone(task);
      else { commit((d) => setStatus(d, task.id, 'done')); toast('Done'); }
    }
  };
  const addBlock = (m) => {
    setMasterPick(false);
    changeLists([...lists, blockFromMaster(m)]);
  };
  // The task's own checklist lives in the note box: "Add checklist", type, Enter.
  const own = ownBlock(lists);
  const ownDone = own?.items.length ? listProgress([own]) : null; // ticked count beside "Description"

  const statusButton = (
    <div className="tm-status">
      <button type="button" className={'tm-status-btn ' + status} onClick={() => setStatusOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={statusOpen}>
        {STATUS_LABEL[status]}<IconChevDown />
      </button>
      {task?.repeat && <span className="tm-repeat-tag"><IconRepeat />{repeatLabel(task)}</span>}
      {statusOpen && (
        <div className="tm-status-menu" role="listbox" aria-label="Status">
          {STATUSES.filter((s) => !(s === 'done' && !task && repeating)).map((s) => (
            <button type="button" key={s} role="option" aria-selected={status === s} onClick={() => pickStatus(s)}>
              <span className={'tm-loz ' + s}>{s === 'done' && task?.repeat ? 'Done · next date' : STATUS_LABEL[s]}</span>
              {status === s && <IconCheck />}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Sheet onClose={close}>
      <div className={'tm-form' + (task ? '' : ' new')} aria-label={task ? 'Task details' : 'Create task'}>
        <div className="tm-sheet-head">
          {!task && repeating && f.emoji && <span className="tm-title-emoji">{f.emoji}</span>}
          <textarea className="tm-title-edit" rows={1} value={f.title} maxLength={200} aria-label="Title"
            autoFocus={!task} placeholder="What needs doing?"
            onChange={(e) => set({ title: e.target.value.replace(/\n/g, ' ') })} />
          <button type="button" className="tm-x" onClick={close} aria-label="Close"><IconX /></button>
        </div>

        {task && statusButton}

        <div className="tm-field">
          <div className="tm-desc-head">
            {task
              ? <h2 className="tm-h2"><label htmlFor="tm-desc">{repeating ? 'Note' : 'Description'}</label></h2>
              : <label htmlFor="tm-desc" className="tm-label">{repeating ? 'Note' : 'Description'}</label>}
            {ownDone && (
              <span className={'tm-cl-count' + (ownDone.all ? ' all' : '')} aria-label={`${ownDone.done} of ${ownDone.total} ticked`}>
                <IconCheck />{ownDone.done}/{ownDone.total}
              </span>
            )}
          </div>
          <div className="tm-note-box">
            <textarea id="tm-desc" className="tm-textarea" rows={2} value={f.description} aria-label={repeating ? 'Note' : 'Description'}
              placeholder={repeating ? 'Plan, account no., where to pay…' : 'Add a note'} onChange={(e) => set({ description: e.target.value })} />
            <NoteChecklist items={own?.items || []} adding={addingItems}
              onToggle={(id) => changeLists(toggleItem(lists, own.id, id))}
              onRemove={(id) => changeLists(removeOwnItem(lists, id))}
              onAdd={(text) => changeLists(addOwnItem(lists, text))}
              onStopAdding={() => setAddingItems(false)} />
          </div>
          <div className="tm-add-lists">
            {!own && !addingItems && <button type="button" className="tm-add-list" onClick={() => setAddingItems(true)}><IconCheckSquare />Add checklist</button>}
            <button type="button" className="tm-add-list subtle" onClick={() => setMasterPick(true)}><IconPlus />Use a saved list</button>
          </div>
          <Blocks lists={lists} onChange={changeLists} masters={data.masters || []} skipId={own?.id}
            hideTicked={!!data.hideTicked} onHideTicked={() => setStore('tasks', (d) => ({ ...d, hideTicked: !d.hideTicked }))}
            onAddToMaster={(masterId, item) => setStore('tasks', (d) => addToMaster(d, masterId, item))} />
        </div>

        <div className="tm-details">
          <h2>Details</h2>
          <div className="tm-details-body">
            <button type="button" className="tm-detail" onClick={() => setPicking(true)}>
              <span className="k">{repeating ? (task ? 'Next due' : 'First due') : 'Due date'}</span>
              <span className="tm-due"><IconCalendar />{dueText(f.due)}</span>
            </button>
            {!repeating && (
              <div className="tm-detail">
                <span className="k">Reminder</span>
                <span className="tm-detail-v">
                  {f.time && <input type="time" className="tm-time" value={f.time} aria-label="Reminder time" onChange={(e) => set({ time: e.target.value })} />}
                  <input type="checkbox" role="switch" className="tk-switch" checked={!!f.time} aria-label={f.time ? 'Reminder on' : 'Reminder off'}
                    onChange={(e) => set({ time: e.target.checked ? '09:00' : '' })} />
                </span>
              </div>
            )}
            <div className="tm-detail">
              <label htmlFor="tm-amount" className="k">Amount</label>
              <input id="tm-amount" type="number" inputMode="decimal" min={0} className="tm-amount" value={f.amount} placeholder="₹ optional" onChange={(e) => set({ amount: e.target.value })} />
            </div>
            {task && (
              <div className="tm-detail">
                <span className="k">Created</span>
                <span className="tm-detail-v">{formatDate(toISODate(new Date(task.createdAt)), { day: 'numeric', month: 'short' })}</span>
              </div>
            )}
            {task?.completedAt && (
              <div className="tm-detail">
                <span className="k">Done</span>
                <span className="tm-detail-v">{whenText(task.completedAt)}</span>
              </div>
            )}
          </div>
        </div>
        {!repeating && f.time && <p className="tm-note">You'll get a notification at {timeLabel(f.time)} on the due date.</p>}

        <RepeatFields f={f} set={set} isNew={!task} />

        {task?.history?.length > 0 && (
          <div className="tm-field">
            <h2 className="tm-h2">Done before</h2>
            <div className="tm-hist">
              {task.history.map((h, i) => (
                <div className="tm-hist-row" key={i}>
                  <span>{formatDate(h.date)}{h.due && <span className="s">Was due {formatDate(h.due, { day: 'numeric', month: 'short' })}</span>}</span>
                  {h.amount != null && <b>{inr(h.amount)}</b>}
                </div>
              ))}
            </div>
          </div>
        )}
        {task?.activity?.length > 0 && (
          <div className="tm-field tm-activity">
            <h2 className="tm-h2">Activity</h2>
            {[...task.activity].reverse().slice(0, 30).map((a, i) => <ActivityLine key={i} a={a} />)}
          </div>
        )}

        <div className="tm-sheet-foot">
          {task
            ? <button type="button" className="tm-btn danger" onClick={remove}>Delete</button>
            : <button type="button" className="tm-btn subtle" onClick={close}>Cancel</button>}
          <button type="button" className="tm-btn primary" onClick={save} disabled={!f.title.trim()}>{task ? 'Save' : 'Create'}</button>
        </div>
      </div>
      {picking && (
        <CalendarSheet title="Due on" value={parseISODate(f.due).getTime()} allowFuture
          onClose={() => setPicking(false)}
          onPick={(ms) => { set({ due: toISODate(new Date(ms)) }); setPicking(false); }} />
      )}
      {masterPick && (
        <MasterPicker masters={data.masters || []} onPick={addBlock} onClose={() => setMasterPick(false)}
          onManage={() => { setMasterPick(false); onManageChecklists(); }} />
      )}
    </Sheet>
  );
}

// The blood donation card: red, eligible date (not editable), the donation log, "Log a donation".
// No note, checklist, created date or delete here — it is added / removed in Tasks settings.
function BloodSheet({ task, onClose, onLog }) {
  return (
    <Sheet onClose={onClose}>
      <div className="tm-form tm-blood" aria-label="Blood donation">
        <div className="tm-sheet-head">
          <h1>🩸 {task.title}</h1>
          <button type="button" className="tm-x" onClick={onClose} aria-label="Close"><IconX /></button>
        </div>
        <BloodCountdown task={task} />
        <Donations task={task} />
        <div className="tm-sheet-foot">
          <button type="button" className="tm-btn blood" onClick={onLog}>Log a donation</button>
        </div>
      </div>
    </Sheet>
  );
}

// The old Blood app's countdown: "Next donation in 42 days", eligible date, progress bar, day N of 90.
function BloodCountdown({ task }) {
  const today = todayISO();
  const last = donations(task)[0];
  if (!last) {
    return (
      <div className="tm-cd">
        <div className="tm-cd-label">No donations yet</div>
        <p className="tm-cd-sub">Log one to start the {BLOOD_DAYS}-day countdown.</p>
      </div>
    );
  }
  const left = daysBetween(today, task.due);
  const since = daysBetween(last.date, today);
  const eligible = left <= 0;
  const progress = eligible ? 1 : Math.min(1, Math.max(0, since / BLOOD_DAYS));
  return (
    <div className={'tm-cd' + (eligible ? ' ready' : '')}>
      <div className="tm-cd-label">{eligible ? 'Ready to donate' : 'Next donation in'}</div>
      {eligible
        ? <div className="tm-cd-big">You can donate now</div>
        : <div className="tm-cd-big"><span className="tm-cd-num">{left}</span> day{left === 1 ? '' : 's'}</div>}
      <div className="tm-cd-sub">
        {eligible
          ? `Eligible since ${formatDate(task.due, { weekday: 'short', day: 'numeric', month: 'short' })}`
          : `Eligible from ${formatDate(task.due, { weekday: 'long', day: 'numeric', month: 'long' })}`}
      </div>
      <div className="tm-cd-track"><span style={{ width: `${progress * 100}%` }} /></div>
      <div className="tm-cd-foot">
        <span>Donated {formatDate(last.date, { day: 'numeric', month: 'short' })}</span>
        <span>Day {Math.min(BLOOD_DAYS, since)} of {BLOOD_DAYS}</span>
      </div>
    </div>
  );
}

// The blood task's donation log: count, every donation (hospital, Voluntary), remove.
function Donations({ task }) {
  const confirm = useConfirm();
  const list = donations(task);
  const st = donationStats(task);
  return (
    <div className="tm-field">
      <div className="tm-section-head">
        <h2 className="tm-h2">Donations</h2>
        <span className="tm-count">{st.total} · {st.voluntary} voluntary</span>
      </div>
      {list.length > 0 && (
        <div className="tm-hist">
          {list.map((h, i) => (
            <div className="tm-hist-row" key={h.date + i}>
              <span>{formatDate(h.date)}{h.hospital && <span className="s">{h.hospital}</span>}</span>
              <span className="tm-hist-end">
                {h.voluntary && <span className="tm-vol">Voluntary</span>}
                <button type="button" className="tm-x sm" aria-label={`Remove the donation on ${formatDate(h.date)}`} onClick={async () => {
                  if (await confirm(`Remove the donation on ${formatDate(h.date)}?`, { okLabel: 'Remove' })) commit((d) => removeDonation(d, task.id, i));
                }}><IconX /></button>
              </span>
            </div>
          ))}
        </div>
      )}
      {list.length === 0 && <p className="tm-note" style={{ margin: 0 }}>No donations logged yet.</p>}
    </div>
  );
}

// Blood task → Done (or a past donation): date, hospital, Voluntary. Eligible again 90 days after the latest one.
function DonationSheet({ task, onClose }) {
  const [at, setAt] = useState(null); // null = today
  const [hospital, setHospital] = useState('');
  const [voluntary, setVoluntary] = useState(false);
  const toast = useToast();
  const date = at == null ? todayISO() : toISODate(new Date(at));
  const latest = [date, donations(task)[0]?.date || ''].sort().pop();
  const next = eligibleOn(latest);
  const places = hospitalSuggestions(task).slice(0, 6);
  const save = () => {
    commit((d) => logDonation(d, task.id, { date, hospital, voluntary }));
    toast(`Logged · eligible again ${formatDate(next, { day: 'numeric', month: 'short' })}`);
    onClose();
  };
  return (
    <Sheet title="🩸 Log a donation" onClose={onClose} actions={<SheetActions onSave={save} saveLabel="Log donation" />}>
      <div className="field">
        <span className="label">Donated on</span>
        <DateChip value={at} onChange={setAt} />
      </div>
      <div className="field">
        <label htmlFor="tk-hospital">Hospital / blood bank</label>
        <input id="tk-hospital" type="text" value={hospital} placeholder="Optional" onChange={(e) => setHospital(e.target.value)} />
        {places.length > 0 && (
          <div className="chips no-swipe" style={{ marginTop: 6 }}>
            {places.map((h) => (
              <button type="button" key={h} className={'chip' + (h === hospital ? ' on' : '')} onClick={() => setHospital(h)}>{h}</button>
            ))}
          </div>
        )}
      </div>
      <label className="check" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={voluntary} onChange={(e) => setVoluntary(e.target.checked)} />
        Voluntary
      </label>
      <p className="small muted">You can donate again on <b style={{ color: 'var(--ink)' }}>{formatDate(next, { weekday: 'long', day: 'numeric', month: 'long' })}</b>.</p>
    </Sheet>
  );
}

// Repeating task → Done: done date + amount, then it moves to its next date. Blood asks for the donation instead.
export function RepeatDoneSheet({ task, onClose }) {
  if (task.kind === 'blood') return <DonationSheet task={task} onClose={onClose} />;
  return <PlainDoneSheet task={task} onClose={onClose} />;
}
function PlainDoneSheet({ task, onClose }) {
  const [at, setAt] = useState(null); // null = today
  const [amount, setAmount] = useState(task.history?.[0]?.amount ?? task.amount ?? '');
  const toast = useToast();
  const doneOn = at == null ? todayISO() : toISODate(new Date(at));
  const next = nextDue(task, doneOn);
  const save = () => {
    commit((d) => markRepeatDone(d, task.id, doneOn, amount));
    toast(`Done · next ${formatDate(next, { day: 'numeric', month: 'short' })}`);
    onClose();
  };
  return (
    <Sheet title={`${task.emoji ? task.emoji + ' ' : ''}${task.title}`} onClose={onClose} actions={<SheetActions onSave={save} saveLabel="Mark done" />}>
      <div className="field">
        <span className="label">Done on</span>
        <DateChip value={at} onChange={setAt} />
      </div>
      <div className="field">
        <label htmlFor="tk-paid">Amount <span className="muted" style={{ fontWeight: 500 }}>· optional</span></label>
        <input id="tk-paid" type="number" inputMode="decimal" min={0} value={amount} placeholder="₹" onChange={(e) => setAmount(e.target.value)} />
      </div>
      <p className="small muted">Next due <b style={{ color: 'var(--ink)' }}>{formatDate(next, { weekday: 'long', day: 'numeric', month: 'long' })}</b>. It goes back to To do{task.lists?.length ? ' with its checklist unticked' : ''}.</p>
    </Sheet>
  );
}
