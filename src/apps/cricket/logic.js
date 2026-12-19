// Cricket: my batting innings. Pure functions only.
// innings = { id, date, ground, overs (text), status: 'out' | 'notOut' | 'dnb',
//   runs, balls, fours, sixes (null when dnb), dismissal (fixed key or null),
//   caughtAt (position or null, only when caught), result: 'won' | 'lost' | 'tie' | 'nr' | '',
//   reflect, createdAt }
import { todayISO, formatDate } from '../../core/dates.js';

export const RESULTS = { won: 'Won', lost: 'Lost', tie: 'Tie', nr: 'NR' };
// Short chip text on the list.
export const RESULT_CHIP = { won: 'Won', lost: 'Lost', tie: 'Tie', nr: 'NR' };
export const STATUSES = { out: 'Out', notOut: 'Not out', dnb: 'DNB' };
export const DISMISSALS = { caught: 'Caught', bowled: 'Bowled', runOut: 'Run out', stumped: 'Stumped', hitWicket: 'Hit wicket' };
export const POSITIONS = [
  'Keeper', 'Slip', 'Bowler', 'Point', 'Cover', 'Mid off', 'Mid on', 'Mid-wicket', 'Long off', 'Long on',
  'Deep mid-wicket', 'Deep square', 'Fine leg', 'Third man', 'Deep cover',
];

const num = (v) => Math.max(0, Math.floor(Number(v) || 0));
const squash = (s) => s.toLowerCase().replace(/[^a-z]/g, '');

// A fielding position mentioned in free text ("caught at long-on" -> "Long on"); longest name wins.
export function findPosition(text) {
  const t = squash(text || '');
  if (!t) return null;
  if (/keeper|wk|wicketkeeper/.test(t)) return 'Keeper';
  return [...POSITIONS].sort((a, b) => b.length - a.length).find((p) => t.includes(squash(p))) || null;
}

// Old free-text dismissal -> fixed key (+ position for catches).
export function parseDismissal(text) {
  const t = (text || '').trim().toLowerCase();
  if (!t) return { dismissal: null, caughtAt: null, matched: false };
  if (/^(caught|c)\s*(&|and)\s*(bowled|b)\b/.test(t)) return { dismissal: 'caught', caughtAt: 'Bowler', matched: true };
  if (/^(caught|c)\b/.test(t)) return { dismissal: 'caught', caughtAt: findPosition(t.replace(/^(caught|c)\b/, '')), matched: true };
  if (/^(bowled|b)\b/.test(t)) return { dismissal: 'bowled', caughtAt: null, matched: true };
  if (/^run ?out\b/.test(t)) return { dismissal: 'runOut', caughtAt: null, matched: true };
  if (/^(stumped|st)\b/.test(t)) return { dismissal: 'stumped', caughtAt: null, matched: true };
  if (/^hit ?wicket\b/.test(t)) return { dismissal: 'hitWicket', caughtAt: null, matched: true };
  return { dismissal: null, caughtAt: null, matched: false };
}

// Accepts the current shape and the older one (notOut / dnb flags, free-text howOut,
// good / bad notes) and always returns the current shape.
export function normalizeMatch(m) {
  const status = STATUSES[m.status] ? m.status : m.dnb ? 'dnb' : m.notOut ? 'notOut' : 'out';
  let dismissal = DISMISSALS[m.dismissal] ? m.dismissal : null;
  let caughtAt = POSITIONS.includes(m.caughtAt) ? m.caughtAt : null;
  let reflect = typeof m.reflect === 'string' ? m.reflect : null;
  if (reflect == null) {
    // Migrate: keep every bit of old text somewhere.
    const notes = [];
    if (status === 'out' && !dismissal && m.howOut) {
      const p = parseDismissal(m.howOut);
      dismissal = p.dismissal;
      caughtAt = caughtAt || p.caughtAt;
      // Keep the old text unless it said nothing beyond the mode and the position.
      let rest = ` ${m.howOut.toLowerCase()} `.replace(/^\s*(caught|c)\s*(&|and)\s*(bowled|b)\b/, ' ')
        .replace(/^\s*(caught|bowled|run ?out|stumped|hit ?wicket|c|b|st)\b/, ' ');
      if (p.caughtAt) rest = rest.replace(new RegExp(p.caughtAt.replace('-', '[- ]?'), 'i'), ' ');
      rest = rest.replace(/\b(at|by|in|the|on|off)\b/g, ' ').replace(/[^a-z]/g, '');
      if (!p.matched || rest.length > 2) notes.push(`Out: ${m.howOut.trim()}`);
    }
    if (m.good) notes.push(`Did well: ${m.good.trim()}`);
    if (m.bad) notes.push(`Mistakes: ${m.bad.trim()}`);
    reflect = notes.join('\n');
  }
  const batted = status !== 'dnb';
  if (status !== 'out') dismissal = null;
  if (dismissal !== 'caught') caughtAt = null;
  const overs = m.overs == null || m.overs === 0 || m.overs === '0' ? '' : String(m.overs).trim();
  return {
    id: m.id,
    date: m.date,
    ground: (m.ground || '').trim(),
    overs,
    status,
    runs: batted ? num(m.runs) : null,
    balls: batted ? num(m.balls) : null,
    fours: batted ? num(m.fours) : null,
    sixes: batted ? num(m.sixes) : null,
    dismissal,
    caughtAt,
    result: RESULTS[m.result] ? m.result : '',
    reflect: reflect.trim(),
    createdAt: m.createdAt || 0,
  };
}

export const batted = (m) => m.status !== 'dnb';

// Strike rate = runs per 100 balls.
export const strikeRate = (runs, balls) => (balls > 0 ? (runs * 100) / balls : 0);
export const fmtSR = (sr) => sr.toFixed(2);
export const fmtAvg = (avg) => (avg == null ? '—' : avg.toFixed(2));
export const oversLabel = (o) => (!o ? '' : /^\d+(\.\d+)?$/.test(o) ? `${o} overs` : o);

// "23*(18)" — star when not out.
export const runsLabel = (m) => (batted(m) ? `${m.runs}${m.status === 'notOut' ? '*' : ''}` : 'DNB');
export const scoreLabel = (m) => (batted(m) ? `${runsLabel(m)}(${m.balls})` : 'DNB');

// "Caught · long on", "Bowled", "Not out", "Did not bat".
export function dismissalLabel(m) {
  if (m.status === 'dnb') return 'Did not bat';
  if (m.status === 'notOut') return 'Not out';
  if (!m.dismissal) return 'Out';
  return DISMISSALS[m.dismissal] + (m.caughtAt ? ` · ${m.caughtAt.toLowerCase()}` : '');
}

export function sortMatches(matches) {
  return [...matches].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
}

// Newest year first: [{ year, matches }].
export function groupByYear(matches) {
  const years = [];
  for (const m of sortMatches(matches)) {
    const year = m.date.slice(0, 4);
    if (years[years.length - 1]?.year !== year) years.push({ year, matches: [] });
    years[years.length - 1].matches.push(m);
  }
  return years;
}

// The last n innings batted, oldest -> latest.
export function lastInnings(matches, n = 10) {
  return sortMatches(matches.filter(batted)).slice(0, n).reverse();
}

// How I get out, career-wide, most common first: [[key, count]].
export function dismissalCounts(matches) {
  const counts = new Map();
  for (const m of matches) if (m.status === 'out' && m.dismissal) counts.set(m.dismissal, (counts.get(m.dismissal) || 0) + 1);
  const order = Object.keys(DISMISSALS);
  return [...counts].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
}

export const NOT_NOTED = '';

// Same way out = same dismissal and, for catches, same position.
// A catch with no position noted isn't specific enough to count.
export const modeKey = (m) => {
  if (m.status !== 'out' || !m.dismissal) return null;
  if (m.dismissal === 'caught' && !m.caughtAt) return null;
  return `${m.dismissal}|${m.caughtAt || ''}`;
};

export const ordinal = (n) => {
  const t = n % 100;
  const suf = t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
  return `${n}${suf}`;
};

// Which time each innings was out this way, oldest first: Map match id → n.
// Only ways out that happened more than once are included.
export function modeOrdinals(matches) {
  const totals = modeCounts(matches);
  const seen = new Map();
  const out = new Map();
  const oldestFirst = [...matches].sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
  for (const m of oldestFirst) {
    const k = modeKey(m);
    if (!k || totals.get(k) < 2) continue;
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    out.set(m.id, n);
  }
  return out;
}

// How many times each way out has happened (career-wide): Map modeKey → count.
export function modeCounts(matches) {
  const counts = new Map();
  for (const m of matches) {
    const k = modeKey(m);
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  return counts;
}

// Where I was caught, most common first: [[position or NOT_NOTED, count]].
export function positionCounts(matches) {
  const counts = new Map();
  for (const m of matches) if (m.status === 'out' && m.dismissal === 'caught') counts.set(m.caughtAt || NOT_NOTED, (counts.get(m.caughtAt || NOT_NOTED) || 0) + 1);
  return [...counts].sort((a, b) => (a[0] === NOT_NOTED) - (b[0] === NOT_NOTED) || b[1] - a[1] || POSITIONS.indexOf(a[0]) - POSITIONS.indexOf(b[0]));
}

// filter = { dismissal, pos } from the How I get out chips (pos: a position, NOT_NOTED or null for any).
export function matchesFilter(m, filter) {
  if (!filter?.dismissal) return true;
  if (m.status !== 'out' || m.dismissal !== filter.dismissal) return false;
  if (filter.pos == null) return true;
  return (m.caughtAt || NOT_NOTED) === filter.pos;
}

// Best score: most runs; a not-out beats an out on the same runs.
export function bestInnings(matches) {
  let best = null;
  for (const m of matches.filter(batted)) {
    if (!best || m.runs > best.runs || (m.runs === best.runs && m.status === 'notOut' && best.status !== 'notOut')) best = m;
  }
  return best;
}

// Matches counts every game; the batting numbers only count innings I batted in.
// Average = runs ÷ times out (null if never out).
export function overall(matches) {
  const inns = matches.filter(batted);
  const t = { matches: matches.length, innings: inns.length, runs: 0, balls: 0, outs: 0, fours: 0, sixes: 0 };
  for (const m of inns) {
    t.runs += m.runs;
    t.balls += m.balls;
    t.fours += m.fours;
    t.sixes += m.sixes;
    if (m.status === 'out') t.outs += 1;
  }
  const best = bestInnings(inns);
  return {
    ...t,
    sr: strikeRate(t.runs, t.balls),
    avg: t.outs > 0 ? t.runs / t.outs : null,
    best: best ? runsLabel(best) : '—',
  };
}

// Fuller batting record for the Profile tab.
export function battingStats(matches) {
  const o = overall(matches);
  const count = (fn) => matches.filter((m) => batted(m) && fn(m)).length;
  return {
    ...o,
    notOuts: o.innings - o.outs,
    thirties: count((m) => m.runs >= 30 && m.runs < 50),
    fifties: count((m) => m.runs >= 50 && m.runs < 100),
    hundreds: count((m) => m.runs >= 100),
    ducks: count((m) => m.runs === 0 && m.status === 'out'),
  };
}

// "8 off 5 · Caught", "56* off 38 · Not out", "Did not bat".
export function glanceScore(m) {
  if (!batted(m)) return 'Did not bat';
  const how = m.status === 'notOut' ? 'Not out' : DISMISSALS[m.dismissal] || 'Out';
  return `${runsLabel(m)} off ${m.balls} · ${how}`;
}

// Home screen Cricket card (null = no matches): career stats and the last innings.
export function careerSummary(data) {
  const list = sortMatches((data?.matches || []).map(normalizeMatch));
  if (!list.length) return null;
  const o = overall(list);
  const last = list[0];
  return {
    stats: [['Matches', String(o.matches)], ['Runs', String(o.runs)], ['Average', fmtAvg(o.avg)], ['Strike rate', o.innings ? fmtSR(o.sr) : '—']],
    last: { score: batted(last) ? `${runsLabel(last)} (${last.balls})` : 'DNB', how: glanceScore(last).split(' · ')[1] || '', date: last.date },
  };
}

// Grounds used before, most used first (ties: most recent), for the quick-pick chips.
export function groundSuggestions(matches) {
  const seen = new Map();
  sortMatches(matches).forEach((m, i) => {
    const g = (m.ground || '').trim();
    if (!g) return;
    const k = g.toLowerCase();
    const cur = seen.get(k) || { name: g, n: 0, first: i };
    cur.n += 1;
    seen.set(k, cur);
  });
  return [...seen.values()].sort((a, b) => b.n - a.n || a.first - b.first).map((x) => x.name);
}

// ---------- profile ----------
export const COUNTRIES = [
  ['India', '🇮🇳'], ['Pakistan', '🇵🇰'], ['Sri Lanka', '🇱🇰'], ['Bangladesh', '🇧🇩'], ['Afghanistan', '🇦🇫'],
  ['Nepal', '🇳🇵'], ['UAE', '🇦🇪'], ['Oman', '🇴🇲'], ['Australia', '🇦🇺'], ['England', '🏴󠁧󠁢󠁥󠁮󠁧󠁿'],
  ['New Zealand', '🇳🇿'], ['South Africa', '🇿🇦'], ['West Indies', '🏏'], ['Ireland', '🇮🇪'], ['Scotland', '🏴󠁧󠁢󠁳󠁣󠁴󠁿'],
  ['Zimbabwe', '🇿🇼'], ['Netherlands', '🇳🇱'], ['USA', '🇺🇸'], ['Canada', '🇨🇦'],
];
export const flagFor = (country) => (COUNTRIES.find(([c]) => c === country) || [null, '🏏'])[1];

export const ROLES = ['Batsman', 'WK-Batsman', 'Batting Allrounder', 'Bowling Allrounder', 'Bowler'];
export const BATTING = ['Right Handed Bat', 'Left Handed Bat'];
export const BOWLING = [
  "Doesn't bowl", 'Right-arm fast', 'Right-arm medium', 'Right-arm off break', 'Right-arm leg break',
  'Left-arm fast', 'Left-arm medium', 'Left-arm orthodox', 'Left-arm wrist spin',
];

export const DEFAULT_PROFILE = {
  name: 'Hasan', country: 'India', dob: '', birthPlace: '', role: '', batting: '', bowling: '', team: '', photo: '',
};

// Whole years from dob to today.
export function ageOn(dob, today = todayISO()) {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

// ---------- import ----------
// Add imported matches (e.g. from a CricHeroes export). Skips ones already here: same id,
// or same date + runs + balls (a match logged by hand).
export function mergeImport(existing, incoming) {
  const list = Array.isArray(incoming) ? incoming : incoming?.matches;
  if (!Array.isArray(list)) throw new Error('No matches found in that file');
  const ids = new Set(existing.map((m) => m.id));
  const sig = (m) => `${m.date}|${m.runs}|${m.balls}`;
  const sigs = new Set(existing.filter(batted).map(sig));
  const added = [];
  let skipped = 0;
  for (const raw of list) {
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date || '')) { skipped += 1; continue; }
    const m = normalizeMatch({ ...raw, id: raw.id || `imp-${raw.date}-${added.length}` });
    if (ids.has(m.id) || (batted(m) && sigs.has(sig(m)))) { skipped += 1; continue; }
    ids.add(m.id);
    if (batted(m)) sigs.add(sig(m));
    added.push(m);
  }
  return { matches: [...existing, ...added], added: added.length, skipped };
}

export const CRICKET_FILE = 'assist-cricket';

// Everything in the Cricket app (innings, profile, seed marker) as one file.
export function buildCricketFile(data, now = new Date()) {
  return { format: CRICKET_FILE, version: 1, exportedAt: now.toISOString(), cricket: data };
}

// What an imported file means:
//  - a Cricket export or a full Assist backup -> { kind: 'replace', data } (replaces Cricket only)
//  - a list of matches (e.g. from CricHeroes)  -> { kind: 'merge', list }
export function readCricketFile(json) {
  const cricket = json?.format === CRICKET_FILE ? json.cricket : json?.format === 'assist-backup' ? json.apps?.cricket : null;
  if (cricket) {
    if (!Array.isArray(cricket.matches)) throw new Error('No Cricket data in that file');
    return { kind: 'replace', data: { ...cricket, matches: cricket.matches.map(normalizeMatch) } };
  }
  if (json?.format === 'assist-backup') throw new Error('That backup has no Cricket data');
  const list = Array.isArray(json) ? json : json?.matches;
  if (!Array.isArray(list)) throw new Error('No matches found in that file');
  return { kind: 'merge', list };
}

// Load the bundled CricHeroes history. First time: it replaces everything (the hand-typed
// matches were only tests). Later versions: refresh the CricHeroes matches ("ch-" ids),
// keep my reflections and catch positions on them, and keep matches I added myself.
export function applySeed(existing, bundle, firstTime) {
  const mineById = new Map(existing.map((m) => { const n = normalizeMatch(m); return [n.id, n]; }));
  const fresh = mergeImport([], bundle).matches.map((m) => {
    const old = mineById.get(m.id);
    if (!old) return m;
    return { ...m, reflect: old.reflect, caughtAt: m.dismissal === 'caught' ? old.caughtAt || m.caughtAt : null };
  });
  const mine = firstTime ? [] : [...mineById.values()].filter((m) => !String(m.id).startsWith('ch-'));
  return [...fresh, ...mine];
}
