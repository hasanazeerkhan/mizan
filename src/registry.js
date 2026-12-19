// The list of mini-apps inside Assist. To add a new app: build it under
// src/apps/<name>/, then add one entry here. Order = the Apps grid on home.
// An app can feed the home screen with:
//   attention(data, today) → "Needs attention" rows (see core/home.js)
//   upcoming(data, today)  → dated "Coming up" rows
//   agenda(data, from, to) → read-only dates shown in the Tasks calendar
// Holdwise (portfolio card) and Cricket (stats card) have their own home cards.
import { lazy, createElement, useState } from 'react';
import { ReflectIcon, HoldwiseIcon, WfoIcon, TimelineIcon, SonIcon, WifeIcon, CricketIcon, TasksIcon } from './shell/icons.jsx';
import { timelineUpcoming, timelineAgenda } from './apps/timeline/logic.js';
import { sonAttention, sonUpcoming, sonAgenda } from './apps/son/logic.js';
import { wifeUpcoming, wifeAgenda } from './apps/wife/logic.js';
import { wfoAttention, wfoUpcoming, wfoAgenda } from './apps/wfo/logic.js';
import { tasksAttention, tasksUpcoming } from './apps/tasks/logic.js';

// A lazily loaded screen that can also be loaded ahead (Screen.preload()). Once loaded it renders
// straight away, so opening an app animates to the real page instead of a loading line.
function screen(load) {
  let Loaded = null;
  const preload = () => load().then((m) => { Loaded = m.default; return m; });
  const Lazy = lazy(preload);
  // The component type is fixed per mount, so a screen that started lazy isn't remounted later.
  const Screen = (props) => { const [C] = useState(() => Loaded || Lazy); return createElement(C, props); };
  Screen.preload = preload;
  return Screen;
}

export const APPS = [
  {
    id: 'holdwise',
    accent: 'var(--gold)', accentSoft: 'var(--gold-soft)',
    name: 'Holdwise',
    Icon: HoldwiseIcon,
    Screen: screen(() => import('./apps/holdwise/Holdwise.jsx')),
  },
  {
    id: 'wfo',
    accent: 'var(--wfo)', accentSoft: 'var(--wfo-soft)',
    name: 'WFO',
    Icon: WfoIcon,
    Screen: screen(() => import('./apps/wfo/Wfo.jsx')),
    attention: (data, today) => wfoAttention(data.wfo, today),
    upcoming: (data, today) => wfoUpcoming(data.wfo, today),
    agenda: (data, from, to) => wfoAgenda(data.wfo, from, to),
  },
  {
    id: 'tasks',
    accent: 'var(--tasks)', accentSoft: 'var(--tasks-soft)',
    name: 'Tasks',
    Icon: TasksIcon,
    Screen: screen(() => import('./apps/tasks/Tasks.jsx')),
    attention: (data, today) => tasksAttention(data.tasks, today),
    upcoming: (data, today) => tasksUpcoming(data.tasks, today),
  },
  {
    id: 'son',
    accent: 'var(--son)', accentSoft: 'var(--son-soft)',
    name: 'Abdul Ahad',
    Icon: SonIcon,
    Screen: screen(() => import('./apps/son/Son.jsx')),
    attention: (data, today) => sonAttention(data.son, today),
    upcoming: (data, today) => sonUpcoming(data.son, today),
    agenda: (data, from, to) => sonAgenda(data.son, from, to),
  },
  {
    id: 'wife',
    accent: 'var(--wife)', accentSoft: 'var(--wife-soft)',
    name: 'Khadeeja',
    Icon: WifeIcon,
    Screen: screen(() => import('./apps/wife/Wife.jsx')),
    upcoming: (data, today) => wifeUpcoming(data.wife, today),
    agenda: (data, from, to) => wifeAgenda(data.wife, from, to),
  },
  {
    id: 'timeline',
    accent: 'var(--tl)', accentSoft: 'var(--tl-soft)',
    name: 'Timeline',
    Icon: TimelineIcon,
    Screen: screen(() => import('./apps/timeline/Timeline.jsx')),
    upcoming: (data, today) => timelineUpcoming(data.timeline, today),
    agenda: (data, from, to) => timelineAgenda(data.timeline, from, to),
  },
  {
    id: 'cricket',
    accent: 'var(--cri)', accentSoft: 'var(--cri-soft)',
    name: 'Cricket',
    Icon: CricketIcon,
    Screen: screen(() => import('./apps/cricket/Cricket.jsx')),
  },
  {
    id: 'reflect',
    accent: 'var(--green)', accentSoft: 'var(--green-soft)',
    name: 'Reflect',
    Icon: ReflectIcon,
    Screen: screen(() => import('./apps/reflect/Reflect.jsx')),
  },
];
