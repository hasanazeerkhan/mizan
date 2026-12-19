// Journal: three good things, mood over 30 days, entries with #tags, and the year in mood pixels.
import { useState } from 'react';
import { todayISO, addDays, formatDate } from '../../core/dates.js';
import { Sheet } from '../../shell/ui.jsx';
import { Hero, Card, Stats, uid } from '../ui.jsx';
import { useMizan } from '../data.js';

const MOODS = [['Rough', '#8C6A9E'], ['Low', '#5E86B5'], ['Okay', '#A3ABC0'], ['Good', '#3FA37F'], ['Great', '#E8A03F']];
const SCORE = Object.fromEntries(MOODS.map(([n], i) => [n, i + 1]));
const COLOR = Object.fromEntries(MOODS);

function EntrySheet({ entry, onSave, onDelete, onClose }) {
  const [f, setF] = useState(entry || { title: '', text: '', tags: [], mood: null, date: todayISO() });
  const [tag, setTag] = useState('');
  return (
    <Sheet title={entry ? 'Edit entry' : 'Write'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="mz-input" placeholder="Title" aria-label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea className="mz-input" autoFocus style={{ minHeight: 140 }} placeholder="A few lines for future you…" aria-label="Entry" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
        <div className="mz-chips">{MOODS.map(([n, c]) => <button key={n} className="mz-chip" onClick={() => setF({ ...f, mood: f.mood === n ? null : n })} style={f.mood === n ? { background: c, color: '#fff' } : null}>{n}</button>)}</div>
        <div className="mz-chips">
          {f.tags.map((t) => <button key={t} className="mz-chip on" onClick={() => setF({ ...f, tags: f.tags.filter((x) => x !== t) })}>#{t} ✕</button>)}
          <input className="mz-input" style={{ width: 140, height: 34 }} placeholder="#tag" aria-label="Add tag" value={tag} onChange={(e) => setTag(e.target.value.replace(/[#\s]/g, '').toLowerCase())} onKeyDown={(e) => { if (e.key === 'Enter' && tag) { setF({ ...f, tags: [...new Set([...f.tags, tag])] }); setTag(''); } }} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {onDelete && <button className="mz-btn soft" style={{ color: 'var(--s-red)' }} onClick={onDelete}>Delete</button>}
          <button className="mz-btn" style={{ flex: 1 }} disabled={!f.text.trim()} onClick={() => onSave({ ...f, id: f.id || uid(), title: f.title.trim() || f.text.trim().split('\n')[0].slice(0, 60) })}>Save</button>
        </div>
      </div>
    </Sheet>
  );
}

export default function Journal({ onSettings }) {
  const today = todayISO();
  const [m, , patch] = useMizan();
  const J = m.journal;
  const [day, setDay] = useState(today);
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(null);
  const set = (fn) => patch('journal', fn);
  const good = J.good[day] || ['', '', ''];
  const gStreak = (() => { let n = 0, d = (J.good[today] || []).some(Boolean) ? today : addDays(today, -1); while ((J.good[d] || []).some(Boolean)) { n += 1; d = addDays(d, -1); } return n; })();
  const days30 = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const pts = days30.map((d, i) => [i, SCORE[m.mood[d]]]).filter(([, v]) => v);
  const poly = pts.map(([i, v]) => `${((i * 310) / 29).toFixed(1)},${110 - (v - 1) * 24}`).join(' ');
  const avg = pts.length ? (pts.reduce((a, [, v]) => a + v, 0) / pts.length).toFixed(1) : '—';
  const tags = [...new Set(J.entries.flatMap((e) => e.tags))];
  const ql = q.trim().toLowerCase().replace(/^#/, '');
  const shown = J.entries.filter((e) => !ql || e.tags.includes(ql) || `${e.title} ${e.text}`.toLowerCase().includes(ql));
  const year = today.slice(0, 4);
  const counts = Object.fromEntries(MOODS.map(([n]) => [n, Object.entries(m.mood).filter(([d, v]) => d.startsWith(year) && v === n).length]));

  return (
    <>
      <Hero motif="journal" label="Journal" title="Notes to" italic="future you." sub="How you feel, three good things, and a few lines worth keeping." onSettings={onSettings} />

      <Card icon="sun" t="orange" title="Three good things" sub={`A small daily habit · ${gStreak}-day streak`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{day === today ? 'Today · ' : ''}{formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <span style={{ display: 'flex', gap: 4 }}>
            <button className="mz-btn sm soft" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>‹</button>
            <button className="mz-btn sm soft" aria-label="Next day" disabled={day >= today} onClick={() => setDay(addDays(day, 1))}>›</button>
          </span>
        </div>
        {['Something that made you smile…', "Someone you're glad for…", 'A small win…'].map((ph, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ width: 28, height: 28, flex: '0 0 28px', borderRadius: '50%', background: 'var(--t-orange)', color: 'var(--d-orange)', display: 'grid', placeItems: 'center', fontFamily: 'var(--mz-serif)', fontSize: 14 }}>{i + 1}</span>
            <input className="mz-input" placeholder={ph} aria-label={`Good thing ${i + 1}`} value={good[i] || ''} onChange={(e) => { const g = [...good]; g[i] = e.target.value; set((j) => ({ ...j, good: { ...j.good, [day]: g } })); }} />
          </div>
        ))}
      </Card>

      <Card icon="smile" t="purple" title="Mood, last 30 days" sub="Set from Today's mood check-in">
        {pts.length > 1 ? (
          <svg width="100%" height="120" viewBox="0 0 310 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 62 H310" stroke="#ECEEF4" strokeDasharray="3 4" />
            <polyline points={poly} fill="none" stroke="#6A4FC4" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        ) : <p className="mz-empty">Check in on Today for a few days to see the line.</p>}
        <Stats items={[['Average', `${avg} of 5`], ['Good days', pts.filter(([, v]) => v >= 4).length], ['Rough', pts.filter(([, v]) => v === 1).length]]} />
      </Card>

      <Card icon="pen" t="indigo" title="Entries" sub={`${J.entries.length} entries · search by word or #tag`} right={<button className="mz-btn sm" onClick={() => setSheet({})}>Write</button>}>
        <input className="mz-input" placeholder="Search entries or #tags" aria-label="Search entries" value={q} onChange={(e) => setQ(e.target.value)} />
        {tags.length > 0 && <div className="mz-chips">{tags.map((t) => <button key={t} className={'mz-chip' + (ql === t ? ' on' : '')} onClick={() => setQ(ql === t ? '' : `#${t}`)}>#{t}</button>)}</div>}
        {!shown.length && <p className="mz-empty">{J.entries.length ? 'No entries match.' : 'Nothing written yet.'}</p>}
        {shown.slice(0, 20).map((e) => (
          <button key={e.id} onClick={() => setSheet(e)} style={{ borderRadius: 18, background: '#F6F7FB', padding: 14, display: 'flex', flexDirection: 'column', gap: 6, border: 0, textAlign: 'left', color: 'var(--ink)' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 17 }}>{e.title}</span><span className="mz-muted" style={{ whiteSpace: 'nowrap' }}>{formatDate(e.date, { day: 'numeric', month: 'short' })}</span></span>
            <span style={{ fontSize: 13, lineHeight: 1.5, color: '#39405A', whiteSpace: 'pre-line' }}>{e.text.length > 220 ? `${e.text.slice(0, 220)}…` : e.text}</span>
            {(e.mood || e.tags.length > 0) && (
              <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {e.mood && <><span style={{ width: 10, height: 10, borderRadius: '50%', background: COLOR[e.mood] }} /><span style={{ fontSize: 12, fontWeight: 600 }}>{e.mood}</span></>}
                {e.tags.map((t) => <span key={t} style={{ fontSize: 12, color: 'var(--indigo)' }}>#{t}</span>)}
              </span>
            )}
          </button>
        ))}
      </Card>

      <Card icon="grid" t="teal" title={`${year} in pixels`} sub={`${Object.keys(m.mood).filter((d) => d.startsWith(year)).length} days logged · one square a day`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {Array.from({ length: 12 }, (_, mi) => {
            const n = new Date(Number(year), mi + 1, 0).getDate();
            return (
              <div key={mi} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{ width: 24, fontSize: 10, color: 'var(--muted)' }}>{new Date(2000, mi, 1).toLocaleString('en', { month: 'short' })}</span>
                <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(31, minmax(0, 1fr))', gap: 2 }}>
                  {Array.from({ length: 31 }, (_, d) => {
                    const iso = `${year}-${String(mi + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`;
                    return <span key={d} title={iso} style={{ height: 8, borderRadius: 2, background: d >= n ? 'transparent' : COLOR[m.mood[iso]] || '#ECEEF4' }} />;
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, color: 'var(--muted)' }}>
          {MOODS.map(([n, c]) => <span key={n} style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: c }} />{n} {counts[n] || ''}</span>)}
        </div>
      </Card>

      {sheet && (
        <EntrySheet entry={sheet.id ? sheet : null} onClose={() => setSheet(null)}
          onDelete={sheet.id ? () => { set((j) => ({ ...j, entries: j.entries.filter((x) => x.id !== sheet.id) })); setSheet(null); } : null}
          onSave={(e) => { set((j) => ({ ...j, entries: j.entries.some((x) => x.id === e.id) ? j.entries.map((x) => (x.id === e.id ? e : x)) : [e, ...j.entries] })); setSheet(null); }} />
      )}
    </>
  );
}
