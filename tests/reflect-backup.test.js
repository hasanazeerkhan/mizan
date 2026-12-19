import { describe, it, expect } from 'vitest';
import {
  normalizeReflect, findSimilar, groupByLastDate, summaryFor, glanceLesson, addEntry, addOccurrence, updateOccurrence,
  deleteOccurrence, setFixed, deleteSection, reorderSections, sectionNameClash, addSection, countOf, latestLessonOf,
} from '../src/apps/reflect/logic.js';
import { buildBackup, parseBackup, isAutoBackupDue, backupFileName, backupsToPrune } from '../src/core/backup.js';
import { DEFAULTS } from '../src/core/store.js';

const day = (d, h = 10) => new Date(`2026-11-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00`).getTime();

// Shaped exactly like a Second Look export
const secondLookBackup = {
  app: 'second-look', version: 1, exportedAt: '2026-11-26T10:00:00.000Z',
  data: {
    version: 1, activeDomainId: 'dom_c',
    domains: [{ id: 'dom_c', name: 'Cricket', icon: '🏏' }, { id: 'dom_w', name: 'Work', icon: '💼' }],
    entries: [
      { id: 'les_1', domainId: 'dom_c', type: 'lesson', mistake: 'Got out playing across the line', fixed: false, fixedAt: null, createdAt: day(1),
        occurrences: [{ id: 'o1', at: day(1), note: 'rushed', lesson: 'Play straight' }, { id: 'o2', at: day(20), note: 'tired', lesson: 'Take a single' }] },
      { id: 'well_1', domainId: 'dom_c', type: 'well', text: 'Rotated strike well', fixed: false, fixedAt: null, createdAt: day(5),
        occurrences: [{ id: 'o3', at: day(5), note: 'looked for gaps' }] },
      { id: 'les_2', domainId: 'dom_w', type: 'lesson', mistake: 'Meeting ran over', fixed: true, fixedAt: day(22), createdAt: day(3),
        occurrences: [{ id: 'o4', at: day(3), note: '', lesson: 'Send agenda first' }] },
      { id: 'orphan', domainId: 'gone', type: 'well', text: 'x', occurrences: [] },
    ],
    meta: { lastAutoBackupAt: null },
  },
};

describe('Reflect: Second Look data', () => {
  it('imports a Second Look backup unchanged (minus orphans)', () => {
    const s = normalizeReflect(secondLookBackup);
    expect(s.domains.map((d) => d.name)).toEqual(['Cricket', 'Work']);
    expect(s.entries).toHaveLength(3);
    expect(s.activeDomainId).toBe('dom_c');
    expect(countOf(s.entries[0])).toBe(2);
  });
  it('upgrades old Fieldnotes data (one lesson per mistake, timestamp strings)', () => {
    const s = normalizeReflect({
      domains: [{ id: 'd', name: 'Cricket' }],
      entries: [{ id: 'e', domainId: 'd', type: 'lesson', mistake: 'Dropped catch', lesson: 'Watch the ball', occurrences: ['2026-11-01T10:00:00Z', '2026-11-03T10:00:00Z'] }],
    });
    expect(s.domains[0].icon).toBe('📌');
    expect(s.entries[0].occurrences.every((o) => o.lesson === 'Watch the ball')).toBe(true);
  });
  it('rejects junk', () => {
    expect(normalizeReflect({ hello: 1 })).toBeNull();
    expect(normalizeReflect(null)).toBeNull();
  });
});

describe('Reflect: behaviour', () => {
  const base = normalizeReflect(secondLookBackup);

  it('suggests an existing entry while typing a similar one', () => {
    const cricket = base.entries.filter((e) => e.domainId === 'dom_c' && e.type === 'lesson');
    expect(findSimilar(cricket, 'got out across the line again')[0].id).toBe('les_1');
    expect(findSimilar(cricket, 'short')).toEqual([]);
  });
  it('groups the feed by the day each entry last happened', () => {
    const g = groupByLastDate(base.entries.filter((e) => e.domainId === 'dom_c'));
    expect(g.map((x) => x.items[0].id)).toEqual(['les_1', 'well_1']);
  });
  it('logging a repeat of a fixed mistake re-opens it', () => {
    const { state, reopened } = addOccurrence(base, 'les_2', { at: day(25), note: 'again', lesson: 'Timebox' });
    expect(reopened).toBe(true);
    const e = state.entries.find((x) => x.id === 'les_2');
    expect(e.fixed).toBe(false);
    expect(countOf(e)).toBe(2);
    expect(latestLessonOf(e)).toBe('Timebox');
  });
  it('edits and removes single times; never removes the last one', () => {
    let s = updateOccurrence(base, 'les_1', 'o1', { note: 'panicked', lesson: 'Breathe', at: day(1, 18) });
    const o1 = s.entries[0].occurrences.find((o) => o.id === 'o1');
    expect(o1.note).toBe('panicked');
    expect(o1.at).toBe(day(1)); // same day → original time kept
    s = deleteOccurrence(s, 'les_1', 'o2');
    expect(countOf(s.entries[0])).toBe(1);
    s = deleteOccurrence(s, 'les_1', 'o1');
    expect(countOf(s.entries[0])).toBe(1);
  });
  it('summary: open mistakes by repeats, wins, fixed list', () => {
    const s = summaryFor(setFixed(base, 'les_1', false));
    expect(s.open.map((e) => e.id)).toEqual(['les_1']);
    expect(s.wells.map((e) => e.id)).toEqual(['well_1']);
    const work = summaryFor({ ...base, activeDomainId: 'dom_w' });
    expect(work.fixed.map((e) => e.id)).toEqual(['les_2']);
    expect(work.open).toEqual([]);
  });
  it('home glance shows the most repeated open mistake and its latest lesson', () => {
    expect(glanceLesson(base)).toMatchObject({ lesson: 'Take a single', count: 2, section: '🏏 Cricket' });
  });
  it('new entries land in the active section, newest first', () => {
    const s = addEntry(base, { type: 'well', title: 'Good footwork', at: day(26), note: '' });
    expect(s.entries[0]).toMatchObject({ domainId: 'dom_c', text: 'Good footwork' });
  });
  it('sections: unique names, delete removes entries, reorder', () => {
    expect(sectionNameClash(base, ' cricket ')).toBe(true);
    expect(sectionNameClash(base, 'Cricket', 'dom_c')).toBe(false);
    const added = addSection(base, 'Fitness', '🏋️');
    expect(added.activeDomainId).toBe(added.domains[2].id);
    const del = deleteSection(base, 'dom_c');
    expect(del.entries.every((e) => e.domainId !== 'dom_c')).toBe(true);
    expect(del.activeDomainId).toBe('dom_w');
    expect(reorderSections(base, ['dom_w', 'dom_c']).domains[0].id).toBe('dom_w');
  });
});

describe('backup', () => {
  const store = { reflect: normalizeReflect(secondLookBackup), blood: DEFAULTS.blood, holdwise: DEFAULTS.holdwise, wfo: DEFAULTS.wfo };
  const get = (k) => store[k];

  it('round-trips every app through one JSON file', () => {
    const parsed = parseBackup(JSON.stringify(buildBackup(get, new Date('2026-11-26T10:00:00Z'))));
    expect(parsed.ok).toBe(true);
    expect(parsed.partial).toBe(false);
    expect(parsed.apps).toEqual(store);
  });
  it('a Second Look backup imports into Reflect only', () => {
    const parsed = parseBackup(JSON.stringify(secondLookBackup));
    expect(parsed).toMatchObject({ ok: true, partial: true, source: 'second-look' });
    expect(Object.keys(parsed.apps)).toEqual(['reflect']);
    expect(parsed.apps.reflect.entries).toHaveLength(3);
  });
  it('rejects files that are neither', () => {
    expect(parseBackup('not json').ok).toBe(false);
    expect(parseBackup('{"hello":1}').error).toMatch(/not an Assist or Second Look/);
    expect(parseBackup({ format: 'assist-backup', version: 99, apps: {} }).error).toMatch(/newer/);
    expect(parseBackup({ format: 'assist-backup', version: 1, apps: { blood: [] } }).error).toMatch(/damaged/);
  });
  it('auto backup is due weekly and keeps 4', () => {
    const now = new Date('2026-11-26T10:00:00Z');
    expect(isAutoBackupDue(null, now)).toBe(true);
    expect(isAutoBackupDue('2026-11-20T10:00:00Z', now)).toBe(false);
    expect(isAutoBackupDue('2026-11-19T10:00:00Z', now)).toBe(true);
    const names = ['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29'].map((d) => `assist-backup-${d}.json`);
    expect(backupsToPrune([...names, 'other.txt'])).toEqual(['assist-backup-2026-10-01.json']);
    expect(backupFileName(new Date(2026, 10, 26))).toBe('assist-backup-2026-11-26.json');
  });
});
