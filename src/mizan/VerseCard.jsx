// Verse of the day: the same ayah all day (src/mizan/dailyVerse.js), Arabic with English and Tamil;
// tap to read it in place in the Qur'an.
import { useEffect, useState } from 'react';
import { todayISO } from '../core/dates.js';
import { dailyVerse } from './dailyVerse.js';
import { Icon } from './ui.jsx';

export default function VerseCard({ go, tamil = false }) {
  const [v, setV] = useState(null);
  const day = todayISO();
  useEffect(() => { let alive = true; dailyVerse(day).then((x) => alive && setV(x)).catch(() => {}); return () => { alive = false; }; }, [day]);
  if (!v) return null;
  return (
    <section className="mz-card mz-verse">
      <div className="mz-verse-head">
        <span className="mz-label" style={{ margin: 0 }}>Verse of the day</span>
        <span className="ref">{v.sura} · {v.ref}</span>
      </div>
      <p className="ar" lang="ar" dir="rtl">{v.ar}</p>
      <p className="en">“{v.en}”</p>
      {tamil && <p className="ta" lang="ta">{v.ta}</p>}
      {go && (
        <button className="mz-btn soft sm" onClick={() => go('quran', { s: v.s, a: v.a })}>
          <Icon name="book" size={15} /> Read it in {v.sura}
        </button>
      )}
    </section>
  );
}
