// Family: one timeline for everyone — family dates (Assist's Timeline), Abdul Ahad's moments (with his
// age at each) and Khadeeja's. Each entry stays in its own store key (timeline / son / wife), so their
// reminders, the Tasks calendar and an Assist backup keep working; only the view is merged.
import { useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, formatDate } from '../../core/dates.js';
import { Sheet, useToast, useConfirm } from '../../shell/ui.jsx';
import { EntrySheet } from '../../apps/timeline/Timeline.jsx';
import { MomentSheet } from '../../shell/MiniTimeline.jsx';
import { saveMoment, deleteMoment } from '../../core/miniTimeline.js';
import { syncTimelineReminders } from '../../apps/timeline/reminders.js';
import { syncSonReminders } from '../../apps/son/reminders.js';
import { syncWifeReminders } from '../../apps/wife/reminders.js';
import { ageLabel } from '../../apps/son/logic.js';
import { AHAD_EMOJI } from '../../apps/son/Son.jsx';
import { KHADEEJA_EMOJI } from '../../apps/wife/Wife.jsx';
import { category, categoryLabel, isOnce, byYear, comingUp, saveEntry, deleteEntry, whenLabel, yearsLabel } from '../../apps/timeline/logic.js';
import { Hero, Icon } from '../ui.jsx';

const TONE = { birth: 'green', death: 'indigo', anniversary: 'red', milestone: 'gold', life: 'blue', upcoming: 'purple' };
const WHO = { family: 'Family', son: 'Abdul Ahad', wife: 'Khadeeja' };

export default function TimelineTab({ onSettings }) {
  const [tl, setTl] = useData('timeline');
  const [son, setSon] = useData('son');
  const [wife, setWife] = useData('wife');
  const [who, setWho] = useState('all');
  const [sheet, setSheet] = useState(null); // { who, raw? } | { pick: true }
  const toast = useToast();
  const confirm = useConfirm();
  const today = todayISO();
  const dob = son?.child?.dob;
  const sonName = son?.child?.name || 'Abdul Ahad';

  // Everyone's entries in one shape: id, date, title, once, remind (for the shared date maths) + how to draw it.
  const all = [
    ...(tl.entries || []).map((e) => {
      const c = category(e.category);
      return { ...e, id: `f-${e.id}`, who: 'family', raw: e, emoji: c.emoji, tone: TONE[e.category] || 'orange', label: categoryLabel(e, today), once: isOnce(e) };
    }),
    ...(son?.timeline || []).map((e) => ({
      id: `s-${e.id}`, date: e.date, title: e.text, notes: '', once: !!e.once, remind: !!e.remind, who: 'son', raw: e, emoji: e.emoji, tone: 'blue',
      label: dob && e.date >= dob ? `${sonName} · ${e.date === dob ? 'born' : ageLabel(dob, e.date)}` : sonName,
    })),
    ...(wife?.timeline || []).map((e) => ({
      id: `w-${e.id}`, date: e.date, title: e.text, notes: '', once: !!e.once, remind: !!e.remind, who: 'wife', raw: e, emoji: e.emoji, tone: 'red', label: 'Khadeeja',
    })),
  ];
  const shown = who === 'all' ? all : all.filter((e) => e.who === who);
  const soon = comingUp(shown, today);
  const groups = byYear(shown);
  const counts = { family: 0, son: 0, wife: 0 };
  all.forEach((e) => { counts[e.who] += 1; });

  const done = async (sync, message) => { const res = await sync().catch(() => null); toast(res?.denied ? 'Saved. Turn on notifications to get reminders.' : message); };
  const saveFamily = (f) => { const before = sheet.raw; setSheet(null); setTl(saveEntry(tl, f)); done(syncTimelineReminders, before ? 'Updated' : 'Saved'); };
  const saveMine = (f) => {
    const before = sheet.raw; const w = sheet.who; setSheet(null);
    if (w === 'son') { setSon({ ...son, timeline: saveMoment(son.timeline || [], f) }); done(syncSonReminders, before ? 'Updated' : 'Added to his timeline'); }
    else { setWife({ ...wife, timeline: saveMoment(wife.timeline || [], f) }); done(syncWifeReminders, before ? 'Updated' : 'Added to her timeline'); }
  };
  const remove = async () => {
    const { who: w, raw } = sheet;
    if (!(await confirm(`Delete "${raw.title || raw.text}"?`))) return;
    setSheet(null);
    if (w === 'family') { setTl(deleteEntry(tl, raw.id)); done(syncTimelineReminders, 'Deleted'); }
    else if (w === 'son') { setSon({ ...son, timeline: deleteMoment(son.timeline || [], raw.id) }); done(syncSonReminders, 'Deleted'); }
    else { setWife({ ...wife, timeline: deleteMoment(wife.timeline || [], raw.id) }); done(syncWifeReminders, 'Deleted'); }
  };
  const add = () => setSheet(who === 'all' ? { pick: true } : { who });
  const open = (e) => setSheet({ who: e.who, raw: e.raw });
  const next = soon[0];

  return (
    <>
      <Hero motif="house" label="Family" title="Birthdays &" italic="days that matter."
        sub={all.length ? `${all.length} dates for the family, ${sonName} and Khadeeja${next ? ` · next: ${next.entry.title}, ${whenLabel(next.daysLeft).toLowerCase()}` : ''}` : 'Births, anniversaries, firsts and moments, all in one place.'}
        onSettings={onSettings} />

      <div className="mz-toolbar">
        <div className="mz-chips mz-filter" style={{ margin: 0, flex: 1 }}>
          <button className={'mz-chip' + (who === 'all' ? ' on' : '')} onClick={() => setWho('all')}>All · {all.length}</button>
          {Object.entries(WHO).map(([k, l]) => counts[k] > 0 && (
            <button key={k} className={'mz-chip' + (who === k ? ' on' : '')} onClick={() => setWho(who === k ? 'all' : k)}>{l} · {counts[k]}</button>
          ))}
        </div>
        <button className="mz-sq add" onClick={add} aria-label="Add a date"><Icon name="plus" size={22} color="#fff" sw={2.2} /></button>
      </div>

      {soon.length > 0 && (
        <section className="mz-card">
          <div className="mz-card-head">
            <span className="mz-badge" style={{ background: 'var(--t-orange)' }}><Icon name="bell" color="var(--s-orange)" /></span>
            <div className="tx"><h2>Coming up</h2><small>The next 90 days</small></div>
          </div>
          <div className="mz-cu">
            {soon.map(({ entry, on, years, daysLeft }) => (
              <button key={entry.id} className="mz-cu-row" style={{ background: `var(--t-${entry.tone})` }} onClick={() => open(entry)}>
                <span className="date" style={{ color: `var(--d-${entry.tone})` }}><b>{formatDate(on, { day: 'numeric' })}</b><small>{formatDate(on, { month: 'short' })}</small></span>
                <span className="tx">
                  <b>{entry.emoji} {entry.title}</b>
                  <span>{entry.who === 'family' ? category(entry.category).label : WHO[entry.who]}{years > 0 ? ` · ${yearsLabel(years)}` : ''} · {formatDate(on, { weekday: 'long' })}</span>
                </span>
                <span className={'when' + (daysLeft <= 1 ? ' now' : '')} style={{ color: `var(--d-${entry.tone})` }}>{whenLabel(daysLeft)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!all.length && (
        <section className="mz-card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--mz-serif)', fontWeight: 500 }}>Your family's dates</h2>
          <p className="mz-muted">Add a date whenever it comes to mind. Turn on the bell to be reminded the day before and on the day.</p>
          <button className="mz-btn" onClick={add}>Add the first one</button>
        </section>
      )}

      <div className="mz-tl">
        {groups.map((g) => (
          <section key={g.year} className="mz-tl-year">
            <h3><span>{g.year}</span>{g.year > today.slice(0, 4) && <small>coming up</small>}</h3>
            {g.entries.map((e) => (
              <div key={e.id} className="mz-tl-row">
                <span className="dot" style={{ background: `var(--t-${e.tone})`, borderColor: `var(--s-${e.tone})` }}>{e.emoji}</span>
                <button className={'mz-tl-card' + (e.date >= today ? ' future' : '')} onClick={() => open(e)}>
                  <span className="cat" style={{ color: `var(--d-${e.tone})` }}>
                    {e.label} · {formatDate(e.date, { day: 'numeric', month: 'short' })}
                    <span className="ic">{!e.once && <span aria-label="Every year">↻</span>}{e.remind && <Icon name="bell" size={13} />}</span>
                  </span>
                  <b>{e.title}</b>
                  {e.notes && <p>{e.notes}</p>}
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>

      {sheet?.pick && (
        <Sheet title="Add a date for" onClose={() => setSheet(null)}>
          <div className="mz-apps">
            {[['family', 'Family', 'Family', 'orange'], ['son', sonName, 'son', 'blue'], ['wife', 'Khadeeja', 'wife', 'red']].map(([k, l, icon, t]) => (
              <button key={k} className="mz-app" onClick={() => setSheet({ who: k })}>
                <span className="ic" style={{ background: `var(--t-${t})` }}><Icon name={icon} size={24} color={`var(--s-${t})`} sw={1.9} /></span>
                <span className="nm">{l}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {sheet?.who === 'family' && <EntrySheet entry={sheet.raw} onClose={() => setSheet(null)} onSave={saveFamily} onDelete={remove} />}
      {(sheet?.who === 'son' || sheet?.who === 'wife') && (
        <MomentSheet item={sheet.raw} presets={sheet.who === 'son' ? AHAD_EMOJI : KHADEEJA_EMOJI} onClose={() => setSheet(null)} onSave={saveMine} onDelete={remove} />
      )}
    </>
  );
}
