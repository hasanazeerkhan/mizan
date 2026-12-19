// The floating + : add a task, a time block, a glass of water, a journal line or a note.
import { useState } from 'react';
import { Sheet, useToast } from '../shell/ui.jsx';
import { useData } from '../core/store.js';
import { addTask } from '../apps/tasks/logic.js';
import { todayISO } from '../core/dates.js';
import { useMizan } from './data.js';
import { Icon, uid, tint, strong } from './ui.jsx';

const OPTIONS = [
  ['task', 'Task', 'check', 'indigo'], ['block', 'Time block', 'clock', 'blue'], ['water', 'Glass of water', 'drop', 'teal'],
  ['journal', 'Journal entry', 'pen', 'purple'], ['note', 'Quick note', 'note', 'orange'],
];

export default function QuickAdd({ onClose, go }) {
  const [kind, setKind] = useState(null);
  const [text, setText] = useState('');
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [, setTasks] = useData('tasks');
  const [, update, patch] = useMizan();
  const toast = useToast();
  const today = todayISO();

  const pick = (k) => {
    if (k === 'water') {
      patch('health', (h) => ({ ...h, water: { ...h.water, [today]: Math.min(20, (h.water[today] || 0) + 1) } }));
      toast('One more glass');
      onClose();
      return;
    }
    setKind(k);
  };
  const save = () => {
    const t = text.trim();
    if (!t) return;
    if (kind === 'task') { setTasks((s) => addTask(s, { title: t, due: today })); toast('Task added for today'); }
    if (kind === 'block') { update((d) => ({ ...d, blocks: { ...d.blocks, [today]: [...(d.blocks[today] || []), { id: uid(), start, end, title: t, tag: 'Plan' }] } })); toast('Added to your day'); }
    if (kind === 'journal') { patch('journal', (j) => ({ ...j, entries: [{ id: uid(), date: today, title: t.split('\n')[0].slice(0, 60), text: t, tags: [], mood: null }, ...j.entries] })); toast('Saved to Journal'); }
    if (kind === 'note') { update((d) => ({ ...d, notes: [{ id: uid(), at: new Date().toISOString(), text: t }, ...d.notes] })); toast('Note saved'); }
    onClose();
  };

  return (
    <Sheet title={kind ? OPTIONS.find((o) => o[0] === kind)[1] : 'Quick add'} onClose={onClose}>
      {!kind && (
        <div className="mz-grid2">
          {OPTIONS.map(([k, label, icon, t]) => (
            <button key={k} onClick={() => pick(k)} style={{ border: 0, borderRadius: 18, background: tint(t), padding: 14, display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: 'var(--ink)', minHeight: 60 }}>
              <span style={{ width: 32, height: 32, borderRadius: 10, background: strong(t), display: 'grid', placeItems: 'center' }}><Icon name={icon} color="#fff" size={16} /></span>{label}
            </button>
          ))}
          <button onClick={() => { onClose(); go('Journal'); }} style={{ border: 0, borderRadius: 18, background: '#F1F3F9', padding: 14, fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>Open Journal</button>
        </div>
      )}
      {kind && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {kind === 'journal' || kind === 'note'
            ? <textarea className="mz-input" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'note' ? 'Jot it down…' : 'What happened today?'} aria-label="Text" />
            : <input className="mz-input" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'task' ? 'What needs doing?' : 'What is this time for?'} aria-label="Title" onKeyDown={(e) => e.key === 'Enter' && save()} />}
          {kind === 'block' && (
            <div className="mz-grid2">
              <label className="mz-muted">From<input className="mz-input" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label className="mz-muted">To<input className="mz-input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            </div>
          )}
          <button className="mz-btn" disabled={!text.trim()} onClick={save}>Save</button>
        </div>
      )}
    </Sheet>
  );
}
