// Checklist parts of Tasks: the blocks inside a task, the item sheet, the
// "Add from checklist" picker, and Tasks settings (master checklists + calendar sources).
import { useRef, useState } from 'react';
import { todayISO, daysBetween } from '../../core/dates.js';
import { Sheet, SheetActions, ReorderSheet, useConfirm, useToast } from '../../shell/ui.jsx';
import { IconPlus, IconPencil, IconTrash, IconCheck, IconChevDown, IconSort, IconX } from '../../shell/icons.jsx';
import {
  EMOJI_PRESETS, NAME_MAX, hasItem, unitsOf, listProgress, toggleItem, addBlockItem, editBlockItem, deleteBlockItem, deleteBlock,
  cleanItem, reorder, masterNameClash,
} from './checklists.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// "Next donation in 49 days" / "Ready to donate" · N donations
function bloodLine(t) {
  const n = t.history?.length || 0;
  const left = daysBetween(todayISO(), t.due);
  const when = !n ? 'No donations yet' : left > 0 ? `Next donation in ${plural(left, 'day')}` : 'Ready to donate';
  return n ? `${when} · ${plural(n, 'donation')}` : when;
}

// ---------- one item row (tick circle, no strike-through) ----------
function ItemRow({ item, onToggle, onEdit }) {
  const units = unitsOf(item);
  const [open, setOpen] = useState(false);
  const got = units ? units.filter(Boolean).length : 0;
  if (!units) {
    return (
      <div className={'tick-row' + (item.ticked ? ' on' : '')}>
        <button type="button" className="tick-hit" aria-pressed={item.ticked} onClick={() => onToggle(null)}>
          <span className="tick"><IconCheck /></span>
          <span className="grow">{item.text}</span>
          {item.qty && <span className="qty">×{item.qty}</span>}
        </button>
        <button type="button" className="row-edit" onClick={onEdit} aria-label={`Edit ${item.text}`}><IconPencil /></button>
      </div>
    );
  }
  return (
    <div className="unit-group">
      <div className={'tick-row' + (item.ticked ? ' on' : got ? ' part' : '')}>
        <button type="button" className="tick-hit" aria-pressed={item.ticked} onClick={() => onToggle(null)}>
          <span className="tick"><IconCheck /></span>
          <span className="grow">{item.text}</span>
        </button>
        {(
          <button type="button" className="unit-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Hide each one' : 'Tick each one'}>
            <span className="qty">{got}/{units.length}</span>
            <span className={'chev' + (open ? ' up' : '')}><IconChevDown /></span>
          </button>
        )}
        <button type="button" className="row-edit" onClick={onEdit} aria-label={`Edit ${item.text}`}><IconPencil /></button>
      </div>
      {open && units.map((on, k) => (
        <div key={k} className={'tick-row unit' + (on ? ' on' : '')}>
          <button type="button" className="tick-hit" aria-pressed={on} onClick={() => onToggle(k)}>
            <span className="tick"><IconCheck /></span>
            <span className="grow">{item.text} {k + 1}</span>
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------- the task's checklist blocks ----------
// onChange(nextLists) · onAddToMaster(masterId, item) for "Also add to the master"
// skipId: a block shown elsewhere (the task's own checklist, inside the note box).
export function Blocks({ lists, onChange, hideTicked, onHideTicked, masters, onAddToMaster, skipId }) {
  const [sheet, setSheet] = useState(null); // { blockId, item? }
  const confirm = useConfirm();
  const shownBlocks = (lists || []).filter((b) => b.id !== skipId);
  if (!shownBlocks.length) return null;
  const p = listProgress(shownBlocks);
  const block = sheet && lists.find((b) => b.id === sheet.blockId);
  const hasMaster = (b) => b?.masterId && masters.some((m) => m.id === b.masterId);
  return (
    <div className="tk-blocks">
      <div className="row between">
        <span className="label">{shownBlocks.length > 1 ? `Saved lists · ${p.done}/${p.total}` : 'Saved list'}</span>
        <button type="button" className={'opt-chip sm' + (hideTicked ? ' on' : '')} onClick={onHideTicked} aria-pressed={hideTicked}>
          <span className="box">{hideTicked && <IconCheck />}</span>Hide ticked
        </button>
      </div>
      {shownBlocks.map((b) => {
        const bp = listProgress([b]);
        const shown = hideTicked ? b.items.filter((i) => !i.ticked) : b.items;
        return (
          <div key={b.id} className="tk-block">
            <div className="tk-block-head">
              <span className="tk-block-name"><span>{b.emoji}</span>{b.name}</span>
              <span className="qty">{bp.done}/{bp.total}</span>
              <button type="button" className="del" aria-label={`Remove ${b.name} from this task`} onClick={async () => {
                if (!b.items.length) return onChange(deleteBlock(lists, b.id));
                if (await confirm(`Remove ${b.name} from this task?`, { okLabel: 'Remove', desc: b.masterId ? 'Only this task changes; the master checklist stays.' : 'Its items go with it.' })) onChange(deleteBlock(lists, b.id));
              }}><IconTrash /></button>
            </div>
            {b.items.length > 0 && shown.length === 0 && <div className="tk-none">All ticked</div>}
            {shown.length > 0 && (
              <div className="list joined">
                {shown.map((i) => (
                  <ItemRow key={i.id} item={i} onToggle={(unit) => onChange(toggleItem(lists, b.id, i.id, unit))} onEdit={() => setSheet({ blockId: b.id, item: i })} />
                ))}
              </div>
            )}
            <button type="button" className="chip dashed tk-add-item" onClick={() => setSheet({ blockId: b.id })}>
              <span style={{ color: 'var(--accent)', display: 'grid' }}><IconPlus /></span>Add item
            </button>
          </div>
        );
      })}
      {sheet && block && (
        <ItemSheet
          item={sheet.item} items={block.items}
          masterOption={!sheet.item && hasMaster(block)}
          note={sheet.item ? 'Changes and removal apply to this task only.' : null}
          onClose={() => setSheet(null)}
          onSave={(f, alsoMaster) => {
            if (sheet.item) { onChange(editBlockItem(lists, block.id, sheet.item.id, f)); setSheet(null); return; }
            onChange(addBlockItem(lists, block.id, f));
            if (alsoMaster) onAddToMaster(block.masterId, f);
          }}
          onDelete={() => { onChange(deleteBlockItem(lists, block.id, sheet.item.id)); setSheet(null); }}
        />
      )}
    </div>
  );
}

// ---------- the task's own checklist, inside the note box ----------
const ITEM_MAX = 120;
// Tick circle + text + ✕ per item, then an "Add an item" line: type, Enter, next.
// Nothing pops up. adding = show the add line even before the first item.
export function NoteChecklist({ items, adding, onToggle, onRemove, onAdd, onStopAdding }) {
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const toast = useToast();
  const add = () => {
    const t = text.trim();
    if (t && hasItem(items, t)) { toast('Already on the list'); return false; } // keep the text to change it
    if (t) onAdd(t);
    setText('');
    return true;
  };
  if (!items.length && !adding) return null;
  return (
    <div className="tm-cl">
      {items.map((i) => {
        const u = unitsOf(i);
        return (
          <div key={i.id} className={'tm-cl-row' + (i.ticked ? ' on' : '')}>
            <button type="button" className="tm-cl-hit" aria-pressed={i.ticked} onClick={() => onToggle(i.id)}>
              <span className="tm-cl-tick"><IconCheck /></span>
              <span className="tm-cl-text">{i.text}{u ? ` ${u.filter(Boolean).length}/${u.length}` : i.qty ? ` ×${i.qty}` : ''}</span>
            </button>
            <button type="button" className="tm-cl-del" onClick={() => onRemove(i.id)} aria-label={`Remove ${i.text}`}><IconX /></button>
          </div>
        );
      })}
      <div className="tm-cl-row add">
        <span className="tm-cl-tick" />
        <input ref={inputRef} type="text" className="tm-cl-input" value={text} maxLength={ITEM_MAX} autoFocus={adding && !items.length}
          placeholder="Add an item" aria-label="Add a checklist item" enterKeyHint="enter"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          onBlur={() => { if (!text.trim()) { if (!items.length) onStopAdding(); } else if (!add()) setText(''); }} />
        {text.trim() && (
          <button type="button" className="tm-cl-del add" onMouseDown={(e) => e.preventDefault()} onClick={() => { add(); inputRef.current?.focus(); }} aria-label="Add item"><IconPlus /></button>
        )}
      </div>
    </div>
  );
}

// ---------- add / edit one item (text + quantity stepper on the same line) ----------
export function ItemSheet({ item, items, masterOption = false, note, onClose, onSave, onDelete }) {
  const [text, setText] = useState(item?.text || '');
  const [qty, setQty] = useState(item?.qty ? String(item.qty) : '');
  const [alsoMaster, setAlsoMaster] = useState(true);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const submit = () => {
    const t = text.trim();
    if (!t) return setError('Type the item first.');
    if (hasItem(items, t, item?.id)) return setError('That item is already on the list.');
    onSave({ text: t, qty: qty === '' ? null : Number(qty) }, masterOption && alsoMaster);
    if (!item) { setText(''); setQty(''); setError(''); inputRef.current?.focus(); }
  };
  const step = (d) => setQty((q) => { const n = (Number(q) || 0) + d; return n < 1 ? '' : String(Math.min(n, 999)); });
  return (
    <Sheet title={item ? 'Edit item' : 'Add items'} onClose={onClose}
      actions={<>
        {item && <button type="button" className="sheet-icon" onClick={onDelete} aria-label="Remove item"><IconTrash /></button>}
        <button type="button" className="sheet-icon primary" onClick={submit} aria-label={item ? 'Save' : 'Add'}>{item ? <IconCheck /> : <IconPlus />}</button>
      </>}>
      <div className="field item-qty-row">
        <input ref={inputRef} type="text" autoFocus value={text} maxLength={80} placeholder="Item, e.g. Phone charger" aria-label="Item"
          onChange={(e) => { setText(e.target.value); setError(''); }} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <div className="stepper compact">
          <button type="button" onClick={() => step(-1)} aria-label="Less">−</button>
          <input type="number" inputMode="numeric" min="1" className="input" value={qty} placeholder="0" aria-label="Quantity (optional)"
            onChange={(e) => setQty(e.target.value.replace(/\D/g, '').slice(0, 3))} onKeyDown={(e) => e.key === 'Enter' && submit()} />
          <button type="button" onClick={() => step(1)} aria-label="More">+</button>
        </div>
      </div>
      {masterOption && (
        <label className="check" style={{ marginBottom: 14 }}>
          <input type="checkbox" checked={alsoMaster} onChange={(e) => setAlsoMaster(e.target.checked)} />
          Also add to the master
        </label>
      )}
      {note && <p className="small muted" style={{ marginBottom: 10 }}>{note}</p>}
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

// ---------- "Add from checklist" ----------
export function MasterPicker({ masters, onPick, onClose, onManage }) {
  return (
    <Sheet title="Add from checklist" onClose={onClose}>
      {masters.length === 0 ? (
        <div className="empty" style={{ padding: '12px 8px 18px' }}>
          No master checklists yet. Make one (a trip, an event…) once, then copy it into any task.
          <button type="button" className="btn" style={{ marginTop: 14 }} onClick={onManage}>Create a checklist</button>
        </div>
      ) : (
        <div className="list joined">
          {masters.map((m) => (
            <button type="button" key={m.id} className="item tk-master-row" onClick={() => onPick(m)}>
              <span className="tk-master-emoji">{m.emoji}</span>
              <span className="grow"><span className="title">{m.name}</span><span className="meta">{plural(m.items.length, 'item')}</span></span>
              <span className="tk-master-add"><IconPlus /></span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ---------- master checklist editor (saved on ✓) ----------
function MasterEditor({ master, state, onClose, onSave, onDelete }) {
  const [draft, setDraft] = useState(() => ({ name: master?.name || '', emoji: master?.emoji || '🧳', items: master?.items || [] }));
  const [itemSheet, setItemSheet] = useState(null); // { item? }
  const [reordering, setReordering] = useState(false);
  const [error, setError] = useState('');
  const confirm = useConfirm();
  const set = (patch) => { setDraft((d) => ({ ...d, ...patch })); setError(''); };
  const dirty = JSON.stringify(draft) !== JSON.stringify({ name: master?.name || '', emoji: master?.emoji || '🧳', items: master?.items || [] });
  const close = async () => { if (!dirty || (await confirm('Discard changes?', { okLabel: 'Discard' }))) onClose(); };
  const save = () => {
    const name = draft.name.trim();
    if (!name) return setError('Give it a name.');
    if (masterNameClash(state, name, master?.id)) return setError('There is already a checklist with that name.');
    onSave({ ...(master ? { id: master.id } : {}), ...draft, name });
  };
  return (
    <Sheet title={master ? `Edit ${master.name}` : 'New checklist'} onClose={close}
      actions={<SheetActions onSave={save} onDelete={master ? onDelete : null} />}>
      <div className="field">
        <label htmlFor="tk-m-name">Name</label>
        <input id="tk-m-name" type="text" autoFocus={!master} maxLength={NAME_MAX} value={draft.name} placeholder="e.g. Chennai trip, Event" onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <span className="label">Icon</span>
        <div className="emoji-strip no-swipe">
          <input type="text" maxLength={4} value={draft.emoji} onChange={(e) => set({ emoji: e.target.value })} aria-label="Icon" />
          {EMOJI_PRESETS.map((e) => <button type="button" key={e} className={draft.emoji === e ? 'on' : ''} onClick={() => set({ emoji: e })}>{e}</button>)}
        </div>
      </div>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="label" style={{ fontSize: 13, fontWeight: 650 }}>Items · {draft.items.length}</span>
        {draft.items.length > 1 && <button type="button" className="chip" onClick={() => setReordering(true)}><IconSort />Reorder</button>}
      </div>
      {draft.items.length > 0 && (
        <div className="list joined" style={{ marginBottom: 10 }}>
          {draft.items.map((i) => (
            <button type="button" key={i.id} className="item" onClick={() => setItemSheet({ item: i })} style={{ alignItems: 'center' }}>
              <span className="grow title" style={{ overflowWrap: 'anywhere' }}>{i.text}</span>
              {i.qty && <span className="qty">×{i.qty}</span>}
              <span className="del" aria-hidden="true"><IconPencil /></span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="chip dashed tk-add-item" onClick={() => setItemSheet({})}>
        <span style={{ color: 'var(--accent)', display: 'grid' }}><IconPlus /></span>Add items
      </button>
      <p className="small muted" style={{ marginTop: 12 }}>Editing this never changes tasks it was already copied into.</p>
      {error && <div className="form-error" style={{ marginTop: 10 }}>{error}</div>}
      {itemSheet && (
        <ItemSheet item={itemSheet.item} items={draft.items} onClose={() => setItemSheet(null)}
          onSave={(f) => {
            if (itemSheet.item) { set({ items: draft.items.map((i) => (i.id === itemSheet.item.id ? cleanItem({ ...i, ...f }) : i)) }); setItemSheet(null); }
            else setDraft((d) => ({ ...d, items: [...d.items, cleanItem(f)] }));
          }}
          onDelete={() => { set({ items: draft.items.filter((i) => i.id !== itemSheet.item.id) }); setItemSheet(null); }} />
      )}
      {reordering && (
        <ReorderSheet title="Reorder items" items={draft.items.map((i) => ({ id: i.id, label: i.qty ? `${i.text} ×${i.qty}` : i.text }))}
          onClose={() => setReordering(false)} onDone={(ids) => { set({ items: reorder(draft.items, ids) }); setReordering(false); }} />
      )}
    </Sheet>
  );
}

// ---------- Tasks settings ----------
// sources: [{ id, name, Icon }] apps that can show dates in the calendar.
export function TasksSettings({ state, sources, onClose, onSaveMaster, onDeleteMaster, onReorderMasters, onToggleSource, onAddBlood, onRemoveBlood, onOpenBlood, startNew = false }) {
  const [edit, setEdit] = useState(startNew ? { master: null } : null);
  const [reordering, setReordering] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const timer = useRef(null);
  const long = useRef(false);
  const masters = state.masters || [];
  const on = (id) => state.calendarSources?.[id] !== false;
  const blood = (state.items || []).find((t) => t.kind === 'blood');
  return (
    <Sheet title="Tasks settings" onClose={onClose}>
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="group-heading" style={{ margin: 0 }}>Master checklists</span>
        {masters.length > 1 && <span className="small muted">Long-press to reorder</span>}
      </div>
      {masters.length > 0 && (
        <div className="list joined" style={{ marginBottom: 10 }}>
          {masters.map((m) => (
            <button type="button" key={m.id} className="item tk-master-row"
              onPointerDown={() => { long.current = false; timer.current = setTimeout(() => { long.current = true; navigator.vibrate?.(12); setReordering(true); }, 480); }}
              onPointerUp={() => clearTimeout(timer.current)} onPointerLeave={() => clearTimeout(timer.current)}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => { if (!long.current) setEdit({ master: m }); }}>
              <span className="tk-master-emoji">{m.emoji}</span>
              <span className="grow"><span className="title">{m.name}</span><span className="meta">{plural(m.items.length, 'item')}</span></span>
              <span className="del" aria-hidden="true"><IconPencil /></span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="chip dashed tk-add-item" onClick={() => setEdit({ master: null })}>
        <span style={{ color: 'var(--accent)', display: 'grid' }}><IconPlus /></span>New checklist
      </button>
      <p className="small muted" style={{ margin: '8px 2px 18px' }}>In a task, "Add from checklist" copies one in to tick there.</p>

      <div className="group-heading" style={{ margin: '0 0 8px' }}>Show in calendar</div>
      <div className="list joined">
        {sources.map((app) => (
          <label key={app.id} className="item tk-source">
            <span className="tk-ag-icon"><app.Icon animate={false} /></span>
            <span className="grow title">{app.name}</span>
            <input type="checkbox" className="tk-switch" checked={on(app.id)} onChange={() => onToggleSource(app.id, !on(app.id))} />
          </label>
        ))}
      </div>
      <p className="small muted" style={{ margin: '8px 2px 18px' }}>Their dates show in the calendar read-only; tap one to open that app.</p>

      <div className="group-heading" style={{ margin: '0 0 8px' }}>Blood donation</div>
      {blood ? (
        <div className="list joined">
          <div className="item tk-source tk-master-row">
            <button type="button" className="tm-blood-open" onClick={() => onOpenBlood(blood.id)} aria-label="Open the blood donation countdown">
              <span className="tk-master-emoji tm-blood-emoji">🩸</span>
              <span className="grow"><span className="title">Blood donation</span><span className="meta">{bloodLine(blood)}</span></span>
            </button>
            <button type="button" className="tm-remove" onClick={async () => {
              const n = blood.history?.length || 0;
              if (await confirm('Remove the blood donation card?', { okLabel: 'Remove', desc: n ? `This deletes it with all ${plural(n, 'donation')}.` : 'You can add it again here.' })) onRemoveBlood(blood.id);
            }}>Remove</button>
          </div>
        </div>
      ) : (
        <button type="button" className="chip dashed tk-add-item" onClick={onAddBlood}>
          <span style={{ color: 'var(--accent)', display: 'grid' }}><IconPlus /></span>Add the blood donation card
        </button>
      )}
      <p className="small muted" style={{ margin: '8px 2px 4px' }}>A red card every 90 days from your last donation; it can only be removed here.</p>

      {edit && (
        <MasterEditor master={edit.master} state={state} onClose={() => setEdit(null)}
          onSave={(m) => { onSaveMaster(m); setEdit(null); toast(edit.master ? 'Checklist saved' : 'Checklist created'); }}
          onDelete={async () => {
            if (!(await confirm(`Delete ${edit.master.name}?`, { desc: 'Tasks it was copied into keep their items.' }))) return;
            onDeleteMaster(edit.master.id);
            setEdit(null);
          }} />
      )}
      {reordering && (
        <ReorderSheet title="Reorder checklists" items={masters.map((m) => ({ id: m.id, icon: m.emoji, label: m.name }))}
          onClose={() => setReordering(false)} onDone={(ids) => { onReorderMasters(ids); setReordering(false); }} />
      )}
    </Sheet>
  );
}
