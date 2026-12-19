import { describe, it, expect } from 'vitest';
import { modeCounts, modeKey, modeOrdinals, ordinal,
  normalizeMatch, strikeRate, fmtSR, scoreLabel, runsLabel, dismissalLabel, oversLabel, groupByYear, lastInnings,
  dismissalCounts, overall, battingStats, bestInnings, careerSummary, groundSuggestions, ageOn, flagFor, mergeImport,
  applySeed, buildCricketFile, readCricketFile, parseDismissal, findPosition, positionCounts, matchesFilter, NOT_NOTED,
} from '../src/apps/cricket/logic.js';

const m = (date, runs, balls, extra = {}) =>
  normalizeMatch({ id: date + runs, date, runs, balls, fours: 0, sixes: 0, overs: '10', status: 'out', reflect: '', ...extra });
const dnb = (date, extra = {}) => normalizeMatch({ id: 'd' + date, date, status: 'dnb', reflect: '', ...extra });

describe('strike rate and labels', () => {
  it('runs per 100 balls', () => {
    expect(fmtSR(strikeRate(7, 45))).toBe('15.56');
    expect(strikeRate(0, 0)).toBe(0);
  });
  it('score, not out star, DNB', () => {
    expect(scoreLabel(m('2026-11-28', 7, 45))).toBe('7(45)');
    expect(runsLabel(m('2026-11-28', 34, 21, { status: 'notOut' }))).toBe('34*');
    expect(scoreLabel(dnb('2026-11-28'))).toBe('DNB');
  });
  it('dismissal line', () => {
    expect(dismissalLabel(m('2026-11-28', 8, 5, { dismissal: 'caught', caughtAt: 'Long on' }))).toBe('Caught · long on');
    expect(dismissalLabel(m('2026-11-28', 8, 5, { dismissal: 'bowled' }))).toBe('Bowled');
    expect(dismissalLabel(m('2026-11-28', 8, 5, { status: 'notOut' }))).toBe('Not out');
    expect(dismissalLabel(dnb('2026-11-28'))).toBe('Did not bat');
  });
  it('overs label', () => {
    expect(oversLabel('20')).toBe('20 overs');
    expect(oversLabel('')).toBe('');
    expect(oversLabel('T10')).toBe('T10');
  });
});

describe('normalizeMatch', () => {
  it('keeps only fixed dismissals and positions; caughtAt only for catches', () => {
    expect(m('2026-11-01', 1, 1, { dismissal: 'lbw' }).dismissal).toBeNull();
    expect(m('2026-11-01', 1, 1, { dismissal: 'bowled', caughtAt: 'Slip' }).caughtAt).toBeNull();
    expect(m('2026-11-01', 1, 1, { dismissal: 'caught', caughtAt: 'Gully' }).caughtAt).toBeNull();
    expect(m('2026-11-01', 1, 1, { status: 'notOut', dismissal: 'caught' }).dismissal).toBeNull();
  });
  it('DNB has no batting numbers', () => {
    expect(dnb('2026-11-01', { runs: 9 })).toMatchObject({ runs: null, balls: null, fours: null, sixes: null, dismissal: null });
  });
  it('keeps overs as text', () => {
    expect(m('2026-11-01', 1, 1, { overs: 20 }).overs).toBe('20');
    expect(m('2026-11-01', 1, 1, { overs: 0 }).overs).toBe('');
  });
});

describe('migration from the old shape', () => {
  const old = (extra) => normalizeMatch({ id: 'o', date: '2026-11-01', runs: 8, balls: 5, fours: 1, sixes: 0, overs: 20, ...extra });
  it('flags become status', () => {
    expect(old({ notOut: true }).status).toBe('notOut');
    expect(old({ dnb: true }).status).toBe('dnb');
    expect(old({}).status).toBe('out');
  });
  it('maps free-text dismissals', () => {
    expect(old({ howOut: 'Caught' })).toMatchObject({ dismissal: 'caught', caughtAt: null, reflect: '' });
    expect(old({ howOut: 'Caught & bowled' })).toMatchObject({ dismissal: 'caught', caughtAt: 'Bowler', reflect: '' });
    expect(old({ howOut: 'Caught at long on' })).toMatchObject({ dismissal: 'caught', caughtAt: 'Long on', reflect: '' });
    expect(old({ howOut: 'Run out' })).toMatchObject({ dismissal: 'runOut', reflect: '' });
    expect(old({ howOut: 'Bowled' }).dismissal).toBe('bowled');
    expect(old({ howOut: 'Stumped' }).dismissal).toBe('stumped');
  });
  it('unmatched or extra text moves into reflect', () => {
    expect(old({ howOut: 'LBW' })).toMatchObject({ dismissal: null, reflect: 'Out: LBW' });
    const r = old({ howOut: 'Caught at long-on, went for the slog' });
    expect(r).toMatchObject({ dismissal: 'caught', caughtAt: 'Long on' });
    expect(r.reflect).toBe('Out: Caught at long-on, went for the slog');
  });
  it('did well / mistakes join into reflect', () => {
    expect(old({ howOut: 'Bowled', good: 'Good start', bad: 'Played across the line' }).reflect)
      .toBe('Did well: Good start\nMistakes: Played across the line');
  });
  it('is stable once migrated', () => {
    const once = old({ howOut: 'LBW', good: 'x' });
    expect(normalizeMatch(once)).toEqual(once);
  });
  it('parses positions', () => {
    expect(findPosition('deep mid wicket')).toBe('Deep mid-wicket');
    expect(findPosition('mid-wicket')).toBe('Mid-wicket');
    expect(findPosition('by the keeper')).toBe('Keeper');
    expect(parseDismissal('c & b Ramesh')).toMatchObject({ dismissal: 'caught', caughtAt: 'Bowler' });
  });
});

describe('list helpers', () => {
  it('groups by year, newest first', () => {
    const y = groupByYear([m('2024-06-01', 1, 1), m('2026-11-01', 2, 2), m('2026-02-01', 3, 3)]);
    expect(y.map((x) => x.year)).toEqual(['2026', '2024']);
    expect(y[0].matches.map((x) => x.date)).toEqual(['2026-11-01', '2026-02-01']);
  });
  it('last innings: batted only, oldest -> latest', () => {
    const list = [m('2026-11-03', 3, 3), dnb('2026-11-02'), m('2026-11-01', 1, 1), m('2026-10-01', 9, 9)];
    expect(lastInnings(list, 2).map((x) => x.runs)).toEqual([1, 3]);
  });
  it('dismissal counts, most common first', () => {
    const c = dismissalCounts([
      m('2026-11-01', 1, 1, { dismissal: 'bowled' }), m('2026-11-02', 1, 1, { dismissal: 'caught' }),
      m('2026-11-03', 1, 1, { dismissal: 'caught' }), m('2026-11-04', 1, 1, { status: 'notOut' }), dnb('2026-11-05'),
    ]);
    expect(c).toEqual([['caught', 2], ['bowled', 1]]);
  });
  it('ground chips: most used first', () => {
    expect(groundSuggestions([m('2026-11-01', 1, 1, { ground: 'A' }), m('2026-11-02', 1, 1, { ground: 'B' }), m('2026-11-03', 1, 1, { ground: 'a' })]))
      .toEqual(['a', 'B']);
  });
});

describe('stats', () => {
  it('average = runs ÷ dismissals; matches counts DNB, innings does not', () => {
    const o = overall([m('2026-11-01', 30, 20), m('2026-11-02', 10, 10, { status: 'notOut' }), m('2026-11-03', 20, 30), dnb('2026-11-04')]);
    expect(o).toMatchObject({ matches: 4, innings: 3, runs: 60, outs: 2, avg: 30, sr: 100 });
  });
  it('no average when never out', () => {
    expect(overall([m('2026-11-01', 5, 5, { status: 'notOut' })]).avg).toBeNull();
  });
  it('best prefers not-out on equal runs', () => {
    expect(bestInnings([m('2026-11-01', 40, 30), m('2026-11-02', 40, 35, { status: 'notOut' })]).status).toBe('notOut');
  });
  it('milestones, ducks, not-outs', () => {
    const s = battingStats([
      m('2026-11-01', 0, 3), m('2026-11-02', 0, 2, { status: 'notOut' }), m('2026-11-03', 35, 30),
      m('2026-11-04', 49, 40, { status: 'notOut' }), m('2026-11-05', 50, 40), m('2026-11-06', 101, 70), dnb('2026-11-07'),
    ]);
    expect(s).toMatchObject({ matches: 7, innings: 6, notOuts: 2, ducks: 1, thirties: 2, fifties: 1, hundreds: 1 });
  });
  it('home card shows career stats, last innings and accepts old-shape data', () => {
    const c = careerSummary({ matches: [{ id: 1, date: '2026-11-20', runs: 10, balls: 10, fours: 1, sixes: 0 }, { id: 2, date: '2026-11-28', runs: 23, balls: 18, notOut: true, fours: 2, sixes: 1 }, { id: 4, date: '2026-11-25', status: 'dnb' }] });
    expect(c.stats).toEqual([['Matches', '3'], ['Runs', '33'], ['Average', '33.00'], ['Strike rate', '117.86']]);
    expect(c.last).toEqual({ score: '23* (18)', how: 'Not out', date: '2026-11-28' });
    expect(careerSummary({ matches: [{ id: 4, date: '2026-11-28', status: 'dnb' }] })).toMatchObject({ last: { score: 'DNB', how: '' } });
    expect(careerSummary({ matches: [] })).toBeNull();
  });
});

describe('profile', () => {
  it('age in whole years', () => {
    expect(ageOn('2001-01-21', '2026-11-28')).toBe(25);
    expect(ageOn('2001-12-01', '2026-11-28')).toBe(24);
    expect(ageOn('', '2026-11-28')).toBeNull();
  });
  it('flag for country', () => {
    expect(flagFor('India')).toBe('🇮🇳');
    expect(flagFor('Mars')).toBe('🏏');
  });
});

describe('import and seed', () => {
  it('adds new matches and skips duplicates', () => {
    const r = mergeImport([m('2026-11-22', 8, 5)], { matches: [
      { id: 'ch-1', date: '2026-11-22', runs: 8, balls: 5 },
      { id: 'ch-2', date: '2026-11-15', runs: 11, balls: 7, status: 'out', dismissal: 'bowled', result: 'lost' },
      { id: 'ch-2', date: '2026-11-15', runs: 11, balls: 7 },
      { id: 'ch-3', date: 'bad' },
    ] });
    expect(r).toMatchObject({ added: 1, skipped: 3 });
    expect(r.matches.at(-1)).toMatchObject({ id: 'ch-2', dismissal: 'bowled', result: 'lost' });
  });
  it('several DNBs on one day all import; re-import adds nothing', () => {
    const file = { matches: [{ id: 'ch-1', date: '2024-06-06', status: 'dnb' }, { id: 'ch-2', date: '2024-06-06', status: 'dnb' }] };
    const once = mergeImport([], file);
    expect(once.added).toBe(2);
    expect(mergeImport(once.matches, file).added).toBe(0);
    expect(() => mergeImport([], { foo: 1 })).toThrow();
  });
  it('seed: first time replaces; later keeps reflect, catch position and my matches', () => {
    const bundle = { matches: [{ id: 'ch-1', date: '2026-11-22', runs: 8, balls: 5, status: 'out', dismissal: 'caught' }] };
    expect(applySeed([m('2026-11-01', 3, 3)], bundle, true).map((x) => x.id)).toEqual(['ch-1']);
    const existing = [
      { id: 'ch-1', date: '2026-11-22', runs: 8, balls: 5, howOut: 'Caught at long on', good: 'Good start' },
      { id: 'mine', date: '2026-11-27', runs: 20, balls: 10 },
    ];
    const r = applySeed(existing, bundle, false);
    expect(r.map((x) => x.id)).toEqual(['ch-1', 'mine']);
    expect(r[0]).toMatchObject({ dismissal: 'caught', caughtAt: 'Long on', reflect: 'Did well: Good start' });
  });
});

describe('how-out filter', () => {
  const list = [
    m('2026-11-01', 1, 1, { dismissal: 'caught', caughtAt: 'Long on' }),
    m('2026-11-02', 1, 1, { dismissal: 'caught', caughtAt: 'Long on' }),
    m('2026-11-03', 1, 1, { dismissal: 'caught' }),
    m('2026-11-04', 1, 1, { dismissal: 'caught', caughtAt: 'Slip' }),
    m('2026-11-05', 1, 1, { dismissal: 'bowled' }),
    m('2026-11-06', 1, 1, { status: 'notOut' }),
  ];
  it('position counts, not-noted last', () => {
    expect(positionCounts(list)).toEqual([['Long on', 2], ['Slip', 1], [NOT_NOTED, 1]]);
  });
  it('filters by mode and position', () => {
    const count = (f) => list.filter((x) => matchesFilter(x, f)).length;
    expect(count({ dismissal: null, pos: null })).toBe(6);
    expect(count({ dismissal: 'caught', pos: null })).toBe(4);
    expect(count({ dismissal: 'caught', pos: 'Long on' })).toBe(2);
    expect(count({ dismissal: 'caught', pos: NOT_NOTED })).toBe(1);
    expect(count({ dismissal: 'bowled', pos: null })).toBe(1);
  });
});

describe('moving Cricket data between installs', () => {
  const data = { version: 1, seed: 'x', profile: { name: 'Hasan' }, matches: [{ id: 'ch-1', date: '2026-11-22', runs: 8, balls: 5, howOut: 'Caught', good: 'Good start' }] };
  it('a Cricket export replaces Cricket data (migrated to the current shape)', () => {
    const r = readCricketFile(JSON.parse(JSON.stringify(buildCricketFile(data))));
    expect(r.kind).toBe('replace');
    expect(r.data.seed).toBe('x');
    expect(r.data.profile.name).toBe('Hasan');
    expect(r.data.matches[0]).toMatchObject({ dismissal: 'caught', reflect: 'Did well: Good start' });
  });
  it('a full Assist backup: only its Cricket part is used', () => {
    const r = readCricketFile({ format: 'assist-backup', apps: { reflect: {}, cricket: data } });
    expect(r.kind).toBe('replace');
    expect(r.data.matches).toHaveLength(1);
    expect(() => readCricketFile({ format: 'assist-backup', apps: { reflect: {} } })).toThrow();
  });
  it('a match list merges', () => {
    expect(readCricketFile({ matches: [] }).kind).toBe('merge');
    expect(readCricketFile([]).kind).toBe('merge');
    expect(() => readCricketFile({ foo: 1 })).toThrow();
  });
});

describe('modeCounts', () => {
  it('counts the same way out (dismissal + catch position)', () => {
    const ms = [
      { status: 'out', dismissal: 'caught', caughtAt: 'Fine leg' },
      { status: 'out', dismissal: 'caught', caughtAt: 'Fine leg' },
      { status: 'out', dismissal: 'caught', caughtAt: 'Long on' },
      { status: 'out', dismissal: 'bowled', caughtAt: null },
      { status: 'notOut', dismissal: null },
    ];
    const c = modeCounts(ms);
    expect(c.get(modeKey(ms[0]))).toBe(2);
    expect(c.get(modeKey(ms[2]))).toBe(1);
    expect(c.get(modeKey(ms[3]))).toBe(1);
    expect(modeKey(ms[4])).toBe(null);
  });
});

describe('modeKey', () => {
  it('skips a catch with no position', () => {
    expect(modeKey({ status: 'out', dismissal: 'caught', caughtAt: null })).toBe(null);
  });
});

describe('modeOrdinals', () => {
  it('numbers repeats of the same way out, oldest first', () => {
    const ms = [
      { id: 'c', date: '2026-03-01', status: 'out', dismissal: 'bowled' },
      { id: 'a', date: '2026-01-01', status: 'out', dismissal: 'bowled' },
      { id: 'b', date: '2026-02-01', status: 'out', dismissal: 'runOut' },
    ];
    const o = modeOrdinals(ms);
    expect(o.get('a')).toBe(1);
    expect(o.get('c')).toBe(2);
    expect(o.has('b')).toBe(false);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});
