// Reflect — every Second Look feature, inside Assist.
import { useEffect, useRef, useState } from 'react';
import { useData } from '../../core/store.js';
import { AppFrame, Sheet, Seg, SheetActions, useToast, useConfirm } from '../../shell/ui.jsx';
import { DateChip } from '../../shell/DatePicker.jsx';
import {
  IconTrend, IconAlert, IconList, IconMore, IconRepeat, IconPencil, IconTrash, IconCheck, IconUndo,
  IconChevDown, IconChevUp, IconX, IconGrip, IconSort, IconSparkle, IconPlus,
} from '../../shell/icons.jsx';
import {
  EMOJI_PRESETS, SECTION_NAME_MAX, activeDomain, entriesFor, groupByLastDate, formatDateLabel, formatCompact,
  findSimilar, addEntry, addOccurrence, updateOccurrence, deleteOccurrence, deleteEntry, setFixed, renameEntry,
  sectionNameClash, addSection, editSection, deleteSection, reorderSections, summaryFor, countOf, lastAt, titleOf, plural,
} from './logic.js';

const TABS = ['well', 'lessons', 'summary'];

// ---------- Section strip (long-press a section to reorder) ----------
function SectionStrip({ data, onPick, onNew, onReorder }) {
  const timer = useRef(null);
  const longPressed = useRef(false);
  const active = activeDomain(data);
  return (
    <div className="chips section-strip no-swipe">
      {data.domains.map((d) => (
        <button
          key={d.id}
          className={'chip section-chip' + (active?.id === d.id ? ' on' : '')}
          onPointerDown={() => {
            longPressed.current = false;
            timer.current = setTimeout(() => {
              longPressed.current = true;
              navigator.vibrate?.(12);
              onReorder();
            }, 480);
          }}
          onPointerUp={() => clearTimeout(timer.current)}
          onPointerLeave={() => clearTimeout(timer.current)}
          onPointerMove={(e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(timer.current); }}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => { if (!longPressed.current) onPick(d.id); }}
        >
          <span style={{ fontSize: 15 }}>{d.icon}</span>{d.name}
        </button>
      ))}
      <button className="chip dashed" onClick={onNew}><span style={{ color: 'var(--accent)', display: 'grid' }}><IconPlus /></span>New</button>
    </div>
  );
}

// ---------- Entry card ----------
function HistoryDrawer({ item, onEditOcc, onDelOcc }) {
  const count = countOf(item);
  const isLesson = item.type === 'lesson';
  return (
    <div className="drawer">
      {[...item.occurrences].reverse().map((o, idx) => (
        <div key={o.id} className="drawer-row">
          <div className="row between">
            <span className="small muted" style={{ fontWeight: 700 }}>#{count - idx} · <span style={{ color: 'var(--ink)' }}>{formatCompact(o.at)}</span></span>
            <span className="row" style={{ gap: 0 }}>
              <button className="del" aria-label="Edit this time" onClick={() => onEditOcc(o.id)}><IconPencil /></button>
              {count > 1 && <button className="del" aria-label="Remove this time" onClick={() => onDelOcc(o)}><IconX /></button>}
            </span>
          </div>
          {o.note && <p className="small"><span className={isLesson ? 'coral' : 'brand'}>{isLesson ? 'Why:' : 'Worked:'}</span> {o.note}</p>}
          {isLesson && o.lesson && <p className="small"><span className="brand">Lesson:</span> {o.lesson}</p>}
        </div>
      ))}
    </div>
  );
}

function EntryCard({ item, menuOpen, onMenu, historyOpen, onToggleHistory, onAgain, onEdit, onFix, onDelete, onEditOcc, onDelOcc }) {
  const isWell = item.type === 'well';
  const count = countOf(item);
  const latest = item.occurrences[item.occurrences.length - 1];
  const tone = isWell ? 'brand' : 'coral';
  return (
    <article className={'card entry-card' + (item.fixed ? ' fixed' : '')}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <span className={'tile ' + (item.fixed ? 'brand' : tone)}>{isWell ? <IconTrend /> : item.fixed ? <IconCheck /> : <IconAlert />}</span>
        <div className="grow" style={{ flex: 1, minWidth: 0 }}>
          {!isWell && (
            <div className="row" style={{ gap: 8 }}>
              <span className="tiny coral">MISTAKE</span>
              {item.fixed && <span className="tag win">Fixed</span>}
            </div>
          )}
          <p className="entry-title">{titleOf(item)}</p>
          {isWell && !historyOpen && latest.note && <p className="small muted" style={{ marginTop: 4 }}><span className="brand">Worked:</span> {latest.note}</p>}
        </div>
        <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
          <button className="del" aria-label="Entry options" onClick={onMenu}><IconMore /></button>
          {menuOpen && (
            <div className="pop-menu">
              <button onClick={onEdit}><IconPencil />Edit</button>
              {!isWell && <button onClick={onFix}>{item.fixed ? <><IconUndo />Not fixed yet</> : <><IconCheck />Mark as fixed</>}</button>}
              <button className="danger" onClick={onDelete}><IconTrash />Delete</button>
            </div>
          )}
        </div>
      </div>
      {!isWell && !historyOpen && (
        <div className="lesson-box">
          {latest.note && <p className="small" style={{ marginBottom: 6, opacity: 0.8 }}><span className="coral">Why:</span> {latest.note}</p>}
          <span className="tiny brand">LESSON{count > 1 ? ' · LATEST' : ''}</span>
          <p style={{ fontWeight: 750, fontSize: 15, lineHeight: 1.45 }}>{latest.lesson || 'No lesson written'}</p>
        </div>
      )}
      {historyOpen && <HistoryDrawer item={item} onEditOcc={onEditOcc} onDelOcc={onDelOcc} />}
      <div className="card-foot">
        <button className={'count-pill ' + (count > 1 ? tone : '')} onClick={onToggleHistory} aria-label="Show every time">
          {count}× {historyOpen ? <IconChevUp /> : <IconChevDown />}
        </button>
        <button className={'again ' + tone} onClick={onAgain}><IconRepeat />{isWell ? 'Did again' : 'Happened again'}</button>
      </div>
    </article>
  );
}

function EditCard({ item, onCancel, onSave }) {
  const [v, setV] = useState(titleOf(item));
  return (
    <article className="card" style={{ boxShadow: '0 0 0 2px var(--accent-soft)' }}>
      <div className="field">
        <label className={item.type === 'well' ? 'brand' : 'coral'}>{item.type === 'well' ? 'Did well' : 'Mistake'}</label>
        <textarea autoFocus value={v} onChange={(e) => setV(e.target.value)} />
      </div>
      <p className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
        To change a reason{item.type === 'well' ? '' : ' or lesson'}, open the {countOf(item)}× list and tap the pencil on that time.
      </p>
      <div className="grid2">
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn" onClick={() => onSave(v.trim())}>Save</button>
      </div>
    </article>
  );
}

function Feed({ type, data, ui, setUi, actions }) {
  const isWell = type === 'well';
  const d = activeDomain(data);
  const entries = entriesFor(data, type);
  if (!entries.length) {
    return (
      <div className="card empty">
        <span className={'tile big ' + (isWell ? 'brand' : 'coral')}>{isWell ? <IconTrend /> : <IconAlert />}</span>
        <p style={{ fontWeight: 750, color: 'var(--ink)', marginTop: 10 }}>{isWell ? 'Nothing logged' : 'No mistakes logged'} under {d.name} yet</p>
        <p className="small">Tap the <span className="brand">+</span> button below to add one.</p>
      </div>
    );
  }
  return groupByLastDate(entries).map((g) => (
    <div key={g.key} className="list">
      <div className="sticky-date"><span>{formatDateLabel(g.at)}</span><i /></div>
      {g.items.map((item) => (ui.editing === item.id ? (
        <EditCard key={item.id} item={item} onCancel={() => setUi({ editing: null })} onSave={(v) => actions.rename(item, v)} />
      ) : (
        <EntryCard
          key={item.id}
          item={item}
          menuOpen={ui.menu === item.id}
          onMenu={() => setUi({ menu: ui.menu === item.id ? null : item.id })}
          historyOpen={ui.history.has(item.id)}
          onToggleHistory={() => actions.toggleHistory(item.id)}
          onAgain={() => actions.openRepeat(item.id)}
          onEdit={() => setUi({ menu: null, editing: item.id })}
          onFix={() => { setUi({ menu: null }); actions.fix(item.id, !item.fixed); }}
          onDelete={() => { setUi({ menu: null }); actions.remove(item); }}
          onEditOcc={(occId) => actions.openRepeat(item.id, { editOccId: occId })}
          onDelOcc={(occ) => actions.removeOcc(item, occ)}
        />
      )))}
    </div>
  ));
}

// ---------- Summary: title + count → every time (lesson) → that time's reason ----------
function SummaryRow({ item, open, onToggle, inst, onToggleInst, onFix }) {
  const isWell = item.type === 'well';
  const c = countOf(item);
  return (
    <li className="sum-row">
      <button className="sum-head" onClick={onToggle}>
        <span style={{ fontWeight: 750 }}>{titleOf(item)}</span>
        <span className="row" style={{ gap: 6, flex: 'none' }}>
          <span className={'count-pill sm ' + (c > 1 ? (isWell ? 'brand' : 'coral') : '')}>{c}×</span>
          {open ? <IconChevUp /> : <IconChevDown />}
        </span>
      </button>
      {open && (
        <>
          <ul className="drawer">
            {[...item.occurrences].reverse().map((o, idx) => {
              const n = c - idx;
              if (isWell) {
                return (
                  <li key={o.id} className="drawer-row">
                    <span className="small muted" style={{ fontWeight: 700 }}>Time {n} · <span style={{ color: 'var(--ink)' }}>{formatCompact(o.at)}</span></span>
                    <p className="small">{o.note ? <><span className="brand">Worked:</span> {o.note}</> : <span className="muted">No note for this time</span>}</p>
                  </li>
                );
              }
              const key = `${item.id}:${o.id}`;
              const reasonOpen = inst.has(key);
              return (
                <li key={o.id} className="drawer-row">
                  <button className="sum-inst" onClick={() => onToggleInst(key)}>
                    <span>
                      <span className="small muted" style={{ fontWeight: 700, display: 'block' }}>Time {n} · <span style={{ color: 'var(--ink)' }}>{formatCompact(o.at)}</span></span>
                      <span className="small" style={{ display: 'block', marginTop: 2 }}><span className="brand">Instead:</span> {o.lesson || 'No lesson written'}</span>
                    </span>
                    {reasonOpen ? <IconChevUp /> : <IconChevDown />}
                  </button>
                  {reasonOpen && (
                    <p className="reason">{o.note ? <><span className="coral">Why:</span> {o.note}</> : <span className="muted">No reason written for this time</span>}</p>
                  )}
                </li>
              );
            })}
          </ul>
          {!isWell && <button className="btn soft" onClick={onFix}><IconCheck />Mark as fixed</button>}
        </>
      )}
    </li>
  );
}

function Summary({ data, ui, setUi, actions }) {
  const d = activeDomain(data);
  const s = summaryFor(data);
  const toggle = (key, id) => {
    const set = new Set(ui[key]);
    set.has(id) ? set.delete(id) : set.add(id);
    setUi({ [key]: set });
  };
  const rows = (list) => (
    <ul className="sum-list">
      {list.map((item) => (
        <SummaryRow
          key={item.id}
          item={item}
          open={ui.sum.has(item.id)}
          onToggle={() => toggle('sum', item.id)}
          inst={ui.inst}
          onToggleInst={(k) => toggle('inst', k)}
          onFix={() => { toggle('sum', item.id); actions.fix(item.id, true); }}
        />
      ))}
    </ul>
  );
  return (
    <>
      <div>
        <h2 className="section-title">{d.name} summary</h2>
        <p className="tiny muted" style={{ marginTop: 2 }}>Most repeated first · tap to open</p>
      </div>
      <article className="card flush">
        <div className="card-head"><span className="row"><span className="tile sm coral"><IconAlert /></span><b>Try fixing these things</b></span><span className="tiny muted">{plural(s.open.length, 'item', 'items')}</span></div>
        <div className="card-body">
          {s.open.length ? rows(s.open) : <p className="small muted">{s.totalMistakes ? 'Nothing open. Everything here is marked fixed. 🎉' : `No mistakes logged for ${d.name} yet.`}</p>}
        </div>
      </article>
      <article className="card flush">
        <div className="card-head"><span className="row"><span className="tile sm brand"><IconTrend /></span><b>Keep doing these things</b></span><span className="tiny muted">{plural(s.wells.length, 'item', 'items')}</span></div>
        <div className="card-body">
          {s.wells.length ? rows(s.wells) : <p className="small muted">Nothing recorded for {d.name} yet. Log things in <span className="brand">Did well</span>.</p>}
        </div>
      </article>
      {s.fixed.length > 0 && (
        <article className="card flush">
          <button className="card-head" style={{ width: '100%', border: 0, background: 'transparent' }} onClick={() => setUi({ fixedOpen: !ui.fixedOpen })}>
            <span className="row"><span className="tile sm brand"><IconCheck /></span><b>Fixed</b><span className="count-pill sm">{s.fixed.length}</span></span>
            {ui.fixedOpen ? <IconChevUp /> : <IconChevDown />}
          </button>
          {ui.fixedOpen && (
            <div className="card-body">
              <p className="small muted" style={{ marginBottom: 6 }}>These come back automatically if they happen again.</p>
              <ul className="sum-list">
                {s.fixed.map((m) => (
                  <li key={m.id} className="drawer-row row between">
                    <div>
                      <p className="small muted" style={{ textDecoration: 'line-through' }}>{m.mistake}</p>
                      <p className="tiny muted">{countOf(m)}× · fixed {m.fixedAt ? new Date(m.fixedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</p>
                    </div>
                    <button className="chip" onClick={() => actions.fix(m.id, false)}>Reopen</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}
    </>
  );
}

// ---------- Add sheet ----------
function Suggestions({ type, matches, onPick }) {
  if (!matches.length) return null;
  const isWell = type === 'well';
  return (
    <div className={'suggest-box ' + (isWell ? 'brand' : 'coral')}>
      <p className="tiny">Already logged? Tap to log a repeat</p>
      {matches.map((e) => (
        <button type="button" key={e.id} onClick={() => onPick(e)}>
          <span>{titleOf(e)}</span>
          <b className="row" style={{ gap: 4 }}>{countOf(e)}× <IconRepeat /></b>
        </button>
      ))}
    </div>
  );
}

function AddSheet({ data, initialType, onClose, onAdd, onRepeat }) {
  const [type, setType] = useState(initialType);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [lesson, setLesson] = useState('');
  const [at, setAt] = useState(null);
  const [error, setError] = useState('');
  const noteRef = useRef(null);
  const lessonRef = useRef(null);
  const isWell = type === 'well';
  const matches = findSimilar(entriesFor(data, type), title);

  const submit = () => {
    if (!title.trim()) return setError(isWell ? 'Write what you did well.' : 'Write the mistake.');
    if (!isWell && !lesson.trim()) { lessonRef.current?.focus(); return setError('Add the lesson — what to do next time.'); }
    onAdd({ type, title: title.trim(), note: note.trim(), lesson: lesson.trim(), at: at ?? Date.now() });
  };
  const enterTo = (ref) => (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ref ? ref.current?.focus() : submit(); } };

  return (
    <Sheet title="Add entry" onClose={onClose} actions={<SheetActions onSave={submit} saveLabel={isWell ? 'Add' : 'Log mistake'} />}>
      <div className="field"><Seg options={[['well', 'Did well'], ['lesson', 'Mistake']]} value={type} onChange={(t) => { setType(t); setError(''); }} /></div>
      <div className="field">
        <label className={isWell ? 'brand' : 'coral'}>{isWell ? 'What did you do well?' : 'Mistake'}</label>
        <textarea autoFocus rows={2} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={enterTo(noteRef)}
          placeholder={isWell ? 'e.g. Left the ball outside off in the first spell' : 'What happened?'} />
        <Suggestions type={type} matches={matches} onPick={(e) => onRepeat(e.id, { note: note.trim(), lesson: lesson.trim(), at })} />
      </div>
      <div className="field">
        <label>{isWell ? 'What made it work?' : 'Why this time?'} <span className="muted" style={{ fontWeight: 500 }}>· optional</span></label>
        <input ref={noteRef} type="text" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={enterTo(isWell ? null : lessonRef)}
          placeholder={isWell ? 'e.g. stayed patient, prepared well' : 'e.g. pressure after dot balls, tired'} />
      </div>
      {!isWell && (
        <div className="field">
          <label className="brand">Lesson</label>
          <input ref={lessonRef} type="text" value={lesson} onChange={(e) => setLesson(e.target.value)} onKeyDown={enterTo(null)} placeholder="What to do next time?" />
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      <DateChip value={at} onChange={setAt} />
    </Sheet>
  );
}

// ---------- Repeat / edit-a-time sheet ----------
function RepeatSheet({ entry, editOcc, preset, onClose, onSave }) {
  const isWell = entry.type === 'well';
  const [note, setNote] = useState(editOcc ? editOcc.note : preset?.note || '');
  const [lesson, setLesson] = useState(editOcc ? editOcc.lesson || '' : preset?.lesson || '');
  const [at, setAt] = useState(() => {
    const v = editOcc ? editOcc.at : preset?.at ?? null;
    return v != null && new Date(v).toDateString() === new Date().toDateString() ? null : v;
  });
  const [error, setError] = useState('');
  const idx = editOcc ? entry.occurrences.indexOf(editOcc) + 1 : 0;
  return (
    <Sheet title={editOcc ? 'Edit this time' : isWell ? 'Did it again 🎉' : 'Happened again'} onClose={onClose}
      actions={<SheetActions saveLabel={editOcc ? 'Save' : 'Log'} onSave={() => {
        if (!isWell && !lesson.trim()) return setError('Add the lesson for this time.');
        onSave({ note: note.trim(), lesson: lesson.trim(), at: at ?? Date.now() });
      }} />}>
      <div className="quote">
        <p style={{ fontWeight: 650 }}>{titleOf(entry)}</p>
        <p className="tiny muted" style={{ marginTop: 4 }}>
          {editOcc ? `Time ${idx} of ${countOf(entry)}` : `${countOf(entry)}× so far · last ${formatCompact(lastAt(entry))}${entry.fixed ? ' · marked fixed' : ''}`}
        </p>
      </div>
      <div className="field">
        <label>{isWell ? 'What made it work this time?' : 'Why this time?'} <span className="muted" style={{ fontWeight: 500 }}>· optional</span></label>
        <textarea autoFocus rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={isWell ? 'e.g. kept it simple, good preparation' : 'e.g. rushed, under pressure, tired'} />
      </div>
      {!isWell && (
        <div className="field">
          <label className="brand">Lesson for this time</label>
          <textarea rows={2} value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder="What to do next time?" />
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      <DateChip value={at} onChange={setAt} />
    </Sheet>
  );
}

// ---------- Section sheet (create / edit / first) ----------
function SectionSheet({ mode, section, onClose, onSave, onDelete }) {
  const [name, setName] = useState(section?.name || '');
  const [icon, setIcon] = useState(section?.icon || '🎯');
  const first = mode === 'first';
  return (
    <Sheet title={mode === 'edit' ? `Edit ${section.name}` : first ? 'First section' : 'New section'} onClose={onClose}
      actions={<SheetActions onSave={() => onSave(name, icon)} saveLabel={mode === 'edit' ? 'Save' : 'Create'} onDelete={mode === 'edit' ? onDelete : null} deleteLabel="Delete section" />}>
      <div className="field">
        <label htmlFor="sec-name">Section name</label>
        <input id="sec-name" type="text" autoFocus maxLength={SECTION_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cricket, Work, Fitness"
          onKeyDown={(e) => e.key === 'Enter' && onSave(name, icon)} />
      </div>
      <div className="field">
        <label>Icon</label>
        <div className="row" style={{ marginBottom: 8 }}>
          <input type="text" maxLength={4} value={icon} onChange={(e) => setIcon(e.target.value)} style={{ width: 56, textAlign: 'center', fontSize: 18 }} aria-label="Icon" />
          <span className="small muted">Tap a preset or type any emoji</span>
        </div>
        <div className="emoji-grid">
          {EMOJI_PRESETS.map((e) => <button type="button" key={e} className={icon === e ? 'on' : ''} onClick={() => setIcon(e)}>{e}</button>)}
        </div>
      </div>
    </Sheet>
  );
}

// ---------- Reorder sheet (drag the handle) ----------
function ReorderSheet({ domains, onClose, onDone }) {
  const [order, setOrder] = useState(domains);
  const listRef = useRef(null);
  const drag = useRef(null);
  const onDown = (e, id) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = id;
  };
  const onMove = (e) => {
    if (!drag.current) return;
    const items = [...listRef.current.children];
    const over = items.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (over < 0) return;
    setOrder((cur) => {
      const from = cur.findIndex((d) => d.id === drag.current);
      if (from === over) return cur;
      const next = [...cur];
      const [m] = next.splice(from, 1);
      next.splice(over, 0, m);
      return next;
    });
  };
  return (
    <Sheet title="Reorder sections" onClose={onClose} actions={<SheetActions onSave={() => onDone(order.map((d) => d.id))} saveLabel="Done" />}>
      <p className="small muted" style={{ marginTop: -8, marginBottom: 12 }}>Drag the handle to move</p>
      <ul className="list" ref={listRef} style={{ padding: 0, margin: 0 }}>
        {order.map((d) => (
          <li key={d.id} className={'item reorder' + (drag.current === d.id ? ' dragging' : '')} style={{ alignItems: 'center' }}>
            <span style={{ fontSize: 18 }}>{d.icon}</span>
            <b className="grow" style={{ flex: 1 }}>{d.name}</b>
            <span className="drag-handle" onPointerDown={(e) => onDown(e, d.id)} onPointerMove={onMove}
              onPointerUp={() => { drag.current = null; setOrder((o) => [...o]); }} onPointerCancel={() => { drag.current = null; }} aria-label="Drag to reorder"><IconGrip /></span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

// ---------- The app ----------
export default function Reflect({ onBack }) {
  const [data, setData] = useData('reflect');
  const [tab, setTab] = useState('well');
  const [ui, setUiState] = useState({ menu: null, editing: null, history: new Set(), sum: new Set(), inst: new Set(), fixedOpen: false });
  const [sheet, setSheet] = useState(null); // {kind:'add'|'repeat'|'section'|'reorder'|'more', ...}
  const toast = useToast();
  const confirm = useConfirm();
  const setUi = (patch) => setUiState((u) => ({ ...u, ...patch }));
  const d = activeDomain(data);

  // First run: ask for a section straight away (like Second Look).
  useEffect(() => {
    if (!data.domains.length && !sheet) setSheet({ kind: 'section', mode: 'first' });
  }, [data.domains.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close an open card menu when tapping anywhere else.
  useEffect(() => {
    if (!ui.menu) return undefined;
    const close = () => setUi({ menu: null });
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [ui.menu]);

  // Android back: close menus/edits, then go to the first tab, then leave the app.
  useEffect(() => {
    window.__assistBack = () => {
      if (ui.menu || ui.editing) { setUi({ menu: null, editing: null }); return true; }
      if (tab !== 'well') { setTab('well'); return true; }
      return false;
    };
    return () => { window.__assistBack = null; };
  });

  const switchTab = (t) => { setUi({ menu: null, editing: null }); setTab(t); window.scrollTo(0, 0); };

  const actions = {
    toggleHistory: (id) => {
      const h = new Set(ui.history);
      h.has(id) ? h.delete(id) : h.add(id);
      setUi({ history: h });
    },
    openRepeat: (entryId, opts = {}) => setSheet({ kind: 'repeat', entryId, ...opts }),
    rename: (item, v) => {
      if (!v) return toast('This cannot be empty');
      setData((s) => renameEntry(s, item.id, v));
      setUi({ editing: null });
      toast('Updated');
    },
    fix: (id, fixed) => {
      setData((s) => setFixed(s, id, fixed));
      toast(fixed ? 'Marked as fixed' : 'Moved back to open mistakes');
    },
    remove: async (item) => {
      const ok = await confirm('Delete this entry?', {
        desc: `This removes it and all ${plural(countOf(item), 'time', 'times')} logged, with their reasons${item.type === 'well' ? '' : ' and lessons'}.`,
      });
      if (!ok) return;
      setData((s) => deleteEntry(s, item.id));
      toast('Entry deleted');
    },
    removeOcc: async (item, occ) => {
      const ok = await confirm('Remove this time?', {
        desc: `${formatCompact(occ.at)}${occ.note ? ` — "${occ.note}"` : ''}. The entry stays, with ${countOf(item) - 1}× left.`,
        okLabel: 'Remove',
      });
      if (!ok) return;
      setData((s) => deleteOccurrence(s, item.id, occ.id));
      toast(`Removed · now ${countOf(item) - 1}×`);
    },
  };

  const saveSection = (mode, name, icon) => {
    if (!name.trim()) return toast('Give the section a name');
    if (sectionNameClash(data, name, mode === 'edit' ? d.id : null)) return toast('A section with that name exists');
    if (mode === 'edit') {
      setData((s) => editSection(s, d.id, name, icon));
      toast(`Updated ${name.trim()}`);
    } else {
      setData((s) => addSection(s, name, icon));
      setTab('well');
      toast(`Added ${name.trim()}`);
    }
    setSheet(null);
  };

  const removeSection = async () => {
    const n = data.entries.filter((e) => e.domainId === d.id).length;
    const ok = await confirm(`Delete "${d.name}"?`, {
      desc: n ? `${plural(n, 'entry', 'entries')} under ${d.name} will be permanently deleted. Export a backup first if unsure.` : `${d.name} has no entries.`,
    });
    if (!ok) return;
    setSheet(null);
    setData((s) => deleteSection(s, d.id));
    toast(`Deleted ${d.name}`);
  };

  const repeatEntry = sheet?.kind === 'repeat' ? data.entries.find((e) => e.id === sheet.entryId) : null;

  return (
    <AppFrame
      title="Reflect"
      subtitle={d ? `${d.icon} ${d.name}` : 'Learn from every repeat'}
      accent="var(--green)" accentSoft="var(--green-soft)"
      onBack={onBack}
      right={<button className="icon-btn" aria-label="More" onClick={() => setSheet({ kind: 'more' })}><IconMore /></button>}
      below={data.domains.length > 0 && (
        <SectionStrip
          data={data}
          onPick={(id) => { setUi({ menu: null, editing: null }); setData((s) => ({ ...s, activeDomainId: id })); }}
          onNew={() => setSheet({ kind: 'section', mode: 'create' })}
          onReorder={() => (data.domains.length < 2 ? toast('Add another section to reorder') : setSheet({ kind: 'reorder' }))}
        />
      )}
      hideNav={!data.domains.length}
      tabs={[
        { id: 'well', label: 'Did well', icon: <IconTrend /> },
        { id: 'lessons', label: 'Mistakes', icon: <IconAlert /> },
        { id: 'summary', label: 'Summary', icon: <IconList /> },
      ]}
      tab={tab} onTab={switchTab}
      onAdd={() => setSheet({ kind: 'add', type: tab === 'lessons' ? 'lesson' : 'well' })}
    >
      {!d ? (
        <div className="empty">
          <span className="tile big brand" style={{ margin: '0 auto' }}><IconSparkle /></span>
          <p style={{ fontWeight: 800, fontSize: 17, color: 'var(--ink)', marginTop: 10 }}>Welcome to Reflect</p>
          <p className="small" style={{ marginTop: 6 }}>Create a section for anything you want to get better at, like Cricket or Work. Then log what went well and what didn't.</p>
          <button className="btn" style={{ marginTop: 14 }} onClick={() => setSheet({ kind: 'section', mode: 'first' })}>Create first section</button>
        </div>
      ) : (
        <>
          {tab !== 'summary' && (
            <div className="row between">
              <h2 className="section-title">{tab === 'well' ? 'Did well' : 'Mistakes & lessons'}</h2>
              {entriesFor(data, tab === 'well' ? 'well' : 'lesson').length > 0 && <span className="tiny muted">Latest first</span>}
            </div>
          )}
          {tab === 'well' && <Feed type="well" data={data} ui={ui} setUi={setUi} actions={actions} />}
          {tab === 'lessons' && <Feed type="lesson" data={data} ui={ui} setUi={setUi} actions={actions} />}
          {tab === 'summary' && <Summary data={data} ui={ui} setUi={setUi} actions={actions} />}
        </>
      )}

      {sheet?.kind === 'add' && (
        <AddSheet
          data={data}
          initialType={sheet.type}
          onClose={() => setSheet(null)}
          onAdd={(e) => {
            setData((s) => addEntry(s, e));
            setSheet(null);
            setTab(e.type === 'well' ? 'well' : 'lessons');
            toast(e.type === 'well' ? 'Added to Did well' : 'Mistake logged');
          }}
          onRepeat={(entryId, preset) => setSheet({ kind: 'repeat', entryId, preset })}
        />
      )}
      {repeatEntry && (
        <RepeatSheet
          entry={repeatEntry}
          editOcc={sheet.editOccId ? repeatEntry.occurrences.find((o) => o.id === sheet.editOccId) : null}
          preset={sheet.preset}
          onClose={() => setSheet(null)}
          onSave={(fields) => {
            if (sheet.editOccId) {
              const f = { at: fields.at, note: fields.note, ...(repeatEntry.type === 'lesson' ? { lesson: fields.lesson } : {}) };
              setData((s) => updateOccurrence(s, repeatEntry.id, sheet.editOccId, f));
              setSheet(null);
              return toast('Updated');
            }
            const { state: next, reopened } = addOccurrence(data, repeatEntry.id, fields);
            setData(next);
            setSheet(null);
            const target = repeatEntry.type === 'well' ? 'well' : 'lessons';
            if (tab !== 'summary' && tab !== target) setTab(target);
            const c = countOf(repeatEntry) + 1;
            toast(reopened ? `Happened again — moved out of Fixed · ${c}×` : repeatEntry.type === 'well' ? `Logged again · ${c}×` : `Mistake repeated · ${c}×`);
          }}
        />
      )}
      {sheet?.kind === 'section' && (
        <SectionSheet
          mode={sheet.mode}
          section={sheet.mode === 'edit' ? d : null}
          onClose={() => (sheet.mode === 'first' && !data.domains.length ? onBack() : setSheet(null))}
          onSave={(name, icon) => saveSection(sheet.mode, name, icon)}
          onDelete={removeSection}
        />
      )}
      {sheet?.kind === 'reorder' && (
        <ReorderSheet
          domains={data.domains}
          onClose={() => setSheet(null)}
          onDone={(ids) => { setData((s) => reorderSections(s, ids)); setSheet(null); toast('Order saved'); }}
        />
      )}
      {sheet?.kind === 'more' && (
        <Sheet title="More" onClose={() => setSheet(null)}>
          <div className="menu-list">
            <button disabled={!d} onClick={() => setSheet({ kind: 'section', mode: 'edit' })}><span className="tile sm brand"><IconPencil /></span>Edit this section</button>
            <button onClick={() => (data.domains.length < 2 ? (setSheet(null), toast('Add another section to reorder')) : setSheet({ kind: 'reorder' }))}><span className="tile sm brand"><IconSort /></span>Reorder sections</button>
          </div>
          <p className="small muted" style={{ marginTop: 12, lineHeight: 1.5 }}>
            Backup, export and import (including your old Second Look backup files) are in Assist → Settings.
          </p>
        </Sheet>
      )}
    </AppFrame>
  );
}
