// Master checklists (kept in Tasks settings) and the checklist blocks copied
// into a task. A block is a snapshot: editing the master never changes a task.
// Items with quantity ≥ 2 are ticked one unit at a time (`units`); the item is
// ticked when every unit is.
import { uid } from '../../core/platform.js';

/**
 * @typedef MasterChecklist
 * @property {string} id
 * @property {string} name
 * @property {string} emoji
 * @property {{id:string, text:string, qty?:number|null}[]} items
 *
 * @typedef ChecklistBlock
 * @property {string} id
 * @property {string} [masterId]  (absent for a checklist made in the task)
 * @property {string} name
 * @property {string} emoji
 * @property {{id:string, text:string, qty?:number|null, ticked:boolean, units?:boolean[]}[]} items
 */

export const NAME_MAX = 32;
export const EMOJI_PRESETS = ['🧳', '✈️', '🚆', '🚗', '🏖️', '🎉', '🎂', '💍', '💼', '🏥', '🛒', '🎒', '🕌', '🏠', '📋', '✅'];

// Quantity is a whole number ≥ 1, or null for "not counted".
export function cleanQty(q) {
  const n = Math.floor(Number(q));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 999) : null;
}
const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const hasItem = (items, text, exceptId = null) => items.some((i) => i.id !== exceptId && sameText(i.text, text));
export const cleanItem = (it) => ({ id: it.id || uid(), text: String(it.text || '').trim(), qty: cleanQty(it.qty) });
export const itemLabel = (i) => (i.qty ? `${i.text} ×${i.qty}` : i.text);

export function reorder(arr, ids) {
  const byId = new Map(arr.map((x) => [x.id, x]));
  const out = ids.map((id) => byId.get(id)).filter(Boolean);
  return [...out, ...arr.filter((x) => !ids.includes(x.id))];
}

// ---------- masters ----------
export function saveMaster(s, m) {
  const clean = { name: String(m.name || '').trim().slice(0, NAME_MAX), emoji: (m.emoji || '').trim() || '📋', items: (m.items || []).map(cleanItem).filter((i) => i.text) };
  if (!clean.name) return s;
  const masters = s.masters || [];
  if (m.id && masters.some((x) => x.id === m.id)) return { ...s, masters: masters.map((x) => (x.id === m.id ? { ...x, ...clean } : x)) };
  return { ...s, masters: [...masters, { id: m.id || uid(), ...clean }] };
}
export const deleteMaster = (s, id) => ({ ...s, masters: (s.masters || []).filter((m) => m.id !== id) });
export const reorderMasters = (s, ids) => ({ ...s, masters: reorder(s.masters || [], ids) });
export const masterNameClash = (s, name, exceptId = null) => (s.masters || []).some((m) => m.id !== exceptId && sameText(m.name, name));
// A one-off item added in a task, "Also add to the master".
export function addToMaster(s, masterId, item) {
  return {
    ...s,
    masters: (s.masters || []).map((m) => (m.id === masterId && !hasItem(m.items, item.text) ? { ...m, items: [...m.items, { ...cleanItem(item), id: uid() }] } : m)),
  };
}

// ---------- blocks ----------
export const blockFromMaster = (m) => ({
  id: uid(), masterId: m.id, name: m.name, emoji: m.emoji,
  items: m.items.map((i) => ({ id: uid(), text: i.text, qty: i.qty ?? null, ticked: false })),
});

// A checklist made in the task itself: no master behind it, starts empty.
export const newBlock = (name = 'Checklist', emoji = '✅') => ({ id: uid(), name, emoji, items: [] });

// The task's own checklist (shown inside the note box): its first block with no master.
export const ownBlock = (lists = []) => lists.find((b) => !b.masterId) || null;
// Add an item to it, making it when needed. Same text twice is ignored.
export function addOwnItem(lists = [], text) {
  const t = String(text || '').trim();
  if (!t) return lists;
  const own = ownBlock(lists);
  if (!own) return [...lists, { ...newBlock(), items: [{ ...cleanItem({ text: t }), ticked: false }] }];
  if (hasItem(own.items, t)) return lists;
  return addBlockItem(lists, own.id, { text: t });
}
// Remove an item from it; the block goes when its last item does.
export function removeOwnItem(lists = [], itemId) {
  const own = ownBlock(lists);
  if (!own) return lists;
  const next = deleteBlockItem(lists, own.id, itemId);
  return ownBlock(next).items.length ? next : deleteBlock(next, own.id);
}

export const unitsOf = (i) => (i.qty >= 2 ? (Array.isArray(i.units) && i.units.length === i.qty ? i.units : Array(i.qty).fill(!!i.ticked)) : null);
const withUnits = (i, units) => (units ? { ...i, units, ticked: units.every(Boolean) } : { ...i, units: undefined });

const patchBlock = (lists, blockId, fn) => lists.map((b) => (b.id === blockId ? fn(b) : b));
const patchItem = (lists, blockId, itemId, fn) => patchBlock(lists, blockId, (b) => ({ ...b, items: b.items.map((i) => (i.id === itemId ? fn(i) : i)) }));

// unit = null ticks/unticks the whole item (all units); a number flips one unit.
export function toggleItem(lists, blockId, itemId, unit = null) {
  return patchItem(lists, blockId, itemId, (i) => {
    const u = unitsOf(i);
    if (!u) return { ...i, ticked: !i.ticked };
    if (unit == null) return withUnits(i, Array(u.length).fill(!i.ticked));
    return withUnits(i, u.map((v, k) => (k === unit ? !v : v)));
  });
}
export const addBlockItem = (lists, blockId, item) =>
  patchBlock(lists, blockId, (b) => ({ ...b, items: [...b.items, { ...cleanItem(item), ticked: false }] }));
export function editBlockItem(lists, blockId, itemId, f) {
  return patchItem(lists, blockId, itemId, (i) => {
    const next = { ...i, ...cleanItem({ ...i, ...f }) };
    if (!(next.qty >= 2)) return { ...next, units: undefined };
    const old = unitsOf(i) || [];
    return withUnits(next, Array.from({ length: next.qty }, (_, k) => (k < old.length ? old[k] : !!i.ticked)));
  });
}
export const deleteBlockItem = (lists, blockId, itemId) => patchBlock(lists, blockId, (b) => ({ ...b, items: b.items.filter((i) => i.id !== itemId) }));
export const deleteBlock = (lists, blockId) => lists.filter((b) => b.id !== blockId);
export const clearTicks = (lists = []) => lists.map((b) => ({ ...b, items: b.items.map((i) => ({ ...i, ticked: false, units: i.qty >= 2 ? Array(i.qty).fill(false) : undefined })) }));

// Progress over every block of a task: { done, total, all }.
export function listProgress(lists = []) {
  let done = 0, total = 0;
  for (const b of lists) for (const i of b.items) { total++; if (i.ticked) done++; }
  return { done, total, all: total > 0 && done === total };
}
export const anyTicked = (lists = []) => lists.some((b) => b.items.some((i) => i.ticked || (unitsOf(i) || []).some(Boolean)));

// What was left unticked: ["Socks", "Shirts ×2"] (×N = units still unticked).
export function missedItems(lists = []) {
  return lists.flatMap((b) => b.items.filter((i) => !i.ticked).map((i) => {
    const u = unitsOf(i);
    return itemLabel({ text: i.text, qty: u ? u.filter((v) => !v).length : i.qty });
  }));
}
