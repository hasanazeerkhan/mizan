import { describe, it, expect } from 'vitest';
import { saveMoment, deleteMoment, momentNotifications, nextMoment } from '../src/core/miniTimeline.js';
import { notesToTimeline, sonUpcoming, sonNotifications, setChild, markPastGiven, TIMELINE_ID_BASE } from '../src/apps/son/logic.js';
import { wifeUpcoming } from '../src/apps/wife/logic.js';
import { DEFAULTS } from '../src/core/store.js';

describe('personal timeline', () => {
  it('saves emoji + text + date, edits and deletes', () => {
    let list = saveMoment([], { emoji: '⭐', text: ' First smile ', date: '2026-09-20', once: true });
    expect(list[0]).toMatchObject({ emoji: '⭐', text: 'First smile', date: '2026-09-20', once: true, remind: false });
    list = saveMoment(list, { ...list[0], text: 'First real smile' });
    expect(list).toHaveLength(1);
    expect(list[0].text).toBe('First real smile');
    expect(deleteMoment(list, list[0].id)).toEqual([]);
  });
  it('one-time memories never come up again; yearly ones do', () => {
    const list = [
      ...saveMoment([], { emoji: '⭐', text: 'First smile', date: '2026-09-20', once: true }),
      ...saveMoment([], { emoji: '💍', text: 'Our marriage', date: '2020-12-01', once: false, remind: true }),
    ];
    expect(nextMoment(list, '2026-11-27')).toMatchObject({ on: '2026-12-01', years: 6, daysLeft: 4 });
    const n = momentNotifications(list, 'Khadeeja', 100, '2026-11-27');
    expect(n.map((x) => x.title)).toEqual(['Khadeeja: 💍 Our marriage tomorrow', 'Khadeeja: 💍 Our marriage today']);
    expect(n[1]).toMatchObject({ id: 101, body: '6 years today' });
    expect(n[1].at).toEqual(new Date(2026, 11, 1, 9));
  });
});

describe('in Abdul Ahad and Khadeeja', () => {
  it('both start with an empty timeline', () => {
    expect(DEFAULTS.son.timeline).toEqual([]);
    expect(DEFAULTS.wife.timeline).toEqual([]);
  });
  it('old notes move onto his timeline', () => {
    const s = notesToTimeline({ notes: [{ id: 'n1', kind: 'said', text: 'Baba', date: '2027-08-01' }], timeline: [] });
    expect(s.notes).toEqual([]);
    expect(s.timeline[0]).toMatchObject({ id: 'n1', emoji: '💬', text: 'Baba', date: '2027-08-01', once: true });
  });
  it('his reminders include bell entries; home lists his timeline dates', () => {
    let s = markPastGiven(setChild({ child: null, vaccines: [], timeline: [] }, 'Abdul Ahad', '2026-08-12'), '2026-11-27');
    s = { ...s, timeline: saveMoment([], { emoji: '🎂', text: 'Half birthday party', date: '2026-12-01', once: true, remind: true }) };
    expect(sonNotifications(s, '2026-11-27').some((n) => n.id === TIMELINE_ID_BASE + 1)).toBe(true);
    expect(sonUpcoming(s, '2026-11-27')).toContainEqual(expect.objectContaining({ date: '2026-12-01', title: 'Half birthday party', subtitle: 'In 4 days' }));
  });
  it('her yearly date is coming up on home', () => {
    const w = { ...DEFAULTS.wife, timeline: saveMoment([], { emoji: '🎂', text: 'Her birthday', date: '1998-11-30', once: false }) };
    expect(wifeUpcoming(w, '2026-11-27')[0]).toMatchObject({ date: '2026-11-30', title: 'Her birthday' });
  });
});
