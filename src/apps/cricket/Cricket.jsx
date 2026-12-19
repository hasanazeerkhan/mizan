import { IconChevDown } from '../../shell/icons.jsx';
import { Fragment, useEffect, useRef, useState } from 'react';
import cricheroes from './cricheroes.json';
import { useData } from '../../core/store.js';
import { shareJsonFile } from '../../core/backupIO.js';
import { todayISO, formatDate, toISODate, parseISODate } from '../../core/dates.js';
import { uid } from '../../core/platform.js';
import { AppFrame, Sheet, SheetActions, Seg, useToast, useConfirm } from '../../shell/ui.jsx';
import { CalendarSheet } from '../../shell/DatePicker.jsx';
import { IconPencil, IconCalendar, IconList, IconUser, IconMore } from '../../shell/icons.jsx';
import {
  normalizeMatch, sortMatches, battingStats, strikeRate, fmtAvg, runsLabel, dismissalLabel, oversLabel, groupByYear,
  lastInnings, dismissalCounts, positionCounts, ordinal, modeOrdinals, NOT_NOTED, matchesFilter, RESULTS, RESULT_CHIP, STATUSES, DISMISSALS, POSITIONS, batted,
  mergeImport, buildCricketFile, readCricketFile, applySeed, groundSuggestions, COUNTRIES, flagFor, ROLES, BATTING, BOWLING, DEFAULT_PROFILE, ageOn,
} from './logic.js';

const initials = (name) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '🏏';

function ProfileCard({ p, onEdit }) {
  const age = ageOn(p.dob);
  const rows = [
    ['Born', p.dob && `${formatDate(p.dob, { day: 'numeric', month: 'long', year: 'numeric' })} (${age} years)`],
    ['Birth Place', p.birthPlace],
    ['Role', p.role],
    ['Batting Style', p.batting],
    ['Bowling Style', p.bowling],
    ['Team', p.team],
  ].filter(([, v]) => v);
  return (
    <button type="button" className="cri-panel cri-profile" onClick={onEdit} aria-label="Edit profile">
      <div className="cri-prof-top">
        <div className="cri-photo">{p.photo ? <img src={p.photo} alt="" /> : <span>{initials(p.name)}</span>}</div>
        <div className="grow">
          <div className="cri-name">{p.name || 'Your name'}</div>
          <span className="cri-country"><span className="flag">{flagFor(p.country)}</span>{p.country}</span>
        </div>
        <span className="cri-prof-edit"><IconPencil /></span>
      </div>
      {rows.length > 0 ? (
        <div className="cri-prof-rows">
          {rows.map(([l, v]) => <div key={l}><span className="l">{l}</span><span className="v">{v}</span></div>)}
        </div>
      ) : (
        <p className="small muted cri-prof-hint">Tap to add your date of birth, role and batting style.</p>
      )}
    </button>
  );
}

// Centre-crop to a small square JPEG so the photo stays light in storage and backups.
function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 320;
      const side = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
    img.src = url;
  });
}

function Select({ id, label, value, options, onChange }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

function ProfileSheet({ profile, onSave, onClose }) {
  const [p, setP] = useState(profile);
  const [pickDob, setPickDob] = useState(false);
  const fileRef = useRef(null);
  const toast = useToast();
  const set = (k) => (v) => setP((s) => ({ ...s, [k]: v }));
  const text = (k) => (e) => set(k)(e.target.value);
  return (
    <Sheet title="Profile" onClose={onClose} actions={<SheetActions onSave={() => onSave({ ...p, name: p.name.trim(), birthPlace: p.birthPlace.trim(), team: p.team.trim() })} />}>
      <div className="cri-photo-row">
        <div className="cri-photo big">{p.photo ? <img src={p.photo} alt="" /> : <span>{initials(p.name)}</span>}</div>
        <div className="cri-photo-btns">
          <button type="button" className="btn ghost cri-edit" onClick={() => fileRef.current.click()}>{p.photo ? 'Change photo' : 'Add photo'}</button>
          {p.photo && <button type="button" className="btn ghost cri-edit" onClick={() => set('photo')('')}>Remove</button>}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try { set('photo')(await readPhoto(file)); } catch (err) { toast(err.message); }
        }} />
      </div>
      <div className="field">
        <label htmlFor="cri-name">Name</label>
        <input id="cri-name" type="text" value={p.name} onChange={text('name')} />
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="cri-country">Country</label>
          <select id="cri-country" value={p.country} onChange={text('country')}>
            {COUNTRIES.map(([c, f]) => <option key={c} value={c}>{f} {c}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="label">Born</span>
          <button type="button" className={'date-chip' + (p.dob ? ' on' : '')} onClick={() => setPickDob(true)}>
            <IconCalendar /><span>{p.dob ? formatDate(p.dob) : 'Pick date'}</span>
          </button>
        </div>
      </div>
      <div className="field">
        <label htmlFor="cri-bp">Birth place</label>
        <input id="cri-bp" type="text" value={p.birthPlace} placeholder="e.g. Trichy, Tamil Nadu" onChange={text('birthPlace')} />
      </div>
      <Select id="cri-role" label="Role" value={p.role} options={ROLES} onChange={set('role')} />
      <div className="field">
        <span className="label">Batting style</span>
        <Seg options={BATTING.map((b) => [b, b.replace(' Handed Bat', '-handed')])} value={p.batting}
          onChange={(v) => set('batting')(v === p.batting ? '' : v)} />
      </div>
      <Select id="cri-bowl" label="Bowling style" value={p.bowling} options={BOWLING} onChange={set('bowling')} />
      <div className="field">
        <label htmlFor="cri-team">Team / club</label>
        <input id="cri-team" type="text" value={p.team} placeholder="e.g. Office XI" onChange={text('team')} />
      </div>
      {pickDob && (
        <CalendarSheet title="Date of birth" yearJump
          value={p.dob ? parseISODate(p.dob).getTime() : new Date(1995, 0, 1).getTime()}
          onClose={() => setPickDob(false)}
          onPick={(ms) => { setPickDob(false); set('dob')(toISODate(new Date(ms))); }} />
      )}
    </Sheet>
  );
}

function Overall({ matches }) {
  const o = battingStats(matches);
  const form = lastInnings(matches, 10);
  const max = Math.max(1, ...form.map((m) => m.runs));
  return (
    <div className="cri-overall">
      <div className="cri-big">
        <div><b>{o.matches}</b><span>Matches</span></div>
        <div><b>{o.runs}</b><span>Runs</span></div>
        <div><b>{fmtAvg(o.avg)}</b><span>Average</span></div>
        <div><b>{o.sr.toFixed(1)}</b><span>Strike rate</span></div>
      </div>
      {form.length > 0 && (
        <div className="cri-form">
          <div className="cri-form-head"><span>LAST {form.length} INNINGS</span><span>oldest → latest</span></div>
          <div className="cri-bars">
            {form.map((m, i) => (
              <div key={m.id} className={i >= form.length - 3 ? 'recent' : ''}>
                <span className="bar" style={{ height: `${Math.max(3, Math.round((m.runs / max) * 40))}px` }} />
                <span className="r">{runsLabel(m)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Tap a mode to filter the list; Caught also lists where I was caught.
function HowOut({ matches, filter, onFilter, shown }) {
  const counts = dismissalCounts(matches);
  if (!counts.length) return null;
  const positions = filter.dismissal === 'caught' ? positionCounts(matches) : [];
  const pick = (dismissal, pos = null) => onFilter(
    filter.dismissal === dismissal && filter.pos === pos ? (pos ? { dismissal, pos: null } : { dismissal: null, pos: null }) : { dismissal, pos });
  return (
    <div className="cri-howout">
      <div className="cri-label">HOW I GET OUT · ALL INNINGS</div>
      <div className="cri-howout-chips">
        {counts.map(([k, n]) => (
          <button type="button" key={k} className={filter.dismissal === k ? 'on' : ''} aria-pressed={filter.dismissal === k}
            onClick={() => pick(k)}>{DISMISSALS[k]} <b>{n}</b></button>
        ))}
      </div>
      {positions.length > 0 && (
        <div className="cri-howout-chips sub">
          {positions.map(([p, n]) => (
            <button type="button" key={p} className={filter.pos === p ? 'on' : ''} aria-pressed={filter.pos === p}
              onClick={() => pick('caught', p)}>{p === NOT_NOTED ? 'Position not noted' : p} <b>{n}</b></button>
          ))}
        </div>
      )}
      {filter.dismissal && (
        <div className="cri-filter-note">
          Showing {shown} innings
          <button type="button" onClick={() => onFilter({ dismissal: null, pos: null })}>Clear</button>
        </div>
      )}
    </div>
  );
}

function BattingStats({ matches }) {
  const o = battingStats(matches);
  const rows = [
    ['Matches', o.matches], ['Innings', o.innings],
    ['Not outs', o.notOuts], ['Ducks', o.ducks],
    ['Balls', o.balls], ['Highest', o.best],
    ['30s', o.thirties], ['50s', o.fifties],
    ['100s', o.hundreds], ['Outs', o.outs],
    ['4s', o.fours], ['6s', o.sixes],
  ];
  return (
    <section className="cri-year">
      <div className="cri-label">BATTING STATS</div>
      <div className="cri-panel cri-stats">
        {rows.map(([l, v]) => <div key={l}><span className="l">{l}</span><b>{v}</b></div>)}
      </div>
    </section>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Tap the card to show its reflection; the pencil opens Edit.
function InningsCard({ m, open, onToggle, onEdit, modes }) {
  const played = batted(m);
  const nth = modes?.get(m.id) || 0;
  return (
    <div className={'cri-inn' + (open ? ' open' : '')}>
      <div className="cri-inn-row">
      <button type="button" className="cri-inn-head" onClick={onToggle} aria-expanded={open}
        aria-label={`${formatDate(m.date, { day: 'numeric', month: 'long', year: 'numeric' })}: ${played ? `${runsLabel(m)} off ${m.balls}` : 'did not bat'}`}>
        <div className={'cri-runs' + (played ? '' : ' dnb')}>
          {played ? <>
            <b>{m.runs}{m.status === 'notOut' && <i>*</i>}</b>
            <span>{m.balls} ball{m.balls === 1 ? '' : 's'}</span>
          </> : <b>DNB</b>}
        </div>
        <div className="cri-mid">
          <div className="h"><span>{dismissalLabel(m)}</span>{nth > 0 && <span className="cri-times" title={`The ${ordinal(nth)} time out this way`}>{ordinal(nth)}</span>}{m.result && <span className={`cri-wl ${m.result}`}>{RESULT_CHIP[m.result]}</span>}</div>
          {played && <div className="s">SR {Math.round(strikeRate(m.runs, m.balls))} · 4s {m.fours} · 6s {m.sixes}</div>}
          <div className="g">
            <span className="gn">{m.ground || 'Ground not noted'}</span>
            <span className="gr">{[oversLabel(m.overs), `${Number(m.date.slice(8, 10))} ${MONTHS[Number(m.date.slice(5, 7)) - 1]}`].filter(Boolean).map((t, i) => <Fragment key={i}>{i > 0 && <span className="sep">·</span>}{t}</Fragment>)}</span>
          </div>
        </div>
      </button>
      <button type="button" className="cri-pencil" onClick={onEdit} aria-label="Edit innings"><IconPencil /></button>
      </div>
      {open && (
        <div className={'cri-reflect' + (m.reflect ? '' : ' none')}>
          <div className="cri-reflect-label">Reflect</div>
          {m.reflect ? <p>{m.reflect}</p> : <p className="none">Nothing written yet.</p>}
        </div>
      )}
    </div>
  );
}

function Chips({ options, value, onPick, className = '' }) {
  return (
    <div className={'cri-chips ' + className}>
      {options.map(([v, label]) => (
        <button type="button" key={v} className={'cri-chip' + (value === v ? ' on' : '')} aria-pressed={value === v}
          onClick={() => onPick(value === v ? null : v)}>{label}</button>
      ))}
    </div>
  );
}

function NumIn({ label, value, onChange, big }) {
  return (
    <label className={'cri-num' + (big ? ' big' : '')}>
      {label}
      <input type="number" inputMode="numeric" min="0" value={value} placeholder="0" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function InningsSheet({ match, lastOvers, lastGround, grounds, onSave, onDelete, onClose }) {
  const [at, setAt] = useState(() => (match && match.date !== todayISO() ? parseISODate(match.date).getTime() : null));
  const [f, setF] = useState(() => ({
    ground: match ? match.ground || '' : lastGround || '',
    overs: match?.overs || lastOvers || '',
    status: match?.status || 'out',
    runs: match?.runs ?? '',
    balls: match?.balls ?? '',
    fours: match?.fours ?? '',
    sixes: match?.sixes ?? '',
    dismissal: match?.dismissal || null,
    caughtAt: match?.caughtAt || null,
    result: match?.result || '',
    reflect: match?.reflect || '',
  }));
  const chipGrounds = grounds.slice(0, 6);
  if (f.ground && !chipGrounds.some((g) => g.toLowerCase() === f.ground.toLowerCase())) chipGrounds.unshift(f.ground);
  const [pickDate, setPickDate] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));

  const save = () => {
    const m = normalizeMatch({
      ...f, id: match?.id || uid(), date: at == null ? todayISO() : toISODate(new Date(at)),
      createdAt: match?.createdAt || Date.now(),
    });
    if (batted(m) && m.balls === 0 && m.runs > 0) return setError('Add the balls you faced.');
    if (batted(m) && m.fours * 4 + m.sixes * 6 > m.runs) return setError('4s and 6s add up to more than your runs.');
    onSave(m);
  };

  return (
    <Sheet title={match ? 'Edit innings' : 'Add innings'} onClose={onClose}
      actions={<SheetActions onSave={save} onDelete={onDelete} saveLabel="Save innings" />}>
      <div className="cri-sheet">
        <div className="cri-field">
          <div className="cri-flabel">Ground</div>
          <Chips options={chipGrounds.map((g) => [g, g])} value={f.ground} onPick={(g) => set('ground')(g || '')} />
          <input className="cri-input" type="text" value={f.ground} placeholder="Type or edit the ground name" aria-label="Ground name"
            onChange={(e) => set('ground')(e.target.value)} />
        </div>

        <div className="cri-daterow">
          <button type="button" className="cri-date" onClick={() => setPickDate(true)} aria-label="Match date">
            <IconCalendar />{at == null ? 'Today' : `${new Date(at).getDate()} ${MONTHS[new Date(at).getMonth()]}`}
          </button>
          <Seg options={Object.entries(STATUSES)} value={f.status} onChange={set('status')} />
        </div>

        <div className="cri-nums">
          {f.status !== 'dnb' && <>
            <NumIn big label="Runs" value={f.runs} onChange={set('runs')} />
            <NumIn big label="Balls" value={f.balls} onChange={set('balls')} />
            <NumIn label="4s" value={f.fours} onChange={set('fours')} />
            <NumIn label="6s" value={f.sixes} onChange={set('sixes')} />
          </>}
          <label className="cri-num overs">
            Overs
            <input type="text" inputMode="numeric" value={f.overs} placeholder="20" onChange={(e) => set('overs')(e.target.value)} />
          </label>
        </div>

        {f.status === 'out' && (
          <div className="cri-field">
            <div className="cri-flabel">How I got out</div>
            <Chips options={Object.entries(DISMISSALS)} value={f.dismissal} onPick={set('dismissal')} />
          </div>
        )}

        {f.status === 'out' && f.dismissal === 'caught' && (
          <div className="cri-field cri-box">
            <div className="cri-flabel">Caught at</div>
            <Chips className="small" options={POSITIONS.map((p) => [p, p])} value={f.caughtAt} onPick={set('caughtAt')} />
          </div>
        )}

        <div className="cri-field">
          <div className="cri-flabel">Result</div>
          <div className="cri-results">
            {Object.entries(RESULTS).map(([v, label]) => (
              <button type="button" key={v} className={`cri-result ${v}` + (f.result === v ? ' on' : '')} aria-pressed={f.result === v}
                onClick={() => set('result')(f.result === v ? '' : v)}>{label}</button>
            ))}
          </div>
        </div>

        <label className="cri-field">
          <span className="cri-flabel">Reflect</span>
          <textarea className="cri-input" rows={2} value={f.reflect} placeholder="e.g. went for the slog too early"
            onChange={(e) => set('reflect')(e.target.value)} />
        </label>

        {error && <p className="small" style={{ color: 'var(--red)', fontWeight: 650 }}>{error}</p>}
      </div>
      {pickDate && (
        <CalendarSheet value={at ?? Date.now()} onClose={() => setPickDate(false)}
          onPick={(ms) => { setPickDate(false); setAt(toISODate(new Date(ms)) === todayISO() ? null : ms); }} />
      )}
    </Sheet>
  );
}

// Bump when cricheroes.json is regenerated so the app picks up the new version.
const SEED = 'cricheroes-2026-11-28c';

export default function Cricket({ onBack }) {
  const [data, setData] = useData('cricket');
  const [editing, setEditing] = useState(null); // null | 'new' | innings
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState({ dismissal: null, pos: null });
  const [openId, setOpenId] = useState(null);
  const [editProfile, setEditProfile] = useState(false);
  const [menu, setMenu] = useState(false);
  const importRef = useRef(null);
  const toast = useToast();
  const confirm = useConfirm();
  // Older records (free-text dismissals, did well / mistakes) are migrated as they're read.
  const matches = data.matches.map(normalizeMatch);
  const profile = { ...DEFAULT_PROFILE, ...data.profile };
  const sorted = sortMatches(matches);
  const shown = matches.filter((m) => matchesFilter(m, filter));
  const modes = modeOrdinals(matches);

  // Load my CricHeroes history (first time it replaces the hand-typed test matches).
  useEffect(() => {
    if (data.seed === SEED) return;
    const next = applySeed(data.matches, cricheroes, !data.seed);
    setData({ ...data, matches: next, seed: SEED });
    toast(data.seed ? 'CricHeroes matches updated' : `Loaded ${cricheroes.matches.length} matches from CricHeroes`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const saveMatches = (next) => setData({ ...data, matches: next });

  return (
    <AppFrame
      title="Cricket"
      subtitle="My batting"
      accent="var(--cri)" accentSoft="var(--cri-soft)"
      onBack={onBack}
      right={<button className="icon-btn" aria-label="More options" onClick={() => setMenu(true)}><IconMore /></button>}
      onAdd={() => setEditing('new')}
    >
      {matches.length === 0 && (
        <div className="card" style={{ textAlign: 'center' }}>
          <h2>No innings yet</h2>
          <p className="small muted" style={{ marginBottom: 12 }}>Log your runs, balls, 4s and 6s after each match.</p>
          <button className="btn" onClick={() => setEditing('new')}>Add your first innings</button>
        </div>
      )}
      {matches.length > 0 && (
        <>
          <Overall matches={matches} />
          <HowOut matches={matches} filter={filter} onFilter={setFilter} shown={shown.length} />
          <section className="card cri-more">
            <button type="button" className="cri-more-head" onClick={() => setMore(!more)} aria-expanded={more}>
              <h2>Additional details</h2><span className="small muted">Profile and batting stats</span>
              <span style={{ display: 'grid', transform: `rotate(${more ? 180 : 0}deg)`, transition: 'transform .25s' }}><IconChevDown /></span>
            </button>
          </section>
          {more && (
            <div className="reveal" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <ProfileCard p={profile} onEdit={() => setEditProfile(true)} />
              <BattingStats matches={matches} />
            </div>
          )}
          {groupByYear(shown).map((y) => (
            <section key={y.year} className="cri-year">
              <div className="cri-label">{y.year}</div>
              {y.matches.map((m) => (
                <InningsCard key={m.id} m={m} open={openId === m.id} modes={modes}
                  onToggle={() => setOpenId(openId === m.id ? null : m.id)} onEdit={() => setEditing(m)} />
              ))}
            </section>
          ))}
        </>
      )}
      {editing && (
        <InningsSheet
          match={editing === 'new' ? null : editing}
          grounds={groundSuggestions(matches)}
          lastOvers={editing === 'new' ? sorted[0]?.overs : null}
          lastGround={editing === 'new' ? sorted[0]?.ground : null}
          onClose={() => setEditing(null)}
          onDelete={editing === 'new' ? null : async () => {
            if (!(await confirm('Delete this innings?'))) return;
            saveMatches(matches.filter((x) => x.id !== editing.id));
            setEditing(null);
            toast('Innings deleted');
          }}
          onSave={(m) => {
            const exists = matches.some((x) => x.id === m.id);
            saveMatches(exists ? matches.map((x) => (x.id === m.id ? m : x)) : [...matches, m]);
            setEditing(null);
            toast(exists ? 'Innings updated' : 'Innings saved');
          }}
        />
      )}
      <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
          const read = readCricketFile(JSON.parse(await file.text()));
          if (read.kind === 'replace') {
            const n = read.data.matches.length;
            const ok = await confirm('Replace Cricket data?', {
              desc: `This replaces all ${matches.length} innings and your profile here with the ${n} in the file. Your other apps are not touched.`,
              okLabel: 'Replace',
            });
            if (!ok) return;
            setData({ ...read.data, profile: { ...DEFAULT_PROFILE, ...read.data.profile }, seed: read.data.seed || SEED });
            setMenu(false);
            return toast(`Cricket data replaced · ${n} innings`);
          }
          const r = mergeImport(matches, read.list);
          if (r.added) saveMatches(r.matches);
          setMenu(false);
          toast(r.added
            ? `Added ${r.added} match${r.added === 1 ? '' : 'es'}${r.skipped ? ` · ${r.skipped} already here` : ''}`
            : 'Nothing new to add');
        } catch (err) {
          toast(err instanceof SyntaxError ? 'That file is not a match list' : err.message);
        }
      }} />
      {menu && (
        <Sheet title="Cricket" onClose={() => setMenu(false)}>
          <div className="list">
            <button type="button" className="btn" onClick={async () => {
              const name = `assist-cricket-${todayISO()}.json`;
              try {
                await shareJsonFile(name, JSON.stringify(buildCricketFile({ ...data, matches }), null, 2), 'Cricket data');
                toast(`Exported ${name}`);
              } catch (err) { toast(err.message || 'Export failed'); }
            }}>Export Cricket data</button>
            <button type="button" className="btn ghost" onClick={() => importRef.current.click()}>Import (.json)</button>
          </div>
          <p className="small muted" style={{ marginTop: 10, lineHeight: 1.5 }}>
            Export saves every innings, reflection and your profile as one file. Importing that file
            (or a full Assist backup) on another phone or install replaces only the Cricket data.
            A match list, such as one made from CricHeroes, is added instead, skipping matches already here.
          </p>
        </Sheet>
      )}
      {editProfile && (
        <ProfileSheet profile={profile} onClose={() => setEditProfile(false)}
          onSave={(p) => { setData({ ...data, profile: p }); setEditProfile(false); toast('Profile saved'); }} />
      )}
    </AppFrame>
  );
}
