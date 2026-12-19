// Health: water, steps, today's workout, sleep plan, the plate, and the week's meals with a grocery list.
import { useState } from 'react';
import { todayISO, addDays, formatDate } from '../../core/dates.js';
import { Hero, Card, Ring, Pill, Bar, Check, Stats, uid, tint, strong, deep } from '../ui.jsx';
import { useMizan, weekDays, toMin } from '../data.js';

const DEFAULT_WORKOUT = [
  { id: 'w1', name: 'Push-ups', meta: 'Chest, arms', sets: 3, reps: '12' },
  { id: 'w2', name: 'Squats', meta: 'Legs', sets: 3, reps: '15' },
  { id: 'w3', name: 'Plank', meta: 'Core', sets: 3, reps: '45 s' },
  { id: 'w4', name: 'Dumbbell row', meta: 'Back', sets: 3, reps: '10' },
];
const PLATE = [['veg', 'Vegetables', 3, 'green'], ['protein', 'Protein', 2, 'orange'], ['grains', 'Grains', 2, 'gold'], ['fruit', 'Fruit', 2, 'red']];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Health({ onSettings, onAdd }) {
  const today = todayISO();
  const [m, , patch] = useMizan();
  const h = m.health;
  const water = h.water[today] || 0;
  const steps = h.steps[today] || 0;
  const workout = h.workouts || DEFAULT_WORKOUT;
  const gym = h.gymLog[today] || {};
  const setsDone = workout.reduce((a, w) => a + Math.min(w.sets, gym[w.id] || 0), 0);
  const setsAll = workout.reduce((a, w) => a + w.sets, 0);
  const plate = h.plate[today] || {};
  const plateDone = PLATE.reduce((a, [k, , max]) => a + Math.min(max, plate[k] || 0), 0);
  const plateAll = PLATE.reduce((a, [, , max]) => a + max, 0);
  const sleepMin = ((toMin(h.sleep.wake) + 24 * 60 - toMin(h.sleep.bed)) % (24 * 60));
  const lastNight = h.sleep.log[today];
  const [stepIn, setStepIn] = useState('');
  const [newEx, setNewEx] = useState('');
  const [grocery, setGrocery] = useState('');
  const week = weekDays(today);
  const set = (fn) => patch('health', fn);

  return (
    <>
      <Hero motif="palm" label="Health" title="Look after you," italic="today." sub="Water, a workout, a walk, good sleep and a full plate." onSettings={onSettings} onAdd={onAdd} />

      <section className="mz-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
        {[['Water', `${water}/${h.waterGoal}`, (water / h.waterGoal) * 100, 'blue'], ['Steps', steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : steps, (steps / h.stepGoal) * 100, 'green'], ['Gym', `${setsDone}/${setsAll}`, (setsDone / setsAll) * 100, 'orange'], ['Sleep', lastNight ? `${lastNight}h` : '—', lastNight ? (lastNight / 8) * 100 : 0, 'purple']].map(([n, v, p, t]) => (
          <div key={n} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><Ring pct={p} size={64} sw={6} t={t}>{v}</Ring><span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)' }}>{n}</span></div>
        ))}
      </section>

      <Card icon="drop" t="blue" title="Water" sub={`${water} of ${h.waterGoal} glasses`}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <button onClick={() => set((x) => ({ ...x, water: { ...x.water, [today]: water + 1 } }))} aria-label="Drink a glass of water"
            style={{ width: 84, height: 120, flex: '0 0 84px', borderRadius: '22px 22px 26px 26px', border: '3px solid var(--s-blue)', background: '#fff', position: 'relative', overflow: 'hidden', padding: 0 }}>
            <span style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${Math.min(100, (water / h.waterGoal) * 100)}%`, background: '#8EC1EA', transition: 'height .6s cubic-bezier(.2,.8,.2,1)' }} />
            <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: 'var(--mz-serif)', fontSize: 22, color: 'var(--ink)' }}>+1</span>
          </button>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 4 }}>{Array.from({ length: h.waterGoal }, (_, i) => <span key={i} style={{ flex: 1, height: 22, borderRadius: 6, background: i < water ? 'var(--s-blue)' : 'var(--t-blue)', transition: 'background .3s' }} />)}</div>
            <span className="mz-muted">Tap the bottle for another glass</span>
            <button className="mz-btn sm soft" style={{ alignSelf: 'flex-start' }} onClick={() => set((x) => ({ ...x, water: { ...x.water, [today]: Math.max(0, water - 1) } }))}>Undo last</button>
          </div>
        </div>
      </Card>

      <Card icon="steps" t="green" title="Steps" sub={`${Math.max(0, h.stepGoal - steps).toLocaleString('en-IN')} to your ${h.stepGoal.toLocaleString('en-IN')} goal`}>
        <p className="mz-big" style={{ margin: 0 }}>{steps.toLocaleString('en-IN')}<span style={{ fontSize: 14, color: 'var(--muted)', fontFamily: 'var(--mz-sans)' }}> / {h.stepGoal.toLocaleString('en-IN')}</span></p>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="mz-input" inputMode="numeric" placeholder="Steps from your phone or watch" aria-label="Steps today" value={stepIn} onChange={(e) => setStepIn(e.target.value.replace(/\D/g, ''))} />
          <button className="mz-btn" onClick={() => { if (stepIn) { set((x) => ({ ...x, steps: { ...x.steps, [today]: Number(stepIn) } })); setStepIn(''); } }}>Save</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 96 }}>
          {week.map((d, i) => {
            const v = h.steps[d] || 0;
            return <div key={d} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, justifyContent: 'flex-end', height: '100%' }}><div style={{ width: '100%', height: Math.max(4, Math.min(76, (v / h.stepGoal) * 76)), borderRadius: 10, background: d === today ? 'var(--s-green)' : v >= h.stepGoal ? '#8FD0AE' : '#BFE3D1', transition: 'height .6s' }} /><span style={{ fontSize: 11, color: 'var(--muted)' }}>{DAYS[i][0]}</span></div>;
          })}
        </div>
      </Card>

      <Card icon="dumbbell" t="orange" title="Gym" sub={`${setsDone} of ${setsAll} sets today`} right={setsDone === setsAll && setsAll ? <Pill t="green">Done</Pill> : null}>
        <div>
          {workout.map((w) => (
            <div key={w.id} className="mz-row">
              <div className="tx"><b className={(gym[w.id] || 0) >= w.sets ? 'mz-strike' : ''}>{w.name}</b><span>{w.sets} × {w.reps} · {w.meta}</span></div>
              <div style={{ display: 'flex', gap: 6 }}>
                {Array.from({ length: w.sets }, (_, k) => {
                  const on = k < (gym[w.id] || 0);
                  return <button key={k} aria-label={`${w.name} set ${k + 1}`} aria-pressed={on} onClick={() => set((x) => ({ ...x, gymLog: { ...x.gymLog, [today]: { ...gym, [w.id]: on ? k : k + 1 } } }))}
                    style={{ width: 32, height: 32, borderRadius: 10, fontSize: 12, fontWeight: 700, padding: 0, border: on ? 0 : '1.5px solid #D9DDE8', background: on ? 'var(--s-orange)' : '#fff', color: on ? '#fff' : 'var(--muted)', transition: 'background .2s' }}>{k + 1}</button>;
                })}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="mz-input" placeholder="Add an exercise (e.g. Pull-ups 3x8)" aria-label="New exercise" value={newEx} onChange={(e) => setNewEx(e.target.value)} />
          <button className="mz-btn soft" onClick={() => {
            const t = newEx.trim(); if (!t) return;
            const mm = t.match(/(\d+)\s*[x×]\s*(\S+)$/i);
            set((x) => ({ ...x, workouts: [...(x.workouts || DEFAULT_WORKOUT), { id: uid(), name: mm ? t.slice(0, mm.index).trim() : t, meta: 'Custom', sets: mm ? Number(mm[1]) : 3, reps: mm ? mm[2] : '10' }] }));
            setNewEx('');
          }}>Add</button>
        </div>
      </Card>

      <Card icon="moon" t="purple" title="Sleep" sub="Plan tonight, log last night">
        <div style={{ borderRadius: 18, background: '#2C3A6B', padding: 16, color: '#EEF0FA', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mz-grid2">
            <label style={{ fontSize: 12, color: '#C9C4F0' }}>Bed<input className="mz-input" type="time" value={h.sleep.bed} onChange={(e) => set((x) => ({ ...x, sleep: { ...x.sleep, bed: e.target.value } }))} style={{ background: '#3B4A80', border: 0, color: '#fff' }} /></label>
            <label style={{ fontSize: 12, color: '#C9C4F0' }}>Wake<input className="mz-input" type="time" value={h.sleep.wake} onChange={(e) => set((x) => ({ ...x, sleep: { ...x.sleep, wake: e.target.value } }))} style={{ background: '#3B4A80', border: 0, color: '#fff' }} /></label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 13 }}>{h.sleep.bed} → {h.sleep.wake}</span><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20 }}>{Math.floor(sleepMin / 60)}h {sleepMin % 60}m</span></div>
        </div>
        <span className="mz-muted">How long did you sleep last night?</span>
        <div className="mz-chips">{[5, 6, 6.5, 7, 7.5, 8, 9].map((v) => <button key={v} className={'mz-chip' + (lastNight === v ? ' on' : '')} onClick={() => set((x) => ({ ...x, sleep: { ...x.sleep, log: { ...x.sleep.log, [today]: v } } }))}>{v}h</button>)}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, alignItems: 'end', height: 60 }}>
          {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => { const v = h.sleep.log[d] || 0; return <div key={d} title={`${v}h`} style={{ height: Math.max(4, (v / 9) * 56), borderRadius: 8, background: v >= 7 ? 'var(--s-purple)' : v ? '#D7CFF3' : '#ECEEF4' }} />; })}
        </div>
      </Card>

      <Card icon="plate" t="green" title="Today's plate" sub={`${plateDone} of ${plateAll} portions · tap to add one`}>
        <div className="mz-grid2">
          {PLATE.map(([k, n, max, t]) => {
            const v = plate[k] || 0;
            return (
              <button key={k} onClick={() => set((x) => ({ ...x, plate: { ...x.plate, [today]: { ...plate, [k]: v >= max ? 0 : v + 1 } } }))}
                style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px', borderRadius: 14, border: 0, background: tint(t), color: 'var(--ink)', textAlign: 'left' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600 }}><span>{n}</span><span style={{ color: deep(t) }}>{v}/{max}</span></span>
                <Bar pct={(v / max) * 100} t={t} bg="#fff" />
              </button>
            );
          })}
        </div>
      </Card>

      <Card icon="cart" t="teal" title="This week's meals" sub="Plan dinners · the grocery list is shared">
        <div>
          {DAYS.map((d, i) => (
            <div key={d} className="mz-row">
              <span style={{ width: 36, fontSize: 12, color: 'var(--muted)' }}>{d}</span>
              <input className="mz-input" style={{ height: 38 }} aria-label={`${d} meal`} placeholder="—" value={h.meals[week[i]] || ''} onChange={(e) => set((x) => ({ ...x, meals: { ...x.meals, [week[i]]: e.target.value } }))} />
            </div>
          ))}
        </div>
        <p className="mz-label" style={{ color: 'var(--d-teal)' }}>Grocery list</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="mz-input" placeholder="Add an item" aria-label="Grocery item" value={grocery} onChange={(e) => setGrocery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && grocery.trim()) { set((x) => ({ ...x, grocery: [...x.grocery, { id: uid(), name: grocery.trim(), got: false }] })); setGrocery(''); } }} />
        </div>
        <div className="mz-chips">
          {h.grocery.map((g) => (
            <button key={g.id} className="mz-chip" onClick={() => set((x) => ({ ...x, grocery: x.grocery.map((y) => (y.id === g.id ? { ...y, got: !y.got } : y)) }))}
              style={g.got ? { textDecoration: 'line-through', color: '#6B7189' } : { background: '#fff', border: '1px solid #DDE1EC' }}>{g.name}</button>
          ))}
          {h.grocery.some((g) => g.got) && <button className="mz-chip" style={{ color: 'var(--d-red)' }} onClick={() => set((x) => ({ ...x, grocery: x.grocery.filter((g) => !g.got) }))}>Clear ticked</button>}
        </div>
      </Card>
    </>
  );
}
