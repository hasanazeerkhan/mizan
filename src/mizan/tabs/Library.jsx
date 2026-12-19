// Library: the book you're reading, the year's goal, your shelf, what's next, and a 12-week reading heatmap.
import { useState } from 'react';
import { todayISO, addDays, formatDate } from '../../core/dates.js';
import { Sheet } from '../../shell/ui.jsx';
import { Hero, Card, Ring, Pill, Stats, uid } from '../ui.jsx';
import { useMizan } from '../data.js';

const COLORS = ['#6A4FC4', '#C46A1B', '#13808A', '#C2453F', '#2B79C2', '#1F8A5B', '#4453D8', '#8F4C0F', '#5A3FB0'];
const colorOf = (id) => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

function Cover({ book, w = 84, h = 124 }) {
  return (
    <svg width={w} height={h} viewBox="0 0 84 124" aria-hidden="true" style={{ borderRadius: 6, boxShadow: '0 8px 18px rgba(27,32,51,.2)', flex: `0 0 ${w}px` }}>
      <rect width="84" height="124" rx="6" fill={colorOf(book.id)} /><rect width="7" height="124" fill="#000" opacity=".12" />
      <circle cx="52" cy="46" r="20" fill="#FFD36E" opacity=".85" /><rect x="16" y="86" width="52" height="4" rx="2" fill="#fff" opacity=".8" /><rect x="16" y="96" width="36" height="4" rx="2" fill="#fff" opacity=".6" />
    </svg>
  );
}

function BookSheet({ onSave, onClose }) {
  const [f, setF] = useState({ title: '', author: '', pages: '', status: 'want' });
  return (
    <Sheet title="Add a book" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="mz-input" autoFocus placeholder="Title" aria-label="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input className="mz-input" placeholder="Author" aria-label="Author" value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} />
        <input className="mz-input" inputMode="numeric" placeholder="Pages" aria-label="Pages" value={f.pages} onChange={(e) => setF({ ...f, pages: e.target.value.replace(/\D/g, '') })} />
        <div className="mz-chips">{[['reading', 'Reading now'], ['want', 'Want to read'], ['read', 'Already read']].map(([k, l]) => <button key={k} className={'mz-chip' + (f.status === k ? ' on' : '')} onClick={() => setF({ ...f, status: k })}>{l}</button>)}</div>
        <button className="mz-btn" disabled={!f.title.trim() || !f.pages} onClick={() => onSave({ id: uid(), title: f.title.trim(), author: f.author.trim(), pages: Number(f.pages), page: f.status === 'read' ? Number(f.pages) : 0, status: f.status, finished: f.status === 'read' ? todayISO() : null })}>Save</button>
      </div>
    </Sheet>
  );
}

export default function Library({ onSettings, onAdd }) {
  const today = todayISO();
  const [m, , patch] = useMizan();
  const L = m.library;
  const [sheet, setSheet] = useState(false);
  const [filter, setFilter] = useState('all');
  const set = (fn) => patch('library', fn);
  const cur = L.books.find((b) => b.id === L.current) || L.books.find((b) => b.status === 'reading');
  const year = today.slice(0, 4);
  const readThisYear = L.books.filter((b) => b.status === 'read' && (b.finished || '').startsWith(year)).length;
  const queue = L.books.filter((b) => b.status === 'want');
  const shelf = L.books.filter((b) => filter === 'all' || b.status === filter);
  const days = Array.from({ length: 84 }, (_, i) => addDays(today, i - 83));
  const vals = days.map((d) => L.log[d] || 0);
  const daysRead = vals.filter(Boolean).length;
  const pace = Math.max(1, Math.round(vals.slice(-14).reduce((a, v) => a + v, 0) / 14) || 20);
  const level = (v) => (v === 0 ? 0 : v < 10 ? 1 : v < 25 ? 2 : v < 40 ? 3 : 4);
  const SH = ['#F1F3F9', '#D7CFF3', '#AE9DE8', '#8466D6', '#5A3FB0'];

  const addPages = (n) => {
    if (!cur) return;
    set((l) => ({ ...l, current: cur.id, log: { ...l.log, [today]: (l.log[today] || 0) + n }, books: l.books.map((b) => (b.id === cur.id ? { ...b, page: Math.min(b.pages, b.page + n) } : b)) }));
  };
  const finish = () => set((l) => ({ ...l, current: null, books: l.books.map((b) => (b.id === cur.id ? { ...b, page: b.pages, status: 'read', finished: today } : b)) }));
  const start = (b) => set((l) => ({ ...l, current: b.id, books: l.books.map((x) => (x.id === b.id ? { ...x, status: 'reading' } : x.id === l.current && x.status === 'reading' ? { ...x, status: 'want' } : x)) }));
  const eta = cur ? addDays(today, Math.ceil((cur.pages - cur.page) / pace)) : null;

  return (
    <>
      <Hero motif="books" label="Library" title="Reading" italic="& learning." sub={`${readThisYear} book${readThisYear === 1 ? '' : 's'} this year, one chapter at a time.`} onSettings={onSettings} onAdd={onAdd} />

      <Card icon="book" t="purple" title="Reading now" sub={cur ? `${cur.pages - cur.page} pages left` : 'Pick a book to start'} right={<button className="mz-btn sm" onClick={() => setSheet(true)}>+ Book</button>}>
        {cur ? (
          <>
            <div style={{ display: 'flex', gap: 16 }}>
              <Cover book={cur} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20, lineHeight: 1.15 }}>{cur.title}</span>
                <span className="mz-muted" style={{ fontSize: 13 }}>{cur.author}</span>
                <span style={{ fontSize: 13 }}>Page <b>{cur.page}</b> of {cur.pages} · {Math.round((cur.page / cur.pages) * 100)}%</span>
                <div style={{ height: 8, background: 'var(--t-purple)', borderRadius: 4 }}><div style={{ height: 8, width: `${(cur.page / cur.pages) * 100}%`, background: 'var(--s-purple)', borderRadius: 4, transition: 'width .6s' }} /></div>
                <span className="mz-muted">Done by {formatDate(eta, { weekday: 'short', day: 'numeric', month: 'short' })} at {pace} pages a day</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="mz-btn" style={{ flex: 1, background: 'var(--s-purple)' }} onClick={() => addPages(10)}>+10 pages</button>
              <button className="mz-btn soft" style={{ flex: 1 }} onClick={finish}>I finished it</button>
            </div>
          </>
        ) : <p className="mz-empty">Add a book, or start one from Next up.</p>}
      </Card>

      <Card icon="target" t="purple" title="Reading goal" sub={`${L.goal} books in ${year}`}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <Ring pct={(readThisYear / L.goal) * 100} size={96} sw={9} t="purple"><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 24 }}>{readThisYear}</span></Ring>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 18 }}>{readThisYear} of {L.goal} books</span>
            <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button className="mz-btn sm soft" onClick={() => set((l) => ({ ...l, goal: Math.max(1, l.goal - 1) }))} aria-label="Lower goal">−</button>
              <button className="mz-btn sm soft" onClick={() => set((l) => ({ ...l, goal: l.goal + 1 }))} aria-label="Raise goal">+</button>
            </span>
          </div>
        </div>
      </Card>

      <Card icon="shelf" t="orange" title="Your shelf" sub={`${L.books.length} books`}>
        <div className="mz-chips">{[['all', `All ${L.books.length}`], ['read', `Read ${L.books.filter((b) => b.status === 'read').length}`], ['reading', `Reading ${L.books.filter((b) => b.status === 'reading').length}`], ['want', `Want ${queue.length}`]].map(([k, l]) => <button key={k} className={'mz-chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}</div>
        {shelf.length ? (
          <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 150, padding: '0 6px', borderBottom: '8px solid #D9C3A5', borderRadius: 4, overflowX: 'auto' }}>
            {shelf.map((b) => (
              <button key={b.id} aria-label={b.title} onClick={() => b.status !== 'read' && start(b)} style={{ flex: '0 0 30px', height: 100 + (b.pages % 40), borderRadius: '4px 4px 2px 2px', border: 0, background: colorOf(b.id), padding: 0, display: 'grid', placeItems: 'center' }}>
                <span style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', fontSize: 10, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', maxHeight: 96 }}>{b.title}</span>
              </button>
            ))}
          </div>
        ) : <p className="mz-empty">Nothing here yet.</p>}
      </Card>

      {queue.length > 0 && (
        <Card icon="list" t="indigo" title="Next up" sub={`${queue.length} books in the pile`}>
          <div>
            {queue.map((b, i) => (
              <div key={b.id} className="mz-row">
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', width: 14 }}>{i + 1}</span>
                <Cover book={b} w={36} h={52} />
                <div className="tx"><b>{b.title}</b><span>{b.author} · {b.pages}p</span></div>
                <button className="mz-btn sm soft" onClick={() => start(b)}>Start</button>
              </div>
            ))}
          </div>
          <Stats cols={2} items={[['Pages in the pile', queue.reduce((a, b) => a + b.pages, 0)], ['At your pace', `${Math.ceil(queue.reduce((a, b) => a + b.pages, 0) / pace)} days`]]} />
        </Card>
      )}

      <Card icon="grid" t="purple" title="Last 12 weeks" sub="One square a day · darker means more pages">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gridTemplateRows: 'repeat(7, 14px)', gridAutoFlow: 'column', gap: 4 }}>
          {days.map((d, i) => <span key={d} title={`${formatDate(d, { day: 'numeric', month: 'short' })} · ${vals[i]} pages`} style={{ borderRadius: 3, background: SH[level(vals[i])] }} />)}
        </div>
        <Stats items={[['Best day', `${Math.max(0, ...vals)} pages`], ['Days read', `${daysRead} of 84`], ['Average', `${Math.round(vals.reduce((a, v) => a + v, 0) / 84)} a day`]]} />
      </Card>

      {sheet && <BookSheet onClose={() => setSheet(false)} onSave={(b) => { set((l) => ({ ...l, books: [...l.books, b], current: b.status === 'reading' ? b.id : l.current })); setSheet(false); }} />}
    </>
  );
}
