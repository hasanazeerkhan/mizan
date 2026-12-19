// Khadeeja — health (cycle, appointments, medicines), likes (sizes, favourites) and gifts.
import { useEffect, useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, toISODate, parseISODate, formatDate } from '../../core/dates.js';
import { AppFrame, Sheet, Seg, useToast, useConfirm } from '../../shell/ui.jsx';
import { CalendarSheet } from '../../shell/DatePicker.jsx';
import { IconCalendar, IconCheck, IconTrash, IconTimeline, IconHeart, IconStar, IconGift, IconBell, IconBellOff, IconX, IconChevDown, IconChevUp } from '../../shell/icons.jsx';
import { syncWifeReminders } from './reminders.js';
import {
  cycleInfo, logPeriod, removePeriod, upcomingAppts, pastAppts,
  addAppt, updateAppt, deleteAppt, addMed, updateMed, deleteMed, addLike, updateLike, deleteLike,
  addIdea, updateIdea, deleteIdea, addGift, updateGift, deleteGift, giveIdea,
} from './logic.js';
import { MiniTimeline, MomentSheet } from '../../shell/MiniTimeline.jsx';
import { saveMoment, deleteMoment } from '../../core/miniTimeline.js';

const KHADEEJA_EMOJI = ['💍', '🎂', '🏆', '🌸', '🎉', '✈️', '🏠', '🕌', '🎓', '🤰', '📅', '❤️', '✨'];

const short = (iso) => formatDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
const full = (iso) => formatDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
const SIZE_HINTS = ['Dress', 'Top', 'Kurti', 'Shoe', 'Ring', 'Bangle'];
const FAV_HINTS = ['Flower', 'Colour', 'Food', 'Sweet', 'Perfume', 'Brand'];

function DateButton({ value, onChange, allowFuture = false, label }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="date-chip on" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)} aria-label={label}>
        <IconCalendar /><span>{formatDate(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
      </button>
      {open && (
        <CalendarSheet title={label} value={parseISODate(value).getTime()} allowFuture={allowFuture} yearJump
          onClose={() => setOpen(false)} onPick={(ms) => { onChange(toISODate(new Date(ms))); setOpen(false); }} />
      )}
    </>
  );
}
const actions = (onSave, onDelete) => (
  <>
    {onDelete && <button type="button" className="sheet-icon" onClick={onDelete} aria-label="Delete"><IconTrash /></button>}
    <button type="button" className="sheet-icon primary" onClick={onSave} aria-label="Save"><IconCheck /></button>
  </>
);
const BellChip = ({ on, onToggle }) => (
  <button type="button" className={'bell-chip' + (on ? ' on' : '')} onClick={onToggle} aria-pressed={on} aria-label={on ? 'Reminder on' : 'Reminder off'}>
    {on ? <IconBell /> : <IconBellOff />}<span>{on ? 'Remind me' : 'No reminder'}</span>
  </button>
);

// ---------- health ----------
function CycleCard({ data, today, onLog, onPickDate, onRemove, onToggleReminder }) {
  const [history, setHistory] = useState(false);
  const c = cycleInfo(data.periods, today);
  return (
    <div className="card cycle-card">
      <div className="card-title">
        <h2>Cycle</h2>
        <button type="button" className={'bell-chip sm' + (data.periodReminder ? ' on' : '')} onClick={onToggleReminder} aria-pressed={!!data.periodReminder}
          aria-label={data.periodReminder ? 'Reminder 2 days before is on' : 'Reminder off'}>
          {data.periodReminder ? <IconBell /> : <IconBellOff />}
        </button>
      </div>
      {c ? (
        <>
          <div className="run-big">{c.daysLeft === 0 ? 'Expected today' : <>{c.daysLeft} <span className="muted" style={{ fontSize: 16, fontWeight: 700 }}>day{c.daysLeft === 1 ? '' : 's'} to next period</span></>}</div>
          <div className="small muted" style={{ fontWeight: 600 }}>Around {short(c.next)} · {c.length}-day cycle{c.estimated ? ' (default for now)' : ''}</div>
          <div className="run-track"><span style={{ width: `${Math.min(100, ((c.length - c.daysLeft) / c.length) * 100)}%` }} /></div>
        </>
      ) : <p className="small muted" style={{ marginBottom: 4 }}>Log when her period starts and the next one is predicted from her own cycle.</p>}
      <div className="grid2" style={{ marginTop: 12 }}>
        <button className="btn" onClick={onLog}>Started today</button>
        <button className="btn ghost" onClick={onPickDate}>Other date</button>
      </div>
      {data.periods.length > 0 && (
        <>
          <button type="button" className="group-toggle" style={{ marginTop: 10, padding: 8 }} onClick={() => setHistory(!history)}>
            Logged starts · {data.periods.length} {history ? <IconChevUp /> : <IconChevDown />}
          </button>
          {history && (
            <div className="suggest" style={{ marginTop: 8 }}>
              {[...data.periods].reverse().map((d) => (
                <span key={d} className="allergy soft">{full(d)}<button type="button" onClick={() => onRemove(d)} aria-label={`Remove ${full(d)}`}><IconX /></button></span>
              ))}
            </div>
          )}
        </>
      )}
      {data.periodReminder && <p className="small muted" style={{ marginTop: 8 }}>Reminder at 9 am, 2 days before.</p>}
    </div>
  );
}

function HealthTab({ data, today, cycle, onAppt, onMed }) {
  const [showPast, setShowPast] = useState(false);
  const next = upcomingAppts(data.appointments, today);
  const past = pastAppts(data.appointments, today);
  const meds = [...data.medicines].sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0));
  return (
    <>
      <CycleCard data={data} today={today} {...cycle} />
      <div className="group-heading">Appointments</div>
      {next.length === 0 ? <p className="small muted">None coming up. Tap + to add one.</p> : (
        <div className="list">
          {next.map((a) => (
            <button key={a.id} className="item" onClick={() => onAppt(a)}>
              <div className="when-box"><b>{Number(a.date.slice(8))}</b><span>{formatDate(a.date, { month: 'short' })}</span></div>
              <div className="grow">
                <div className="title">{a.title || 'Appointment'}</div>
                <div className="meta">{[formatDate(a.date, { weekday: 'short' }), a.time, a.doctor].filter(Boolean).join(' · ')}</div>
              </div>
              {a.remind && <span className="tl-bell"><IconBell /></span>}
            </button>
          ))}
        </div>
      )}
      {past.length > 0 && (
        <>
          <button type="button" className="group-toggle" onClick={() => setShowPast(!showPast)}>Past · {past.length} {showPast ? <IconChevUp /> : <IconChevDown />}</button>
          {showPast && (
            <div className="list">
              {past.map((a) => (
                <button key={a.id} className="item" onClick={() => onAppt(a)}>
                  <div className="grow"><div className="title">{a.title || 'Appointment'}</div><div className="meta">{full(a.date)}{a.doctor ? ` · ${a.doctor}` : ''}</div>{a.notes && <p>{a.notes}</p>}</div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div className="group-heading">Medicines</div>
      {meds.length === 0 ? <p className="small muted">None. Tap + to add one.</p> : (
        <div className="list">
          {meds.map((m) => (
            <button key={m.id} className={'item' + (m.active ? '' : ' faded')} onClick={() => onMed(m)}>
              <div className="grow">
                <div className="title">{m.name}</div>
                <div className="meta">{[m.dose, m.time && `daily ${m.time}`, !m.active && 'stopped'].filter(Boolean).join(' · ')}</div>
              </div>
              {m.active && m.remind && <span className="tl-bell"><IconBell /></span>}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function ApptSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { title: '', date: todayISO(), time: '', doctor: '', notes: '', remind: true });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  return (
    <Sheet title={item ? 'Edit appointment' : 'Appointment'} onClose={onClose} actions={actions(() => (f.title.trim() ? onSave({ ...f, title: f.title.trim() }) : setError('What is it for?')), item && onDelete)}>
      <div className="field"><label htmlFor="ap-title">For</label><input id="ap-title" type="text" autoFocus={!item} value={f.title} placeholder="e.g. Gynaecologist check-up" onChange={(e) => set({ title: e.target.value })} /></div>
      <div className="field">
        <span className="label">When</span>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <DateButton value={f.date} onChange={(date) => set({ date })} allowFuture label="Appointment date" />
          <input className="input" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} aria-label="Time" style={{ width: 120 }} />
          <BellChip on={f.remind} onToggle={() => set({ remind: !f.remind })} />
        </div>
        {f.remind && <span className="small muted">9 am the day before and on the day</span>}
      </div>
      <div className="field"><label htmlFor="ap-doc">Doctor / place</label><input id="ap-doc" type="text" value={f.doctor} placeholder="Optional" onChange={(e) => set({ doctor: e.target.value })} /></div>
      <div className="field"><label htmlFor="ap-notes">Notes</label><textarea id="ap-notes" rows={2} value={f.notes} placeholder="Optional" onChange={(e) => set({ notes: e.target.value })} /></div>
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

function MedSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { name: '', dose: '', time: '', remind: false, active: true });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  const save = () => {
    if (!f.name.trim()) return setError('Add the medicine name.');
    if (f.remind && !f.time) return setError('Pick a time for the daily reminder.');
    onSave({ ...f, name: f.name.trim() });
  };
  return (
    <Sheet title={item ? 'Edit medicine' : 'Medicine'} onClose={onClose} actions={actions(save, item && onDelete)}>
      <div className="grid2">
        <div className="field"><label htmlFor="md-name">Name</label><input id="md-name" type="text" autoFocus={!item} value={f.name} placeholder="e.g. Iron" onChange={(e) => set({ name: e.target.value })} /></div>
        <div className="field"><label htmlFor="md-dose">Dose</label><input id="md-dose" type="text" value={f.dose} placeholder="e.g. 1 tablet" onChange={(e) => set({ dose: e.target.value })} /></div>
      </div>
      <div className="field">
        <span className="label">Daily at</span>
        <div className="row" style={{ gap: 8 }}>
          <input className="input" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} aria-label="Time" style={{ width: 120 }} />
          <BellChip on={f.remind} onToggle={() => set({ remind: !f.remind })} />
        </div>
      </div>
      <Seg options={[[true, 'Taking it'], [false, 'Stopped']]} value={f.active} onChange={(active) => set({ active })} />
      {error && <div className="form-error" style={{ marginTop: 10 }}>{error}</div>}
    </Sheet>
  );
}

// ---------- likes ----------
function LikesTab({ data, onEdit }) {
  const sizes = data.likes.filter((l) => l.kind === 'size');
  const favs = data.likes.filter((l) => l.kind !== 'size');
  const block = (title, list, empty) => (
    <div className="card">
      <h2>{title}</h2>
      {list.length === 0 ? <p className="small muted">{empty}</p> : (
        <div className="kv">
          {list.map((l) => (
            <button key={l.id} className="kv-row" onClick={() => onEdit(l)}>
              <span className="k">{l.label}</span>
              <span className="v">{l.value}{l.notes && <span className="small muted" style={{ display: 'block', fontWeight: 500 }}>{l.notes}</span>}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  return (
    <>
      {block('Sizes', sizes, 'Dress, shoe, ring… Tap + to add.')}
      {block('Favourites', favs, 'Flowers, colours, food, brands… Tap + to add.')}
    </>
  );
}

function LikeSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { kind: 'size', label: '', value: '', notes: '' });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  const hints = f.kind === 'size' ? SIZE_HINTS : FAV_HINTS;
  const save = () => (f.label.trim() && f.value.trim() ? onSave({ ...f, label: f.label.trim(), value: f.value.trim() }) : setError('Fill in both boxes.'));
  return (
    <Sheet title={item ? 'Edit' : 'Add'} onClose={onClose} actions={actions(save, item && onDelete)}>
      <div className="field"><Seg options={[['size', 'Size'], ['fav', 'Favourite']]} value={f.kind} onChange={(kind) => set({ kind })} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="lk-l">{f.kind === 'size' ? 'What' : 'Kind'}</label><input id="lk-l" type="text" value={f.label} placeholder={hints[0]} onChange={(e) => set({ label: e.target.value })} /></div>
        <div className="field"><label htmlFor="lk-v">{f.kind === 'size' ? 'Size' : 'Her favourite'}</label><input id="lk-v" type="text" value={f.value} placeholder={f.kind === 'size' ? 'e.g. M / 38' : 'e.g. Jasmine'} onChange={(e) => set({ value: e.target.value })} /></div>
      </div>
      {!item && <div className="suggest" style={{ marginTop: -6, marginBottom: 12 }}>{hints.map((h) => <button type="button" key={h} onClick={() => set({ label: h })}>{h}</button>)}</div>}
      <div className="field"><label htmlFor="lk-n">Notes</label><input id="lk-n" type="text" value={f.notes} placeholder="Optional, e.g. brand or fit" onChange={(e) => set({ notes: e.target.value })} /></div>
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

// ---------- gifts ----------
function GiftsTab({ data, onIdea, onGift }) {
  const gifts = [...data.gifts].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="group-heading">Gift ideas</div>
      {data.ideas.length === 0 ? <p className="small muted">Things she mentioned wanting. Tap + to save one.</p> : (
        <div className="list">
          {[...data.ideas].reverse().map((i) => (
            <button key={i.id} className="item" onClick={() => onIdea(i)}>
              <span style={{ fontSize: 18 }}>💡</span>
              <div className="grow"><div className="title">{i.text}</div><div className="meta">Noted {full(i.date || toISODate(new Date(i.createdAt)))}{i.notes ? ` · ${i.notes}` : ''}</div></div>
            </button>
          ))}
        </div>
      )}
      <div className="group-heading">Given</div>
      {gifts.length === 0 ? <p className="small muted">What you gave her, so nothing repeats.</p> : (
        <div className="list">
          {gifts.map((g) => (
            <button key={g.id} className="item" onClick={() => onGift(g)}>
              <span style={{ fontSize: 18 }}>🎁</span>
              <div className="grow"><div className="title">{g.what}</div><div className="meta">{full(g.date)}{g.occasion ? ` · ${g.occasion}` : ''}</div>{g.notes && <p>{g.notes}</p>}</div>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function IdeaSheet({ item, onClose, onSave, onDelete, onGive }) {
  const [f, setF] = useState(item || { text: '', notes: '', date: todayISO() });
  const [giving, setGiving] = useState(false);
  const [give, setGive] = useState({ date: todayISO(), occasion: '' });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  return (
    <Sheet title={item ? 'Gift idea' : 'New gift idea'} onClose={onClose} actions={actions(() => (f.text.trim() ? onSave({ ...f, text: f.text.trim() }) : setError('What is the idea?')), item && onDelete)}>
      <div className="field"><input type="text" autoFocus={!item} value={f.text} placeholder="e.g. Gold jhumkas she saw at GRT" aria-label="Gift idea" onChange={(e) => set({ text: e.target.value })} /></div>
      <div className="field"><input type="text" value={f.notes} placeholder="Notes (optional)" aria-label="Notes" onChange={(e) => set({ notes: e.target.value })} /></div>
      {error && <div className="form-error">{error}</div>}
      {item && !giving && <button className="btn ghost" onClick={() => setGiving(true)}>🎁 I gave her this</button>}
      {item && giving && (
        <div className="card" style={{ background: 'var(--surface-2)' }}>
          <div className="field"><span className="label">Given on</span><DateButton value={give.date} onChange={(date) => setGive((g) => ({ ...g, date }))} label="Given on" /></div>
          <div className="field"><input type="text" value={give.occasion} placeholder="Occasion, e.g. Birthday" aria-label="Occasion" onChange={(e) => setGive((g) => ({ ...g, occasion: e.target.value }))} /></div>
          <button className="btn" onClick={() => onGive(give)}>Move to Given</button>
        </div>
      )}
    </Sheet>
  );
}

function GiftSheet({ item, onClose, onSave, onDelete }) {
  const [f, setF] = useState(item || { what: '', occasion: '', date: todayISO(), notes: '' });
  const [error, setError] = useState('');
  const set = (p) => { setF((x) => ({ ...x, ...p })); setError(''); };
  return (
    <Sheet title={item ? 'Edit gift' : 'Gift given'} onClose={onClose} actions={actions(() => (f.what.trim() ? onSave({ ...f, what: f.what.trim() }) : setError('What did you give?')), item && onDelete)}>
      <div className="field"><input type="text" autoFocus={!item} value={f.what} placeholder="What you gave" aria-label="Gift" onChange={(e) => set({ what: e.target.value })} /></div>
      <div className="field">
        <span className="label">When</span>
        <div className="row" style={{ gap: 8 }}>
          <DateButton value={f.date} onChange={(date) => set({ date })} label="Given on" />
          <input className="input" style={{ flex: 1, minWidth: 0 }} type="text" value={f.occasion} placeholder="Occasion" aria-label="Occasion" onChange={(e) => set({ occasion: e.target.value })} />
        </div>
      </div>
      <div className="field"><input type="text" value={f.notes} placeholder="Notes (optional)" aria-label="Notes" onChange={(e) => set({ notes: e.target.value })} /></div>
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

// ---------- the app ----------
export default function Wife({ onBack }) {
  const [data, setData] = useData('wife');
  const [tab, setTab] = useState('timeline');
  const [sheet, setSheet] = useState(null);
  const [pickPeriod, setPickPeriod] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();
  const name = data.name || 'Khadeeja';

  useEffect(() => {
    window.__assistBack = () => { if (tab !== 'timeline') { setTab('timeline'); return true; } return false; };
    return () => { window.__assistBack = null; };
  });

  // Anything that can have a reminder goes through here.
  const commit = async (next, message) => {
    setData(next);
    const res = await syncWifeReminders().catch(() => null);
    toast(res?.denied ? 'Saved. Turn on notifications for Assist to get reminders.' : message);
  };
  const save = (next, message = 'Saved') => { setData(next); setSheet(null); toast(message); };
  const del = async (what, next) => { if (await confirm(`Delete this ${what}?`)) { setSheet(null); commit(next, 'Deleted'); } };
  const close = () => setSheet(null);

  return (
    <AppFrame
      title={name}
      subtitle="Health, likes & gifts"
      accent="var(--wife)" accentSoft="var(--wife-soft)"
      onBack={onBack}
      tabs={[
        { id: 'timeline', label: 'Timeline', icon: <IconTimeline /> },
        { id: 'health', label: 'Health', icon: <IconHeart /> },
        { id: 'likes', label: 'Likes', icon: <IconStar /> },
        { id: 'gifts', label: 'Gifts', icon: <IconGift /> },
      ]}
      tab={tab} onTab={(t) => { setTab(t); window.scrollTo(0, 0); }}
      onAdd={() => setSheet(tab === 'timeline' ? { kind: 'moment' } : tab === 'health' ? { kind: 'healthPick' } : tab === 'likes' ? { kind: 'like' } : { kind: 'giftPick' })}
    >
      {tab === 'timeline' && (
        <MiniTimeline entries={data.timeline || []} onOpen={(item) => setSheet({ kind: 'moment', item })} onAdd={() => setSheet({ kind: 'moment' })}
          emptyText="Her birthday, your marriage, milestones and moments together." />
      )}
      {tab === 'health' && (
        <HealthTab data={data} today={today}
          cycle={{
            onLog: () => commit(logPeriod(data, today), 'Logged · next period updated'),
            onPickDate: () => setPickPeriod(true),
            onRemove: async (d) => { if (await confirm(`Remove ${full(d)}?`, { okLabel: 'Remove' })) commit(removePeriod(data, d), 'Removed'); },
            onToggleReminder: () => commit({ ...data, periodReminder: !data.periodReminder }, data.periodReminder ? 'Period reminder off' : 'Reminder 2 days before, 9 am'),
          }}
          onAppt={(item) => setSheet({ kind: 'appt', item })}
          onMed={(item) => setSheet({ kind: 'med', item })}
        />
      )}
      {tab === 'likes' && <LikesTab data={data} onEdit={(item) => setSheet({ kind: 'like', item })} />}
      {tab === 'gifts' && <GiftsTab data={data} onIdea={(item) => setSheet({ kind: 'idea', item })} onGift={(item) => setSheet({ kind: 'gift', item })} />}

      {pickPeriod && (
        <CalendarSheet title="Period started on" value={Date.now()} onClose={() => setPickPeriod(false)}
          onPick={(ms) => { setPickPeriod(false); commit(logPeriod(data, toISODate(new Date(ms))), 'Logged · next period updated'); }} />
      )}
      {sheet?.kind === 'moment' && (
        <MomentSheet item={sheet.item} presets={KHADEEJA_EMOJI} onClose={close}
          onSave={(f) => { close(); commit({ ...data, timeline: saveMoment(data.timeline || [], f) }, sheet.item ? 'Updated' : 'Added to her timeline'); }}
          onDelete={() => del('entry', { ...data, timeline: deleteMoment(data.timeline || [], sheet.item.id) })} />
      )}
      {sheet?.kind === 'healthPick' && (
        <Sheet title="Add to health" onClose={close}>
          <div className="menu-list">
            <button onClick={() => setSheet({ kind: 'appt' })}><span className="tile sm brand">🩺</span>Appointment</button>
            <button onClick={() => setSheet({ kind: 'med' })}><span className="tile sm brand">💊</span>Medicine</button>
            <button onClick={() => { setSheet(null); setPickPeriod(true); }}><span className="tile sm coral">🌸</span>Period started</button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'giftPick' && (
        <Sheet title="Add" onClose={close}>
          <div className="menu-list">
            <button onClick={() => setSheet({ kind: 'idea' })}><span className="tile sm brand">💡</span>Gift idea</button>
            <button onClick={() => setSheet({ kind: 'gift' })}><span className="tile sm brand">🎁</span>Gift I gave</button>
          </div>
        </Sheet>
      )}
      {sheet?.kind === 'appt' && (
        <ApptSheet item={sheet.item} onClose={close}
          onSave={(f) => { close(); commit(sheet.item ? updateAppt(data, sheet.item.id, f) : addAppt(data, f), f.remind ? 'Saved · reminders set' : 'Saved'); }}
          onDelete={() => del('appointment', deleteAppt(data, sheet.item.id))} />
      )}
      {sheet?.kind === 'med' && (
        <MedSheet item={sheet.item} onClose={close}
          onSave={(f) => { close(); commit(sheet.item ? updateMed(data, sheet.item.id, f) : addMed(data, f), f.remind && f.active ? `Daily reminder at ${f.time}` : 'Saved'); }}
          onDelete={() => del('medicine', deleteMed(data, sheet.item.id))} />
      )}
      {sheet?.kind === 'like' && (
        <LikeSheet item={sheet.item} onClose={close}
          onSave={(f) => save(sheet.item ? updateLike(data, sheet.item.id, f) : addLike(data, f))}
          onDelete={() => del('entry', deleteLike(data, sheet.item.id))} />
      )}
      {sheet?.kind === 'idea' && (
        <IdeaSheet item={sheet.item} onClose={close}
          onSave={(f) => save(sheet.item ? updateIdea(data, sheet.item.id, f) : addIdea(data, f), sheet.item ? 'Saved' : 'Idea saved')}
          onDelete={() => del('idea', deleteIdea(data, sheet.item.id))}
          onGive={(g) => save(giveIdea(data, sheet.item.id, g), 'Moved to Given 🎁')} />
      )}
      {sheet?.kind === 'gift' && (
        <GiftSheet item={sheet.item} onClose={close}
          onSave={(f) => save(sheet.item ? updateGift(data, sheet.item.id, f) : addGift(data, f))}
          onDelete={() => del('gift', deleteGift(data, sheet.item.id))} />
      )}
    </AppFrame>
  );
}
