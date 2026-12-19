// Reflect (formerly Second Look). Same data model as Second Look, so its
// backups import as-is:
//   { version, activeDomainId, domains:[{id,name,icon}],
//     entries:[{ id, domainId, type:'well'|'lesson', text|mistake,
//                occurrences:[{id, at(ms), note, lesson?}], fixed, fixedAt, createdAt }] }

export const EMOJI_PRESETS = ['🏏', '💼', '🏋️', '📚', '💻', '📈', '🧘', '🎯', '🎨', '🗣️', '💰', '🏃', '🎸', '🧠', '🌱', '⚡'];
export const SECTION_NAME_MAX = 22;

export const uid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

const toMs = (val) => (typeof val === 'number' ? val : new Date(val).getTime());

export const emptyReflect = () => ({ version: 1, activeDomainId: null, domains: [], entries: [] });

// Accepts Reflect data, Second Look backups ({app:'second-look', data}), raw
// Second Look state, and old Fieldnotes exports. Returns null if unusable.
export function normalizeReflect(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw.app === 'second-look' && raw.data ? raw.data : raw;
  if (!Array.isArray(s.domains)) return null;

  const domains = s.domains
    .filter((d) => d && d.id && d.name)
    .map((d) => ({ id: String(d.id), name: String(d.name).slice(0, SECTION_NAME_MAX), icon: String(d.icon || '📌') }));
  const ids = new Set(domains.map((d) => d.id));

  const entries = (Array.isArray(s.entries) ? s.entries : [])
    .filter((e) => e && ids.has(String(e.domainId)) && (e.type === 'well' || e.type === 'lesson'))
    .map((e) => {
      let occ = (Array.isArray(e.occurrences) ? e.occurrences : [])
        .map((o) => {
          if (typeof o === 'string' || typeof o === 'number') return { id: uid('o'), at: toMs(o), note: '' };
          return { id: String(o?.id || uid('o')), at: toMs(o?.at), note: o?.note ? String(o.note) : '', lesson: o?.lesson ? String(o.lesson) : '' };
        })
        .filter((o) => Number.isFinite(o.at));
      if (!occ.length) {
        const fb = toMs(e.lastOccurredAt ?? e.timestamp ?? Date.now());
        occ = [{ id: uid('o'), at: Number.isFinite(fb) ? fb : Date.now(), note: '' }];
      }
      occ.sort((a, b) => a.at - b.at);
      const base = {
        id: String(e.id || uid(e.type)),
        domainId: String(e.domainId),
        type: e.type,
        occurrences: occ,
        fixed: !!e.fixed,
        fixedAt: e.fixedAt ? toMs(e.fixedAt) : null,
        createdAt: e.createdAt ? toMs(e.createdAt) : occ[0].at,
      };
      if (e.type === 'well') {
        occ.forEach((o) => { delete o.lesson; });
        base.text = String(e.text || '').trim() || 'Untitled';
      } else {
        base.mistake = String(e.mistake || '').trim() || 'Untitled mistake';
        // Older data had one lesson per mistake: copy it onto every time that has none.
        const legacyLesson = String(e.lesson || '').trim();
        occ.forEach((o) => { if (!o.lesson) o.lesson = legacyLesson; });
      }
      return base;
    });

  const activeDomainId = ids.has(String(s.activeDomainId)) ? String(s.activeDomainId) : domains[0]?.id ?? null;
  return { version: 1, activeDomainId, domains, entries };
}

export const lastAt = (e) => e.occurrences[e.occurrences.length - 1].at;
export const countOf = (e) => e.occurrences.length;
export const titleOf = (e) => (e.type === 'well' ? e.text : e.mistake);
export const latestLessonOf = (e) => [...e.occurrences].reverse().find((o) => o.lesson)?.lesson || '';
export const byRepeats = (a, b) => countOf(b) - countOf(a) || lastAt(b) - lastAt(a);

export const activeDomain = (s) => s.domains.find((d) => d.id === s.activeDomainId) || s.domains[0] || null;
export function entriesFor(s, type, domainId = activeDomain(s)?.id) {
  return domainId ? s.entries.filter((e) => e.domainId === domainId && e.type === type) : [];
}

const sameDay = (a, b) => {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};
const ymd = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function formatDateLabel(ms, now = new Date()) {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const d = new Date(ms);
  const short = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
  if (sameDay(ms, now)) return `TODAY — ${short}`;
  if (sameDay(ms, yesterday)) return `YESTERDAY — ${short}`;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
}

export function formatCompact(ms, now = new Date()) {
  if (sameDay(ms, now)) return 'Today';
  if (sameDay(ms, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday';
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', d.getFullYear() === now.getFullYear()
    ? { month: 'short', day: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' });
}

// Timeline: grouped by the day each entry last happened, newest first.
export function groupByLastDate(items) {
  const groups = [];
  const map = new Map();
  [...items].sort((a, b) => lastAt(b) - lastAt(a)).forEach((item) => {
    const key = ymd(lastAt(item));
    if (!map.has(key)) {
      const g = { key, at: lastAt(item), items: [] };
      map.set(key, g);
      groups.push(g);
    }
    map.get(key).items.push(item);
  });
  return groups;
}

// ---------- similar-entry matching ("Already logged? Tap to log a repeat") ----------
const STOP = new Set("the and for with was were that this then than from into onto over under again just very too not but had has have did does doing done get got out off its it's our your my his her their when what why how all any some one two".split(' '));
export function tokens(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
}
export function similarity(typed, existing) {
  const A = [...new Set(tokens(typed))];
  const B = new Set(tokens(existing));
  if (!A.length || !B.size) return 0;
  let hit = 0;
  A.forEach((w) => {
    if (B.has(w)) { hit += 1; return; }
    for (const x of B) {
      if (w.length >= 4 && x.length >= 4 && x.startsWith(w.slice(0, 4))) { hit += 0.7; break; }
    }
  });
  return hit / A.length;
}
export function findSimilar(entries, text) {
  const t = text.trim();
  if (t.length < 6 || tokens(t).length < 1) return [];
  return entries
    .map((e) => ({ e, score: similarity(t, titleOf(e)) }))
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score || countOf(b.e) - countOf(a.e))
    .slice(0, 3)
    .map((x) => x.e);
}

// ---------- pure mutations (return new state) ----------
const mapEntry = (s, id, fn) => ({ ...s, entries: s.entries.map((e) => (e.id === id ? fn(e) : e)) });

export function addEntry(s, { type, title, at, note, lesson }) {
  const occ = { id: uid('o'), at, note: note || '' };
  if (type === 'lesson') occ.lesson = lesson || '';
  const entry = {
    id: uid(type === 'well' ? 'well' : 'les'),
    domainId: s.activeDomainId,
    type,
    ...(type === 'well' ? { text: title } : { mistake: title }),
    occurrences: [occ],
    fixed: false,
    fixedAt: null,
    createdAt: Date.now(),
  };
  return { ...s, entries: [entry, ...s.entries] };
}

// Logging a repeat re-opens a mistake that was marked fixed.
export function addOccurrence(s, entryId, { at, note, lesson }) {
  let reopened = false;
  const next = mapEntry(s, entryId, (e) => {
    const occ = { id: uid('o'), at, note: note || '' };
    if (e.type === 'lesson') occ.lesson = lesson || '';
    reopened = e.type === 'lesson' && e.fixed;
    return {
      ...e,
      occurrences: [...e.occurrences, occ].sort((a, b) => a.at - b.at),
      ...(reopened ? { fixed: false, fixedAt: null } : {}),
    };
  });
  return { state: next, reopened };
}

export function updateOccurrence(s, entryId, occId, fields) {
  return mapEntry(s, entryId, (e) => ({
    ...e,
    occurrences: e.occurrences.map((o) => {
      if (o.id !== occId) return o;
      // keep the original time of day when only the text changed
      const at = fields.at != null && sameDay(o.at, fields.at) ? o.at : fields.at ?? o.at;
      return { ...o, ...fields, at };
    }).sort((a, b) => a.at - b.at),
  }));
}

export function deleteOccurrence(s, entryId, occId) {
  return mapEntry(s, entryId, (e) => (e.occurrences.length <= 1 ? e : { ...e, occurrences: e.occurrences.filter((o) => o.id !== occId) }));
}

export const deleteEntry = (s, id) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) });
export const setFixed = (s, id, fixed) => mapEntry(s, id, (e) => ({ ...e, fixed, fixedAt: fixed ? Date.now() : null }));
export const renameEntry = (s, id, title) => mapEntry(s, id, (e) => (e.type === 'well' ? { ...e, text: title } : { ...e, mistake: title }));

export function sectionNameClash(s, name, exceptId = null) {
  return s.domains.some((d) => d.name.toLowerCase() === name.trim().toLowerCase() && d.id !== exceptId);
}
export function addSection(s, name, icon) {
  const d = { id: uid('dom'), name: name.trim().slice(0, SECTION_NAME_MAX), icon: icon.trim() || '📌' };
  return { ...s, domains: [...s.domains, d], activeDomainId: d.id };
}
export function editSection(s, id, name, icon) {
  return { ...s, domains: s.domains.map((d) => (d.id === id ? { ...d, name: name.trim().slice(0, SECTION_NAME_MAX), icon: icon.trim() || '📌' } : d)) };
}
export function deleteSection(s, id) {
  const domains = s.domains.filter((d) => d.id !== id);
  return { ...s, domains, entries: s.entries.filter((e) => e.domainId !== id), activeDomainId: domains[0]?.id ?? null };
}
export function reorderSections(s, ids) {
  return { ...s, domains: ids.map((id) => s.domains.find((d) => d.id === id)).filter(Boolean) };
}

// ---------- summary ----------
export function summaryFor(s) {
  const wells = entriesFor(s, 'well').sort(byRepeats);
  const mistakes = entriesFor(s, 'lesson');
  return {
    wells,
    open: mistakes.filter((m) => !m.fixed).sort(byRepeats),
    fixed: mistakes.filter((m) => m.fixed).sort((a, b) => (b.fixedAt || 0) - (a.fixedAt || 0)),
    totalMistakes: mistakes.length,
  };
}

// Home glance: the most-repeated open mistake's latest lesson, across all sections.
export function glanceLesson(s) {
  const open = s.entries.filter((e) => e.type === 'lesson' && !e.fixed && latestLessonOf(e)).sort(byRepeats);
  const top = open[0];
  if (!top) return null;
  const d = s.domains.find((x) => x.id === top.domainId);
  return { lesson: latestLessonOf(top), mistake: top.mistake, count: countOf(top), section: d ? `${d.icon} ${d.name}` : '' };
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
