// Qur'an (from Jannah): surah / juz lists, continue reading, bookmarks, and a word-by-word reader with
// English and Tamil, verse notes, recitation, and "I read up to page N" feeding Deen's khatam plan.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sheet, useToast } from '../../shell/ui.jsx';
import { todayISO } from '../../core/dates.js';
import { Hero, Icon } from '../ui.jsx';
import VerseCard from '../VerseCard.jsx';
import { useMizan } from '../data.js';
import { loadIndex, loadSura, JUZ, BISMILLAH, arNum, verseUrl, wordUrl, playAudio, stopAudio } from '../quran.js';

const key = (s, a) => `${s}:${a}`;
const PlayIcon = ({ on }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{on ? <rect x="7" y="7" width="10" height="10" rx="2" /> : <path d="M8 5.5v13l11-6.5z" />}</svg>
);
const Bookmark = ({ on }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M7 4h10v16l-5-4-5 4z" /></svg>
);

function SurahList({ idx, q, onOpen, onSettings }) {
  const [mode, setMode] = useState('sura');
  const [find, setFind] = useState('');
  const name = (n) => idx[n - 1][1];
  const f = find.trim().toLowerCase();
  const list = f ? idx.filter(([n, nm, , mean]) => `${n} ${nm} ${mean}`.toLowerCase().includes(f)) : idx;
  return (
    <>
      <Hero motif="mushaf" label="Qur'an" title="Read," italic="word by word." sub="Arabic with English and Tamil meanings under every word." onSettings={onSettings} />
      <VerseCard tamil go={(_, at) => onOpen(at.s, at.a)} />
      {q.last && (
        <section className="mz-card">
          <button className="mz-row mz-plain" style={{ borderTop: 0 }} onClick={() => onOpen(q.last.s, q.last.a)}>
            <span className="mz-badge" style={{ background: 'var(--t-teal)' }}><Icon name="book" color="var(--s-teal)" /></span>
            <div className="tx"><b>Continue reading</b><span>{name(q.last.s)}, verse {q.last.a}</span></div>
            <Icon name="chev" size={18} color="#A3A9BD" />
          </button>
        </section>
      )}
      {q.marks.length > 0 && (
        <section className="mz-card">
          <div className="mz-card-head"><div className="tx"><h2>Bookmarks</h2><small>{q.marks.length} saved</small></div></div>
          <div>
            {q.marks.map((k) => {
              const [s, a] = k.split(':').map(Number);
              return (
                <button key={k} className="mz-row mz-plain" onClick={() => onOpen(s, a)}>
                  <div className="tx"><b>{name(s)} {k}</b>{q.notes[k] && <span>{q.notes[k]}</span>}</div>
                  <Icon name="chev" size={16} color="#A3A9BD" />
                </button>
              );
            })}
          </div>
        </section>
      )}
      <div className="mz-seg"><button className={mode === 'sura' ? 'on' : ''} onClick={() => setMode('sura')}>Surah</button><button className={mode === 'juz' ? 'on' : ''} onClick={() => setMode('juz')}>Juz</button></div>
      <section className="mz-card" style={{ gap: 6 }}>
        {mode === 'sura' && <input className="mz-input" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a surah by name or number" aria-label="Find a surah" />}
        {mode === 'sura' && list.map(([n, nm, ar, mean, count, place]) => (
          <button key={n} className="mz-srow" onClick={() => onOpen(n, 1)}>
            <span className="num">{n}</span>
            <span className="tx"><b>{nm}</b><span>{mean} · {count} verses · {place}</span></span>
            <span className="ar" lang="ar">{ar}</span>
          </button>
        ))}
        {mode === 'juz' && JUZ.map((k, i) => {
          const [s, a] = k.split(':').map(Number);
          return (
            <button key={k} className="mz-srow" onClick={() => onOpen(s, a)}>
              <span className="num">{i + 1}</span>
              <span className="tx"><b>Juz {i + 1}</b><span>Begins at {name(s)} {k}</span></span>
            </button>
          );
        })}
      </section>
      <p className="mz-muted" style={{ margin: '14px 20px 0', textAlign: 'center' }}>Arabic: Uthmani script. English: Saheeh International. Tamil: Jan Trust Foundation. Word meanings and recitation (Mishary Alafasy) from quran.com; recitation needs the internet.</p>
    </>
  );
}

function Reader({ idx, n, start, q, patchQ, onBack, onOpen }) {
  const [verses, setVerses] = useState(null);
  const [playing, setPlaying] = useState(null); // verse number
  const [word, setWord] = useState(null); // { a, w }
  const [note, setNote] = useState(null); // verse key
  const [settings, setSettings] = useState(false);
  const [m, , patch] = useMizan();
  const toast = useToast();
  const o = q.set;
  const [, nm, ar, mean, count, place, , bism] = idx[n - 1];
  const [top, setTop] = useState(start);
  const playRef = useRef(null);

  useEffect(() => { let alive = true; setVerses(null); loadSura(n).then((v) => alive && setVerses(v)).catch(() => toast('Could not open this surah')); return () => { alive = false; }; }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!verses) return;
    if (start > 1) requestAnimationFrame(() => document.getElementById(`v${start}`)?.scrollIntoView({ block: 'start' }));
    else window.scrollTo(0, 0);
  }, [verses]); // eslint-disable-line react-hooks/exhaustive-deps
  // Remember where you are, quietly, as you scroll.
  useEffect(() => {
    let t;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const el = [...document.querySelectorAll('.mz-qv')].find((e) => e.getBoundingClientRect().bottom > 120);
        if (el) { const a = Number(el.dataset.a); setTop(a); patchQ((x) => ({ ...x, last: { s: n, a } })); }
      }, 400);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); clearTimeout(t); };
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopAudio(), []);

  const stop = () => { stopAudio(); playRef.current = null; setPlaying(null); };
  const playFrom = (a) => {
    if (!verses || a > verses.length) return stop();
    playRef.current = a;
    setPlaying(a);
    document.getElementById(`v${a}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    playAudio(verseUrl(n, a), (err) => {
      if (err) { stop(); toast('Recitation needs the internet'); return; }
      if (playRef.current === a) playFrom(a + 1);
    });
  };
  const toggleMark = (k) => patchQ((x) => ({ ...x, marks: x.marks.includes(k) ? x.marks.filter((y) => y !== k) : [...x.marks, k] }));
  const setO = (p) => patchQ((x) => ({ ...x, set: { ...x.set, ...p } }));

  // Deen's khatam plan counts pages read; offer to move it to the page you're on.
  const curPage = verses?.[Math.max(0, (top || 1) - 1)]?.[1] || 0;
  const planPage = m.deen.quran.page;
  const markPages = () => {
    const add = curPage - planPage;
    const today = todayISO();
    patch('deen', (x) => ({ ...x, quran: { ...x.quran, page: curPage, log: { ...x.quran.log, [today]: (x.quran.log[today] || 0) + add } } }));
    toast(`${add} page${add === 1 ? '' : 's'} added to your reading plan`);
  };

  const w = word && verses ? verses[word.a - 1][5][word.w - 1] : null;
  return (
    <>
      <div className="mz-qhead">
        <button className="mz-ghost back" onClick={onBack} aria-label="Back to the surah list"><Icon name="chev" size={18} /></button>
        <div className="tx"><b>{nm}</b><span>{mean} · {count} verses · {place}</span></div>
        <button className="mz-ghost" onClick={() => (playing ? stop() : playFrom(q.last?.s === n ? q.last.a : 1))} aria-label={playing ? 'Stop recitation' : 'Play this surah'}><PlayIcon on={!!playing} /></button>
        <button className="mz-ghost" onClick={() => setSettings(true)} aria-label="Reading settings"><Icon name="gear" size={17} /></button>
      </div>
      <div className="mz-qtitle"><span className="ar" lang="ar">{ar}</span></div>
      <div className="mz-chips mz-filter" style={{ justifyContent: 'center' }}>
        {[['wbw', 'Word by word'], ['en', 'English'], ['ta', 'தமிழ்']].map(([k, l]) => (
          <button key={k} className={'mz-chip' + (o[k] ? ' on' : '')} aria-pressed={!!o[k]} onClick={() => setO({ [k]: !o[k] })}>{l}</button>
        ))}
      </div>
      {bism && n !== 1 && n !== 9 && <p className="mz-bism" lang="ar" dir="rtl">{BISMILLAH}</p>}
      {!verses && <p className="mz-empty" style={{ padding: 30 }}>Opening…</p>}
      {verses && (
        <section className="mz-card mz-qlist">
          {verses.map(([, page, juz, en, ta, words], i) => {
            const a = i + 1;
            const k = key(n, a);
            return (
              <article key={a} id={`v${a}`} data-a={a} className={'mz-qv' + (playing === a ? ' playing' : '')}>
                <div className="bar">
                  <b className="vn">{a}</b><small>Juz {juz} · page {page}</small>
                  <span>
                    <button className="mz-qi" onClick={() => (playing === a ? stop() : playFrom(a))} aria-label={`${playing === a ? 'Stop' : 'Play'} verse ${a}`}><PlayIcon on={playing === a} /></button>
                    <button className={'mz-qi' + (q.marks.includes(k) ? ' on' : '')} onClick={() => toggleMark(k)} aria-pressed={q.marks.includes(k)} aria-label={`Bookmark verse ${a}`}><Bookmark on={q.marks.includes(k)} /></button>
                    <button className={'mz-qi' + (q.notes[k] ? ' on' : '')} onClick={() => setNote(k)} aria-label={`Note on verse ${a}`}><Icon name="note" size={16} /></button>
                  </span>
                </div>
                <p className="qar" lang="ar" dir="rtl" style={{ fontSize: o.size }}>
                  {words.map((x, j) => (
                    <button key={j} className="w" onClick={() => setWord({ a, w: j + 1 })}>
                      {x[0]}{o.wbw && <small lang={o.wl}>{o.wl === 'ta' ? x[2] : x[1]}</small>}
                    </button>
                  ))}
                  <span className="end">{arNum(a)}</span>
                </p>
                {o.en && <p className="qen">{en}</p>}
                {o.ta && <p className="qta" lang="ta">{ta}</p>}
                {q.notes[k] && <p className="qnote"><Icon name="note" size={13} /> {q.notes[k]}</p>}
              </article>
            );
          })}
        </section>
      )}
      {verses && curPage > planPage && (
        <div style={{ margin: '14px 12px 0' }}>
          <button className="mz-btn" style={{ width: '100%' }} onClick={markPages}>I read up to page {curPage} · add to my plan</button>
        </div>
      )}
      {verses && (
        <div className="mz-grid2" style={{ margin: '14px 12px 0' }}>
          {n > 1 ? <button className="mz-btn soft" onClick={() => onOpen(n - 1, 1)}>‹ {idx[n - 2][1]}</button> : <span />}
          {n < 114 ? <button className="mz-btn soft" onClick={() => onOpen(n + 1, 1)}>{idx[n][1]} ›</button> : <span />}
        </div>
      )}

      {w && (
        <Sheet title={`Verse ${word.a}, word ${word.w}`} onClose={() => setWord(null)}>
          <div className="mz-word">
            <p className="ar" lang="ar" dir="rtl">{w[0]}</p>
            <p className="mz-muted">{w[3]}</p>
            <p className="big">{w[1]}</p>
            <p className="big" lang="ta">{w[2]}</p>
            <button className="mz-btn soft" onClick={() => playAudio(wordUrl(n, word.a, word.w), (e) => e && toast('Recitation needs the internet'))}><PlayIcon /> Hear it</button>
          </div>
        </Sheet>
      )}
      {note && <NoteSheet k={note} value={q.notes[note] || ''} onClose={() => setNote(null)}
        onSave={(text) => { patchQ((x) => { const notes = { ...x.notes }; if (text) notes[note] = text; else delete notes[note]; return { ...x, notes }; }); setNote(null); toast(text ? 'Note saved' : 'Note removed'); }} />}
      {settings && (
        <Sheet title="Reading" onClose={() => setSettings(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="mz-label">Meaning under each word</p>
            <div className="mz-seg" style={{ margin: 0 }}>
              <button className={o.wl === 'en' ? 'on' : ''} onClick={() => setO({ wl: 'en', wbw: true })}>English</button>
              <button className={o.wl === 'ta' ? 'on' : ''} onClick={() => setO({ wl: 'ta', wbw: true })}>தமிழ்</button>
              <button className={!o.wbw ? 'on' : ''} onClick={() => setO({ wbw: false })}>Off</button>
            </div>
            <div className="mz-row" style={{ borderTop: 0 }}>
              <div className="tx"><b>Arabic size</b><span>{o.size}</span></div>
              <button className="mz-ghost" onClick={() => setO({ size: Math.max(20, o.size - 2) })} aria-label="Smaller">−</button>
              <button className="mz-ghost" onClick={() => setO({ size: Math.min(48, o.size + 2) })} aria-label="Bigger">+</button>
            </div>
            <p className="mz-bism" lang="ar" dir="rtl" style={{ fontSize: o.size, margin: 0 }}>{BISMILLAH}</p>
          </div>
        </Sheet>
      )}
    </>
  );
}

function NoteSheet({ k, value, onClose, onSave }) {
  const [text, setText] = useState(value);
  return (
    <Sheet title={`Note on ${k}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <textarea className="mz-input" style={{ height: 120, padding: 12 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="What does this verse say to you?" aria-label="Note" />
        <button className="mz-btn" onClick={() => onSave(text.trim())}>{text.trim() ? 'Save note' : value ? 'Remove note' : 'Close'}</button>
      </div>
    </Sheet>
  );
}

export default function QuranTab({ onSettings, open }) {
  const [m, update] = useMizan();
  const q = m.quran;
  const patchQ = (fn) => update((d) => ({ ...d, quran: fn(d.quran) }));
  const [idx, setIdx] = useState(null);
  const [at, setAt] = useState(open || null); // { s, a }
  const toast = useToast();
  useEffect(() => { loadIndex().then(setIdx).catch(() => toast('Could not open the Qur\'an text')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) setAt(open); }, [open]);
  useEffect(() => {
    window.__assistBack = () => { if (at) { stopAudio(); setAt(null); window.scrollTo(0, 0); return true; } return false; };
    return () => { window.__assistBack = null; };
  }, [at]);
  const openAt = (s, a) => { stopAudio(); setAt({ s, a, t: Date.now() }); patchQ((x) => ({ ...x, last: { s, a } })); };
  const view = useMemo(() => (at ? 'read' : 'list'), [at]);
  if (!idx) return <><Hero motif="mushaf" label="Qur'an" title="Read," italic="word by word." onSettings={onSettings} /><p className="mz-empty" style={{ padding: 30 }}>Opening the Qur'an…</p></>;
  return view === 'read'
    ? <div className="mz-page in-right" key={`${at.s}-${at.t}`} style={{ paddingBottom: 0 }}><Reader idx={idx} n={at.s} start={at.a} q={q} patchQ={patchQ} onOpen={openAt} onBack={() => { stopAudio(); setAt(null); window.scrollTo(0, 0); }} /></div>
    : <SurahList idx={idx} q={q} onOpen={openAt} onSettings={onSettings} />;
}
