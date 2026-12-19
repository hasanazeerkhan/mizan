// Other apps' dates shown read-only in the Tasks calendar. Each registry app can
// offer agenda(data, from, to) → [{ id, date, title, subtitle?, time? ('HH:MM') }]; nothing is copied
// and each item is still added and finished in its own app.

// apps: registry entries; sources: tasks.calendarSources ({ [appId]: false } hides one).
export function collectAgenda(apps, data, from, to, sources = {}) {
  return apps
    .filter((app) => app.agenda && app.id !== 'tasks' && sources[app.id] !== false)
    .flatMap((app) => {
      let items = [];
      try {
        items = app.agenda(data, from, to) || [];
      } catch (e) {
        console.error(`Agenda for ${app.id} failed`, e);
      }
      return items
        .filter((it) => it.date >= from && it.date <= to)
        .map((it) => ({ ...it, app: app.id, appName: app.name, Icon: app.Icon, accent: app.accent }));
    })
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99') || a.title.localeCompare(b.title));
}

// One day's list (tasks already in sortDay order + that day's agenda): overdue tasks first,
// then timed tasks and timed agenda rows by time, then untimed tasks, done tasks, and the
// untimed agenda rows last. → [{ task } | { agenda }]
export function mergeDay(tasks, agenda, today) {
  const timed = agenda.filter((a) => a.time).sort((a, b) => a.time.localeCompare(b.time));
  const out = [];
  for (const t of tasks) {
    const late = t.status !== 'done' && t.due < today;
    while (timed.length && !late && (t.status === 'done' || !t.time || t.time > timed[0].time)) out.push({ agenda: timed.shift() });
    out.push({ task: t });
  }
  for (const a of timed) out.push({ agenda: a });
  for (const a of agenda) if (!a.time) out.push({ agenda: a });
  return out;
}

// { 'YYYY-MM-DD': [items] }
export function agendaByDay(items) {
  const map = {};
  for (const it of items) (map[it.date] = map[it.date] || []).push(it);
  return map;
}
