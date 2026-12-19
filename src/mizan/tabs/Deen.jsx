// Deen: prayers (times worked out on the phone), Qur'an, Ramadan countdown / day, sadaqah, last blood donation.
import { Fragment, useState } from 'react';
import { useData } from '../../core/store.js';
import { todayISO, addDays, formatDate, daysBetween } from '../../core/dates.js';
import { nextRamadan, ramadansBetween, ramadanDay } from '../../apps/wfo/ramadan.js';
import { bloodTask, donations, eligibleOn, logDonation, addBloodTask } from '../../apps/tasks/blood.js';
import { Sheet, useToast } from '../../shell/ui.jsx';
import { Hero, Card, Ring, Pill, Stats, Bar, Check, Icon, uid, inr } from '../ui.jsx';
import { useNow } from '../Scene.jsx';
import { useMizan, weekDays } from '../data.js';
import { timesOn, nextPrayer, untilLabel, fmt, PRAYERS } from '../prayer.js';
import { AFTER_SALAH, MOMENTS, momentsNow } from '../duas.js';

// One dua: Arabic, transliteration, meaning, reference; a tap counter when it is said N times.
function Dua({ d, open: startOpen = true }) {
  const [n, setN] = useState(0);
  const [open, setOpen] = useState(startOpen);
  const done = d.n && n >= d.n;
  const tap = () => { if (done) return; navigator.vibrate?.(n + 1 >= d.n ? [60, 40, 60] : 12); setN(n + 1); };
  return (
    <div className={'mz-dua' + (done ? ' done' : '')}>
      <button className="mz-plain hd" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b>{d.t}</b><span className="mz-muted">{d.ref}</span>
      </button>
      {open && (
        <>
          <p className="ar" lang="ar" dir="rtl">{d.ar}</p>
          {d.tr && <p className="tr">{d.tr}</p>}
          {d.m && <p className="m">{d.m}</p>}
          {d.do?.length > 0 && <ul>{d.do.map((x) => <li key={x}>{x}</li>)}</ul>}
          {d.n && (
            <button className="mz-count" onClick={tap} onDoubleClick={() => setN(0)} aria-label={`Count, ${n} of ${d.n}`}>
              <span>{done ? '✓' : n}</span><small>{done ? 'done' : `of ${d.n} · tap`}</small>
            </button>
          )}
        </>
      )}
    </div>
  );
}

function AdhkarSheet({ prayer, onClose, onOpenQuran }) {
  const list = AFTER_SALAH.filter((d) => !d.only || !prayer || d.only.includes(prayer));
  return (
    <Sheet title={prayer ? `After ${prayer}` : 'After salah'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {list.map((d) => <Dua key={d.id} d={d} />)}
        <button className="mz-btn soft" onClick={onOpenQuran}>Open Ayat al-Kursi in the Qur'an</button>
        <p className="mz-muted" style={{ textAlign: 'center' }}>Have a scholar you trust check the wording and references.</p>
      </div>
    </Sheet>
  );
}

function DuasSheet({ onClose }) {
  return (
    <Sheet title="Duas for the day" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {MOMENTS.map((d) => <Dua key={d.id} d={d} open={false} />)}
        <p className="mz-muted" style={{ textAlign: 'center' }}>From Hisn al-Muslim and the hadith collections named.</p>
      </div>
    </Sheet>
  );
}

const LOOK = { on: ['On time', 'var(--t-green)', 'var(--d-green)'], late: ['Late', 'var(--t-orange)', 'var(--d-orange)'], missed: ['Missed', 'var(--t-red)', 'var(--d-red)'] };
const CYCLE = { undefined: 'on', on: 'late', late: 'missed', missed: undefined };
const COLOR = { on: '#1F8A5B', late: '#E8A03F', missed: '#A3352F' };

function hijri(d) {
  try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(d).replace(' AH', ''); } catch { return ''; }
}

function DonationSheet({ onClose, onSave }) {
  const [date, setDate] = useState(todayISO());
  const [hospital, setHospital] = useState('');
  return (
    <Sheet title="Log a donation" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="mz-muted">Date<input className="mz-input" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <input className="mz-input" value={hospital} onChange={(e) => setHospital(e.target.value)} placeholder="Hospital or camp" aria-label="Hospital or camp" />
        <button className="mz-btn" disabled={!date} onClick={() => onSave({ date, hospital: hospital.trim(), voluntary: true })}>Save</button>
      </div>
    </Sheet>
  );
}

export default function Deen({ onSettings, onAdd, go }) {
  const now = useNow(30000);
  const today = todayISO(now);
  const [m, update, patch] = useMizan();
  const [wfo] = useData('wfo');
  const [tasks, setTasks] = useData('tasks');
  const toast = useToast();
  const [sheet, setSheet] = useState(null);
  const [sadaqah, setSadaqah] = useState({ amount: '', what: '' });
  const deen = m.deen;
  const opts = { method: deen.method, school: deen.school };
  const t = timesOn(today, opts);
  const np = nextPrayer(now, opts);
  const day = deen.prayers[today] || {};
  const prayedCount = PRAYERS.filter((p) => day[p] === 'on' || day[p] === 'late').length;
  const fajrStreak = (() => { let n = 0, d = day.Fajr === 'on' ? today : addDays(today, -1); while (deen.prayers[d]?.Fajr === 'on') { n += 1; d = addDays(d, -1); } return n; })();
  const setPrayer = (name, v) => patch('deen', (x) => ({ ...x, prayers: { ...x.prayers, [today]: { ...(x.prayers[today] || {}), [name]: v } } }));

  const lastPrayed = [...PRAYERS].reverse().find((p) => day[p] === 'on' || day[p] === 'late') || '';
  const [adhkar, setAdhkar] = useState(null);
  const [duas, setDuas] = useState(false);
  const nowDuas = momentsNow(t, now).map((id) => MOMENTS.find((x) => x.id === id)).filter(Boolean);

  // Qur'an
  const q = deen.quran;
  const qToday = q.log[today] || 0;
  const leftPages = Math.max(0, 604 - q.page);
  const khatam = addDays(today, Math.ceil(leftPages / Math.max(1, q.perDay)));
  const addPage = (n) => patch('deen', (x) => ({ ...x, quran: { ...x.quran, page: Math.min(604, x.quran.page + n), log: { ...x.quran.log, [today]: (x.quran.log[today] || 0) + n } } }));

  // Ramadan: from the WFO planner's Ramadan dates (feed, your own date, or the Islamic calendar).
  const rNext = wfo ? nextRamadan(wfo, today) : null;
  const periods = wfo ? ramadansBetween(wfo, addDays(today, -40), addDays(today, 40)) : [];
  const rd = ramadanDay(periods, today);
  const daysTo = rNext ? daysBetween(today, rNext.start) : null;
  const fasts = deen.fasts || {};
  const kept = rd ? Object.keys(fasts).filter((d) => d >= rd.r.start && d <= today && fasts[d]).length : 0;

  // Sadaqah this month
  const ym = today.slice(0, 7);
  const monthGiven = deen.sadaqah.filter((s) => s.date.startsWith(ym)).reduce((a, s) => a + s.amount, 0);
  const addSadaqah = () => {
    const amount = Number(sadaqah.amount);
    if (!(amount > 0)) return;
    patch('deen', (x) => ({ ...x, sadaqah: [{ id: uid(), date: today, amount, what: sadaqah.what.trim() || 'Sadaqah' }, ...x.sadaqah] }));
    setSadaqah({ amount: '', what: '' });
  };

  // Blood donation (the Tasks blood card)
  const bt = bloodTask(tasks);
  const list = bt ? donations(bt) : [];
  const last = list[0];
  const eligible = last ? eligibleOn(last.date) : null;
  const daysLeft = eligible ? Math.max(0, daysBetween(today, eligible)) : 0;
  const saveDonation = (d) => {
    setTasks((s) => {
      let next = s;
      if (!bloodTask(next)) next = addBloodTask(next, today);
      return logDonation(next, bloodTask(next).id, d);
    });
    setSheet(null);
    toast('Donation logged. JazakAllah khair.');
  };

  const week = weekDays(today);
  return (
    <>
      <Hero motif="mosque" label={`Deen · ${hijri(now)}`} title="Stay close," italic="every day." sub="Prayers, duas, Qur'an, fasting, giving, and your blood donations." onSettings={onSettings} onAdd={onAdd} />

      <Card icon="mosque" t="indigo" title="Prayers" sub={`${prayedCount} of 5 today${fajrStreak ? ` · Fajr on time ${fajrStreak} day${fajrStreak === 1 ? '' : 's'}` : ''}`}>
        <div style={{ borderRadius: 18, background: '#2C3A6B', color: '#EEF0FA', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#C9C4F0' }}>Next prayer</span>
            <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 24 }}>{np.name} · {fmt(np.at)}</span>
            <span style={{ fontSize: 12, color: '#C9C4F0' }}>in {untilLabel(np.at, now)} · {np.place}</span>
          </div>
          <Ring pct={100 - Math.min(100, ((np.at - now) / (5 * 3600 * 1000)) * 100)} size={60} sw={5} t="purple" track="#3B4A80"><span style={{ color: '#fff' }}>{untilLabel(np.at, now)}</span></Ring>
        </div>
        <div>
          {t.list.map((p) => {
            const st = day[p.name];
            const due = !st && p.at <= now;
            const up = !st && p.at > now;
            const look = st ? LOOK[st] : due ? ['Mark prayed', 'var(--indigo)', '#fff'] : ['Upcoming', '#F1F3F9', 'var(--muted)'];
            return (
              <div key={p.name} className="mz-row">
                <div className="tx"><b style={{ fontSize: 15 }}>{p.name}</b><span>{fmt(p.at)}{due ? ' · now' : ''}</span></div>
                <button disabled={up} onClick={() => setPrayer(p.name, CYCLE[st])} aria-label={`${p.name}: ${look[0]}`}
                  style={{ height: 36, minWidth: 100, padding: '0 12px', borderRadius: 18, border: 0, fontSize: 12, fontWeight: 600, background: look[1], color: look[2], transition: 'background .2s' }}>{look[0]}</button>
              </div>
            );
          })}
        </div>
        <p className="mz-muted">Tap to mark: on time → late → missed · sunrise {fmt(t.sunrise)} · {t.place}</p>
        {lastPrayed && (
          <button className="mz-btn" style={{ background: 'var(--s-teal)' }} onClick={() => setAdhkar(lastPrayed)}>
            <Icon name="hand" size={16} color="#fff" />Adhkar after {lastPrayed}
          </button>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))', gap: 4, alignItems: 'center', fontSize: 10, color: 'var(--muted)' }}>
          <span />{week.map((d) => <span key={d} style={{ textAlign: 'center' }}>{formatDate(d, { weekday: 'narrow' })}</span>)}
          {PRAYERS.map((p) => (
            <Fragment key={p}>
              <span>{p}</span>
              {week.map((d) => <span key={p + d} style={{ height: 14, borderRadius: 4, background: COLOR[deen.prayers[d]?.[p]] || '#ECEEF4' }} />)}
            </Fragment>
          ))}
        </div>
      </Card>

      <Card icon="hand" t="purple" title="Duas" sub="After salah, and for each moment of the day">
        <button className="mz-row mz-plain" style={{ borderTop: 0 }} onClick={() => setAdhkar('')}>
          <span className="mz-badge" style={{ background: 'var(--t-teal)' }}><Icon name="mosque" color="var(--s-teal)" /></span>
          <div className="tx"><b>After salah</b><span>Istighfar, tasbih 33 · 33 · 33, Ayat al-Kursi, the last three surahs</span></div>
          <Icon name="chev" size={16} color="#A3A9BD" />
        </button>
        {nowDuas.map((d) => <Dua key={d.id} d={d} open={false} />)}
        <button className="mz-btn soft" onClick={() => setDuas(true)}>All {MOMENTS.length} duas for the day</button>
      </Card>

      <Card icon="book" t="teal" title="Qur'an" sub={`Reading plan · ${q.perDay} pages a day`}
        right={<button className="mz-btn sm" style={{ background: 'var(--s-teal)' }} onClick={() => go('quran', m.quran.last || null)}>{m.quran.last ? 'Continue' : 'Read'}</button>}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <Ring pct={(q.page / 604) * 100} size={96} sw={9} t="teal"><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20 }}>{Math.round((q.page / 604) * 100)}%</span></Ring>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 20 }}>Page {q.page} of 604</span>
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>Juz {Math.max(1, Math.min(30, Math.floor((q.page - 2) / 20) + 1))} · khatam by {formatDate(khatam, { day: 'numeric', month: 'short' })}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--d-teal)' }}>Today: {qToday} of {q.perDay} pages</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="mz-btn" style={{ flex: 1, background: 'var(--s-teal)' }} onClick={() => addPage(1)}>+1 page</button>
          <button className="mz-btn soft" style={{ flex: 1 }} onClick={() => addPage(q.perDay)}>+{q.perDay} pages</button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="mz-muted">Pages a day</span>
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="mz-btn sm soft" onClick={() => patch('deen', (x) => ({ ...x, quran: { ...x.quran, perDay: Math.max(1, x.quran.perDay - 1) } }))} aria-label="Fewer pages">−</button>
            <b style={{ minWidth: 24, textAlign: 'center' }}>{q.perDay}</b>
            <button className="mz-btn sm soft" onClick={() => patch('deen', (x) => ({ ...x, quran: { ...x.quran, perDay: Math.min(40, x.quran.perDay + 1) } }))} aria-label="More pages">+</button>
          </span>
        </div>
      </Card>

      <Card icon="moon" t="green" title="Fasting" sub={rd ? `Ramadan · day ${rd.day}` : 'Days until Ramadan'}>
        {rd ? (
          <>
            <div style={{ borderRadius: 20, background: '#2C3A6B', color: '#EEF0FA', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <div><span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#C9C4F0' }}>Ramadan{rd.last ? ' · last 10 nights' : ''}</span><p style={{ margin: '2px 0 0', fontFamily: 'var(--mz-serif)', fontSize: 36, lineHeight: 1 }}>Day {rd.day}</p></div>
                <span style={{ fontSize: 13, color: '#C9C4F0' }}>{Math.max(0, rd.r.days - rd.day)} days to go</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${rd.r.days}, minmax(0, 1fr))`, gap: 2 }}>
                {Array.from({ length: rd.r.days }, (_, k) => <span key={k} style={{ height: 10, borderRadius: 2, background: k < rd.day - 1 ? '#8FD0AE' : k === rd.day - 1 ? '#F6E7B8' : '#3B4A80' }} />)}
              </div>
              <div className="mz-grid2">
                <div style={{ borderRadius: 14, background: '#3B4A80', padding: '10px 12px' }}><span style={{ fontSize: 11, color: '#C9C4F0' }}>Suhoor ends (Fajr)</span><p style={{ margin: '2px 0 0', fontFamily: 'var(--mz-serif)', fontSize: 22 }}>{fmt(t.list[0].at)}</p></div>
                <div style={{ borderRadius: 14, background: '#3B4A80', padding: '10px 12px' }}><span style={{ fontSize: 11, color: '#C9C4F0' }}>Iftar (Maghrib)</span><p style={{ margin: '2px 0 0', fontFamily: 'var(--mz-serif)', fontSize: 22 }}>{fmt(t.list[3].at)}</p>{t.list[3].at > now && <span style={{ fontSize: 11, color: '#F6E7B8' }}>in {untilLabel(t.list[3].at, now)}</span>}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Check on={!!fasts[today]} onClick={() => patch('deen', (x) => ({ ...x, fasts: { ...x.fasts, [today]: !x.fasts?.[today] } }))} label="Today's fast" />
              <span style={{ fontSize: 14, fontWeight: 600 }}>Today's fast</span>
            </div>
            <Stats items={[['Fasts kept', `${kept} / ${rd.day}`], ['Eid', formatDate(rd.r.eid || addDays(rd.r.start, rd.r.days), { day: 'numeric', month: 'short' })], ['Last 10 from', formatDate(addDays(rd.r.start, 20), { day: 'numeric', month: 'short' })]]} />
          </>
        ) : (
          <div style={{ borderRadius: 20, background: '#2C3A6B', color: '#EEF0FA', padding: 18, display: 'flex', alignItems: 'center', gap: 16 }}>
            <svg width="64" height="64" viewBox="0 0 70 70" aria-hidden="true" style={{ flex: '0 0 64px' }}><circle cx="35" cy="35" r="26" fill="#F6E7B8" /><circle cx="46" cy="28" r="23" fill="#2C3A6B" /></svg>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: '#C9C4F0' }}>Ramadan</span>
              <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 40, lineHeight: 1 }}>{daysTo != null ? `${daysTo} days` : '—'}</span>
              <span style={{ fontSize: 13, color: '#C9C4F0' }}>{rNext ? `Expected around ${formatDate(rNext.start, { weekday: 'short', day: 'numeric', month: 'short' })} · depends on the moon` : 'Date not known yet'}</span>
            </div>
          </div>
        )}
      </Card>

      <Card icon="hand" t="orange" title="Sadaqah" sub="Small and often">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div><p className="mz-muted">Given this month</p><p className="mz-big" style={{ margin: '2px 0 0' }}>{inr(monthGiven)}</p></div>
          <span className="mz-muted">Goal {inr(deen.sadaqahGoal)}</span>
        </div>
        <Bar pct={(monthGiven / deen.sadaqahGoal) * 100} t="orange" h={8} />
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="mz-input" style={{ width: 90 }} inputMode="decimal" placeholder="₹" aria-label="Amount" value={sadaqah.amount} onChange={(e) => setSadaqah({ ...sadaqah, amount: e.target.value.replace(/[^0-9.]/g, '') })} />
          <input className="mz-input" placeholder="For what?" aria-label="For what" value={sadaqah.what} onChange={(e) => setSadaqah({ ...sadaqah, what: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addSadaqah()} />
          <button className="mz-btn" onClick={addSadaqah}>Log</button>
        </div>
        <div>
          {deen.sadaqah.slice(0, 4).map((s) => (
            <div key={s.id} className="mz-row">
              <span style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--t-orange)', color: 'var(--d-orange)', display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13 }}>{s.what[0]?.toUpperCase()}</span>
              <div className="tx"><b>{s.what}</b><span>{formatDate(s.date, { day: 'numeric', month: 'short' })}</span></div>
              <b style={{ fontSize: 14 }}>{inr(s.amount)}</b>
            </div>
          ))}
        </div>
      </Card>

      <Card icon="drop" t="red" title="My blood donation" sub="Whole blood every 90 days · from Tasks">
        {last ? (
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Ring pct={((90 - daysLeft) / 90) * 100} size={96} sw={9} t="red"><span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}><span style={{ fontFamily: 'var(--mz-serif)', fontSize: 26 }}>{daysLeft}</span><span style={{ fontSize: 10, color: 'var(--muted)' }}>days left</span></span></Ring>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span className="mz-muted">Last donated</span>
              <span style={{ fontFamily: 'var(--mz-serif)', fontSize: 22 }}>{formatDate(last.date)}</span>
              <span style={{ fontSize: 13, color: 'var(--muted)' }}>{daysBetween(last.date, today)} days ago{last.hospital ? ` · ${last.hospital}` : ''}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--d-red)' }}>{daysLeft ? `You can give again from ${formatDate(eligible, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'You can donate now'}</span>
            </div>
          </div>
        ) : <p className="mz-empty">No donations logged yet.</p>}
        {list.length > 1 && (
          <div>
            <p className="mz-label">History</p>
            {list.slice(0, 4).map((d, i) => (
              <div key={i} className="mz-row"><span style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--t-red)', display: 'grid', placeItems: 'center' }}><Icon name="drop" color="var(--s-red)" size={16} /></span><div className="tx"><b>{d.hospital || 'Donation'}</b><span>{formatDate(d.date)}{d.voluntary ? ' · voluntary' : ''}</span></div></div>
            ))}
          </div>
        )}
        <Stats items={[['Donations', list.length], ['Since', list.length ? list[list.length - 1].date.slice(0, 4) : '—'], ['Next', eligible ? formatDate(eligible, { day: 'numeric', month: 'short' }) : 'Now']]} />
        <button className="mz-btn" style={{ alignSelf: 'flex-start', background: 'var(--s-red)' }} onClick={() => setSheet('blood')}>+ Log a donation</button>
      </Card>

      {sheet === 'blood' && <DonationSheet onClose={() => setSheet(null)} onSave={saveDonation} />}
      {adhkar !== null && <AdhkarSheet prayer={adhkar} onClose={() => setAdhkar(null)} onOpenQuran={() => { setAdhkar(null); go('quran', { s: 2, a: 255 }); }} />}
      {duas && <DuasSheet onClose={() => setDuas(false)} />}
    </>
  );
}
