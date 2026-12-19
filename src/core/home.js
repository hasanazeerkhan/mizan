// Home screen helpers (pure). Each app in the registry can offer:
//   attention(data, today) → [{ id, severity: 'critical' | 'soon', title, subtitle, actionLabel }]
//   upcoming(data, today)  → [{ id, date: 'YYYY-MM-DD', title, subtitle }]
// The home screen adds `app` (the app id) so the row can open it.
import { todayISO, daysBetween, formatDate } from './dates.js';
import { monthStats, bookingSummary } from '../apps/wfo/logic.js';
import { sonAttention, sonUpcoming, ageLabel } from '../apps/son/logic.js';
import { careerSummary } from '../apps/cricket/logic.js';
import { tasksForDay, isOverdue, overdueLabel, timeLabel } from '../apps/tasks/logic.js';
import { isBlood, bloodTask, donations, BLOOD_DAYS } from '../apps/tasks/blood.js';
import { collectAgenda, mergeDay } from '../apps/tasks/agenda.js';
import { metalTotals, sipTotals, portfolio } from '../apps/holdwise/calc.js';

const SEVERITY_ORDER = { critical: 0, soon: 1 };

// Every app's "Needs attention" items: critical first, then due soon (app order kept within each).
export function collectAttention(apps, data, today = todayISO()) {
  return apps
    .flatMap((app) => (app.attention ? app.attention(data, today) : []).map((item) => ({ ...item, app: app.id })))
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (SEVERITY_ORDER[a.item.severity] ?? 9) - (SEVERITY_ORDER[b.item.severity] ?? 9) || a.i - b.i)
    .map(({ item }) => item);
}

// "Coming up": dated items from today on, soonest first, at most `max`.
export function collectComingUp(apps, data, today = todayISO(), max = 3) {
  return apps
    .flatMap((app) => (app.upcoming ? app.upcoming(data, today) : []).map((item) => ({ ...item, app: app.id })))
    .filter((item) => item.date && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .slice(0, max);
}

// Today's change in the portfolio, from the saved previous rates (gold, silver) and
// the previous fund NAV (SIP). null when there is no earlier snapshot to compare with.
export function portfolioChange(holdwise) {
  const r = holdwise?.lastRates;
  let change = 0;
  let known = false;
  if (r && r.g24prev > 0 && r.sprev > 0) {
    change += metalTotals(holdwise, 'gold').grams * (r.g24 - r.g24prev);
    change += metalTotals(holdwise, 'silver').grams * (r.s - r.sprev);
    known = true;
  }
  const sip = sipChange(holdwise);
  if (sip != null) {
    change += sip;
    known = true;
  }
  return known ? change : null;
}

// The SIP's change since the previous NAV, or null when no previous NAV is saved.
export function sipChange(holdwise) {
  const f = holdwise?.fund;
  return f && f.nav > 0 && f.prevNav > 0 ? sipTotals(holdwise).units * (f.nav - f.prevNav) : null;
}

// Short rupees for tiles: 8,23,450 → ₹8.2 L, 1,25,00,000 → ₹1.25 Cr, 45,300 → ₹45.3 K, 820 → ₹820.
export function compactInr(n) {
  if (!Number.isFinite(n)) return { value: '₹--', unit: '' };
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const short = (v, d) => String(Number(v.toFixed(d)));
  // Two decimals, cut off (not rounded) so the figure never reads higher than you have: 7,95,989 → 7.95 L.
  const cut = (v) => String(Math.floor(v * 100 + 1e-9) / 100);
  if (a >= 1e7) return { value: `${sign}₹${cut(a / 1e7)}`, unit: 'Cr' };
  if (a >= 1e5) return { value: `${sign}₹${cut(a / 1e5)}`, unit: 'L' };
  if (a >= 1e3) return { value: `${sign}₹${short(a / 1e3, 1)}`, unit: 'K' };
  return { value: `${sign}₹${Math.round(a)}`, unit: '' };
}

// Rate change since yesterday, or null when there's no previous rate.
export const rateChange = (now, prev) => (prev > 0 && now > 0 ? now - prev : null);

// ---------- "Today" summary (replaces Needs attention + Coming up) ----------
// One card for today only: counts, today's tasks (overdue first) and other apps' dates
// for today (train bookings open, journeys…).
//   apps: registry entries (agenda providers); data: { tasks, wfo, … }
export function homeSummary(apps, data, today = todayISO()) {
  const items = data.tasks?.items || [];
  const forToday = tasksForDay(items, today, today);
  const open = forToday.filter((t) => t.status !== 'done');
  const counts = {
    total: forToday.length,
    done: forToday.filter((t) => t.status === 'done').length,
    overdue: open.filter((t) => isOverdue(t, today)).length,
    progress: open.filter((t) => t.status === 'progress').length,
  };
  // Timed rows from other apps (the 8 am train booking) sit among the timed tasks.
  const rows = mergeDay(open, collectAgenda(apps, data, today, today), today)
    .map((x) => (x.task ? taskRow(x.task, today) : agendaRow(x.agenda)));
  return { counts, rows };
}

function taskRow(t, today) {
  const blood = isBlood(t);
  const overdue = isOverdue(t, today);
  return {
    id: `task-${t.id}`,
    app: 'tasks',
    taskId: t.id,
    title: blood ? 'Eligible to donate blood' : t.title,
    emoji: t.emoji || '',
    meta: overdue ? overdueLabel(t) : t.time ? timeLabel(t.time) : t.status === 'progress' ? 'In progress' : '',
    tone: blood ? 'blood' : overdue ? 'overdue' : t.status === 'progress' ? 'progress' : '',
  };
}

const agendaRow = (a) => ({ id: `${a.app}-${a.id}`, app: a.app, title: a.title, meta: [a.time && timeLabel(a.time), a.subtitle].filter(Boolean).join(' · '), tone: 'agenda' });

// The WFO tile once the month's target is met (null = no trips ahead: keep the target tile).
function trainTile(b) {
  if (!b) return null;
  const base = { id: 'w-wfo', app: 'wfo', label: 'WFO trains' };
  const day = (iso, o) => formatDate(iso, { day: 'numeric', month: 'short', ...o });
  if (b.state === 'open') {
    return { ...base, value: String(b.count), unit: 'to book', sub: `${b.to} · ${day(b.journey, { weekday: 'short' })}`, tone: b.days <= 3 ? 'bad' : 'warn' };
  }
  if (b.state === 'soon') return { ...base, value: day(b.opens), unit: '', sub: `Booking opens · ${b.to}` };
  return { ...base, value: String(b.count), unit: 'booked', sub: b.waiting ? `${b.waiting} on waiting list` : 'All confirmed', tone: b.waiting ? 'warn' : 'ok' };
}

// ---------- bento widgets ----------
// Small live tiles under Today, each opening its app. A tile is left out when its app
// has nothing to show (no blood card, no innings, no date of birth).
//   → [{ id, app, label, value, unit?, sub, tone?: 'ok' | 'warn' | 'bad', progress?: 0–1, taskId? }]
export function homeWidgets(data, today = todayISO()) {
  const out = [];

  const hw = data.holdwise;
  const rates = hw?.lastRates;
  if (rates) {
    const total = compactInr(portfolio(hw, rates).netWorth);
    const ts = new Date(rates.ts);
    const fresh = !Number.isNaN(ts.getTime()) && ts.toDateString() === new Date(`${today}T12:00`).toDateString();
    const change = portfolioChange(hw);
    out.push({
      id: 'w-holdwise', app: 'holdwise', label: 'Portfolio',
      value: total.value, unit: total.unit,
      change, changeWhen: fresh ? 'today' : 'last change',
      tone: change == null || Math.abs(change) < 0.5 ? '' : change > 0 ? 'ok' : 'bad',
    });
  }

  const wfo = data.wfo;
  if (wfo) {
    const m = monthStats(wfo, today.slice(0, 7), today);
    // Tickets to book come first, target met or not. Once the target is met,
    // "12 / 12" says nothing new, so the tile shows the next booking / tickets held.
    const b = bookingSummary(wfo, today);
    const trains = b?.state === 'open' || m.onTrack ? trainTile(b) : null;
    if (trains) out.push(trains);
    else out.push({
      id: 'w-wfo', app: 'wfo', label: `WFO · ${formatDate(today, { month: 'short' })}`,
      value: String(m.planned), unit: `/ ${m.target} days`,
      sub: m.onTrack ? 'Target met' : m.reachable ? `${m.toPlan} more to plan` : 'Target out of reach',
      tone: m.onTrack ? 'ok' : m.reachable ? 'warn' : 'bad',
      progress: m.target ? Math.min(1, m.planned / m.target) : 0,
    });
  }

  const blood = bloodTask(data.tasks);
  if (blood) {
    const left = daysBetween(today, blood.due);
    const last = donations(blood)[0];
    out.push({
      id: 'w-blood', app: 'tasks', taskId: blood.id, label: 'Blood',
      value: left > 0 ? String(left) : 'Ready', unit: left > 0 ? (left === 1 ? 'day' : 'days') : '',
      sub: left > 0 ? `Eligible ${formatDate(blood.due, { day: 'numeric', month: 'short' })}` : 'You can donate now',
      tone: left > 0 ? '' : 'ok',
      progress: last ? Math.min(1, daysBetween(last.date, today) / BLOOD_DAYS) : 1,
    });
  }

  const son = data.son;
  if (son?.child?.dob && son.child.dob <= today) {
    const overdue = sonAttention(son, today).find((a) => a.id === 'son-overdue');
    const next = sonUpcoming(son, today).find((u) => u.id.startsWith('son-vax-'));
    const [n, unit] = ageLabel(son.child.dob, today).split(' ');
    out.push({
      id: 'w-son', app: 'son', label: son.child.name || 'Abdul Ahad',
      value: n, unit,
      sub: overdue ? overdue.title : next ? `Vaccines ${next.subtitle.split(' · ')[0].toLowerCase()}` : 'Vaccines up to date',
      tone: overdue ? 'bad' : '',
    });
  }

  const cricket = careerSummary(data.cricket);
  if (cricket) {
    const stat = Object.fromEntries(cricket.stats);
    out.push({
      id: 'w-cricket', app: 'cricket', label: 'Cricket',
      value: stat.Runs, unit: 'runs',
      sub: `SR ${stat['Strike rate']} · Avg ${stat.Average}`,
    });
  }
  return out;
}
