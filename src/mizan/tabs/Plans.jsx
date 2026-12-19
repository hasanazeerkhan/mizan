// Plans: goals with milestones along a path, trips with a checklist in a ticket, the week, and a weekly review.
import { useState } from 'react';
import { todayISO, addDays, formatDate, daysBetween } from '../../core/dates.js';
import { Sheet } from '../../shell/ui.jsx';
import { Hero, Card, Ring, Pill, Check, Stats, uid, tint, strong, deep } from '../ui.jsx';
import { useMizan, weekDays } from '../data.js';

const TINTS = ['green', 'orange', 'blue', 'purple', 'teal', 'red'];
const pctOf = (g) => (g.milestones.length ? Math.round((g.milestones.filter((x) => x.done).length / g.milestones.length) * 100) : 0);

function GoalSheet({ goal, onSave, onDelete, onClose }) {
  const [f, setF] = useState(goal || { title: '', why: '', milestones: [] });
  const [ms, setMs] = useState('');
  const addMs = () => { if (ms.trim()) { setF({ ...f, milestones: [...f.milestones, { id: uid(), text: ms.trim(), done: false }] }); setMs(''); } };
  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="mz-input" autoFocus placeholder="Goal (e.g. Run 10k)" aria-label="Goal" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className="mz-input" placeholder="Why it matters (optional)" aria-label="Why" value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} />
        <p className="mz-label">Milestones</p>
        {f.milestones.map((x) => <div key={x.id} className="mz-row"><div className="tx"><b>{x.text}</b></div><button className="mz-btn sm soft" onClick={() => setF({ ...f, milestones: f.milestones.filter((y) => y.id !== x.id) })}>Remove</button></div>)}
        <div style={{ display: 'flex', gap: 8 }}><input className="mz-input" placeholder="Add a milestone" aria-label="Milestone" value={ms} onChange={(e) => setMs(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addMs()} /><button className="mz-btn soft" onClick={addMs}>Add</button></div>
        <div style={{ display: 'flex', gap: 8 }}>
          {onDelete && <button className="mz-btn soft" style={{ color: 'var(--s-red)' }} onClick={onDelete}>Delete</button>}
          <button className="mz-btn" style={{ flex: 1 }} disabled={!f.title.trim()} onClick={() => onSave({ ...f, id: f.id || uid(), title: f.title.trim() })}>Save</button>
        </div>
      </div>
    </Sheet>
  );
}

function TripSheet({ onSave, onClose }) {
  const [f, setF] = useState({ name: '', place: '', date: addDays(todayISO(), 14) });
  return (
    <Sheet title="New trip or event" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="mz-input" autoFocus placeholder="What (e.g. Cousin's wedding)" aria-label="What" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="mz-input" placeholder="Where" aria-label="Where" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
        <label className="mz-muted">When<input className="mz-input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <button className="mz-btn" disabled={!f.name.trim()} onClick={() => onSave({ ...f, id: uid(), name: f.name.trim(), items: [] })}>Save</button>
      </div>
    </Sheet>
  );
}

export default function Plans({ onSettings, onAdd }) {
  const today = todayISO();
  const [m, , patch] = useMizan();
  const p = m.plans;
  const [tab, setTab] = useState('goals');
  const [sheet, setSheet] = useState(null);
  const [openGoal, setOpenGoal] = useState(null);
  const [itemText, setItemText] = useState({});
  const [plan, setPlan] = useState('');
  const [planDay, setPlanDay] = useState(today);
  const set = (fn) => patch('plans', fn);
  const week = weekDays(today);
  const weekKey = week[0];
  const review = p.reviews[weekKey] || {};
  const avg = p.goals.length ? Math.round(p.goals.reduce((a, g) => a + pctOf(g), 0) / p.goals.length) : 0;
  const g = p.goals.find((x) => x.id === openGoal) || p.goals[0];

  return (
    <>
      <Hero motif="hill" label="Plans" title="Your year," italic="one step at a time." sub="Goals along a path, trips in tickets, and a weekly look back." onSettings={onSettings} onAdd={onAdd} />
      <div className="mz-seg">{[['goals', `Goals ${p.goals.length}`], ['trips', `Trips ${p.trips.length}`], ['week', 'This week'], ['review', 'Review']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>

      {tab === 'goals' && (
        <Card icon="flag" t="green" title={`Goals ${today.slice(0, 4)}`} sub={p.goals.length ? `${p.goals.length} goals · ${avg}% of the way there` : 'Add what you want to achieve'} right={<button className="mz-btn sm" onClick={() => setSheet({ kind: 'goal' })}>+ Goal</button>}>
          {p.goals.length > 0 && (
            <div style={{ position: 'relative', height: 200, borderRadius: 18, overflow: 'hidden', background: '#EAF5EF' }}>
              <svg width="100%" height="200" viewBox="0 0 330 200" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 200 L0 150 q80 -40 150 -20 q90 20 180 -60 L330 200z" fill="#CFE9DA" />
                <path d="M24 186 C 90 172, 70 132, 140 122 S 230 92, 250 62 S 300 22, 310 10" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 10" />
              </svg>
              {p.goals.slice(0, 5).map((goal, i) => {
                const spots = [[8, 140], [32, 98], [52, 70], [70, 30], [82, 112]];
                const [l, t] = spots[i];
                return (
                  <button key={goal.id} onClick={() => setOpenGoal(goal.id)} style={{ position: 'absolute', left: `${l}%`, top: t, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, border: 0, background: 'none', padding: 0, maxWidth: 110 }}>
                    <Ring pct={pctOf(goal)} size={40} sw={4} t={TINTS[i % 6]}>{pctOf(goal)}%</Ring>
                    <span style={{ fontSize: 10, fontWeight: 700, background: '#fff', borderRadius: 6, padding: '2px 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 100 }}>{goal.title}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div>
            {p.goals.map((goal, i) => (
              <button key={goal.id} className="mz-row" style={{ width: '100%', border: 0, background: 'none', textAlign: 'left', color: 'var(--ink)' }} onClick={() => setOpenGoal(goal.id)}>
                <Ring pct={pctOf(goal)} size={44} sw={4} t={TINTS[i % 6]}>{pctOf(goal)}%</Ring>
                <span className="tx"><b>{goal.title}</b><span>{goal.milestones.filter((x) => x.done).length} of {goal.milestones.length} milestones{goal.why ? ` · ${goal.why}` : ''}</span></span>
              </button>
            ))}
          </div>
          {g && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><p className="mz-label" style={{ color: 'var(--d-green)' }}>{g.title} · milestones</p><button className="mz-btn sm soft" onClick={() => setSheet({ kind: 'goal', goal: g })}>Edit</button></div>
              {g.milestones.map((x) => (
                <div key={x.id} style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 44 }}>
                  <Check on={x.done} onClick={() => set((pp) => ({ ...pp, goals: pp.goals.map((y) => (y.id === g.id ? { ...y, milestones: y.milestones.map((z) => (z.id === x.id ? { ...z, done: !z.done } : z)) } : y)) }))} />
                  <span className={x.done ? 'mz-strike' : ''} style={{ fontSize: 14 }}>{x.text}</span>
                </div>
              ))}
            </>
          )}
        </Card>
      )}

      {tab === 'trips' && (
        <Card icon="ticket" t="teal" title="Trips & events" sub="A checklist inside every ticket" right={<button className="mz-btn sm" onClick={() => setSheet({ kind: 'trip' })}>+ Trip</button>}>
          {!p.trips.length && <p className="mz-empty">No trips yet.</p>}
          {[...p.trips].sort((a, b) => a.date.localeCompare(b.date)).map((trip, i) => {
            const t = TINTS[(i + 4) % 6];
            const d = daysBetween(today, trip.date);
            const got = trip.items.filter((x) => x.done).length;
            return (
              <div key={trip.id} style={{ borderRadius: 20, overflow: 'hidden', border: '1px solid #E6E9F2' }}>
                <div style={{ background: tint(t), padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: deep(t) }}>{trip.place || 'Trip'}</span><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20 }}>{trip.name}</span><span className="mz-muted">{formatDate(trip.date)}</span></div>
                  <div style={{ textAlign: 'right' }}><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 30, color: deep(t) }}>{d >= 0 ? d : '✓'}</span><span style={{ display: 'block', fontSize: 11, color: 'var(--muted)' }}>{d >= 0 ? 'days to go' : 'done'}</span></div>
                </div>
                <div style={{ padding: '10px 16px', borderTop: '2px dashed #E1E5EE', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span className="mz-muted">{trip.items.length ? `${got} of ${trip.items.length} ready` : 'Add what to pack or book'}</span>
                  {trip.items.map((x) => (
                    <div key={x.id} style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 40 }}>
                      <Check on={x.done} onClick={() => set((pp) => ({ ...pp, trips: pp.trips.map((y) => (y.id === trip.id ? { ...y, items: y.items.map((z) => (z.id === x.id ? { ...z, done: !z.done } : z)) } : y)) }))} />
                      <span className={x.done ? 'mz-strike' : ''} style={{ fontSize: 14 }}>{x.text}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <input className="mz-input" style={{ height: 38 }} placeholder="Add an item" aria-label="Checklist item" value={itemText[trip.id] || ''} onChange={(e) => setItemText({ ...itemText, [trip.id]: e.target.value })}
                      onKeyDown={(e) => { const v = (itemText[trip.id] || '').trim(); if (e.key === 'Enter' && v) { set((pp) => ({ ...pp, trips: pp.trips.map((y) => (y.id === trip.id ? { ...y, items: [...y.items, { id: uid(), text: v, done: false }] } : y)) })); setItemText({ ...itemText, [trip.id]: '' }); } }} />
                    <button className="mz-btn sm soft" style={{ color: 'var(--d-red)' }} onClick={() => set((pp) => ({ ...pp, trips: pp.trips.filter((y) => y.id !== trip.id) }))}>Remove</button>
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {tab === 'week' && (
        <Card icon="Calendar" t="indigo" title="This week" sub="Plans for each day">
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="mz-input" placeholder="Add a plan…" aria-label="New plan" value={plan} onChange={(e) => setPlan(e.target.value)} />
            <select className="mz-input" style={{ width: 90 }} aria-label="Day" value={planDay} onChange={(e) => setPlanDay(e.target.value)}>{week.map((d) => <option key={d} value={d}>{formatDate(d, { weekday: 'short' })}</option>)}</select>
            <button className="mz-btn" onClick={() => { if (plan.trim()) { set((pp) => ({ ...pp, week: { ...pp.week, [planDay]: [...(pp.week[planDay] || []), { id: uid(), text: plan.trim() }] } })); setPlan(''); } }}>Add</button>
          </div>
          {week.map((d, i) => (
            <div key={d} className="mz-row">
              <span style={{ width: 44, flex: '0 0 44px', display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 11, color: 'var(--muted)' }}>{formatDate(d, { weekday: 'short' })}</span><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 18, color: d === today ? 'var(--indigo)' : 'inherit' }}>{Number(d.slice(8))}</span></span>
              <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(p.week[d] || []).map((x, j) => { const t = TINTS[(i + j) % 4]; return <button key={x.id} title="Tap to remove" onClick={() => set((pp) => ({ ...pp, week: { ...pp.week, [d]: pp.week[d].filter((y) => y.id !== x.id) } }))} style={{ fontSize: 12, fontWeight: 600, background: tint(t), color: deep(t), borderRadius: 10, padding: '6px 10px', border: 0 }}>{x.text}</button>; })}
              </div>
            </div>
          ))}
        </Card>
      )}

      {tab === 'review' && (
        <Card icon="review" t="purple" title="Weekly review" sub={`Week of ${formatDate(weekKey, { day: 'numeric', month: 'short' })} · about 3 minutes`}>
          <label className="mz-label">What went well?</label>
          <textarea className="mz-input" value={review.wins || ''} onChange={(e) => set((pp) => ({ ...pp, reviews: { ...pp.reviews, [weekKey]: { ...review, wins: e.target.value } } }))} aria-label="What went well" />
          <label className="mz-label">What to change next week?</label>
          <textarea className="mz-input" value={review.change || ''} onChange={(e) => set((pp) => ({ ...pp, reviews: { ...pp.reviews, [weekKey]: { ...review, change: e.target.value } } }))} aria-label="What to change" />
          <label className="mz-label">Next week's three</label>
          {[0, 1, 2].map((k) => <input key={k} className="mz-input" placeholder={`${k + 1}.`} aria-label={`Next week ${k + 1}`} value={(review.three || [])[k] || ''} onChange={(e) => { const three = [...(review.three || ['', '', ''])]; three[k] = e.target.value; set((pp) => ({ ...pp, reviews: { ...pp.reviews, [weekKey]: { ...review, three } } })); }} />)}
          {Object.keys(p.reviews).filter((k) => k !== weekKey).sort().reverse().slice(0, 3).map((k) => (
            <div key={k} style={{ borderRadius: 18, background: '#F6F7FB', padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Week of {formatDate(k, { day: 'numeric', month: 'short' })}</span>
              {p.reviews[k].wins && <p style={{ margin: 0, fontFamily: 'var(--mz-serif)', fontStyle: 'italic', fontSize: 15 }}>“{p.reviews[k].wins}”</p>}
              {(p.reviews[k].three || []).filter(Boolean).length > 0 && <p className="mz-muted">Three: {p.reviews[k].three.filter(Boolean).join(' · ')}</p>}
            </div>
          ))}
        </Card>
      )}

      {sheet?.kind === 'goal' && (
        <GoalSheet goal={sheet.goal} onClose={() => setSheet(null)}
          onDelete={sheet.goal ? () => { set((pp) => ({ ...pp, goals: pp.goals.filter((x) => x.id !== sheet.goal.id) })); setSheet(null); } : null}
          onSave={(goal) => { set((pp) => ({ ...pp, goals: pp.goals.some((x) => x.id === goal.id) ? pp.goals.map((x) => (x.id === goal.id ? goal : x)) : [...pp.goals, goal] })); setOpenGoal(goal.id); setSheet(null); }} />
      )}
      {sheet?.kind === 'trip' && <TripSheet onClose={() => setSheet(null)} onSave={(trip) => { set((pp) => ({ ...pp, trips: [...pp.trips, trip] })); setSheet(null); }} />}
    </>
  );
}
