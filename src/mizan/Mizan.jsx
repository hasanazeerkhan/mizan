// Mizan: a bottom bar of Today + three pinned sections + All apps; each section has an animated
// header scene. Tasks and Timeline are drawn natively here; the other Assist apps run embedded.
import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { isNative } from '../core/platform.js';
import { useData } from '../core/store.js';
import { APPS } from '../registry.js';
import { ToastProvider, hasOpenSheet, CurrentApp, EmbedCtx, Sheet } from '../shell/ui.jsx';
import { Hero, Icon, tint, strong } from './ui.jsx';
import { syncPrayerCard } from './prayerCard.js';
import SettingsSheet from './SettingsSheet.jsx';
import QuickAdd from './QuickAdd.jsx';
import './mizan.css';

// One tab failing must never blank the whole app: show what broke, keep the tab bar working.
class TabGuard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('Tab crashed', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mz-card" style={{ margin: '80px 16px 0' }}>
        <b style={{ fontFamily: 'var(--mz-serif)', fontSize: 18, fontWeight: 500 }}>This tab hit a problem</b>
        <p className="mz-muted">Your data is safe. Try another tab, or tap below to try again.</p>
        <p className="mz-muted" style={{ fontSize: 12, wordBreak: 'break-word' }}>{String(this.state.error?.message || this.state.error).slice(0, 200)}</p>
        <button className="mz-btn" onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

const Today = lazy(() => import('./tabs/Today.jsx'));
const Deen = lazy(() => import('./tabs/Deen.jsx'));
const Plans = lazy(() => import('./tabs/Plans.jsx'));
const TasksTab = lazy(() => import('./tabs/TasksTab.jsx'));
const TimelineTab = lazy(() => import('./tabs/TimelineTab.jsx'));
const QuranTab = lazy(() => import('./tabs/QuranTab.jsx'));
const Health = lazy(() => import('./tabs/Health.jsx'));
const Library = lazy(() => import('./tabs/Library.jsx'));

// Every section, in the order the All apps grid shows them (also sets the slide direction).
export const SECTIONS = [
  { id: 'today', name: 'Today', icon: 'Today', t: 'indigo' },
  { id: 'tasks', name: 'Tasks', icon: 'tasks', t: 'indigo' },
  { id: 'wfo', name: 'WFO', icon: 'wfo', t: 'blue' },
  { id: 'deen', name: 'Deen', icon: 'Deen', t: 'teal' },
  { id: 'quran', name: "Qur'an", icon: 'book', t: 'teal' },
  { id: 'health', name: 'Health', icon: 'Health', t: 'green' },
  { id: 'plans', name: 'Plans', icon: 'Plans', t: 'orange' },
  { id: 'library', name: 'Library', icon: 'Library', t: 'purple' },
  { id: 'holdwise', name: 'Holdwise', icon: 'Holdwise', t: 'gold' },
  { id: 'cricket', name: 'Cricket', icon: 'Cricket', t: 'green' },
  { id: 'timeline', name: 'Family', icon: 'Family', t: 'orange' },
  { id: 'son', name: 'Abdul Ahad', icon: 'son', t: 'blue' },
  { id: 'wife', name: 'Khadeeja', icon: 'wife', t: 'red' },
  { id: 'reflect', name: 'Reflect', icon: 'reflect', t: 'purple' },
];
const sec = (id) => SECTIONS.find((x) => x.id === id);
const order = (id) => SECTIONS.findIndex((x) => x.id === id);
export const PIN_MAX = 3;
const pinsOf = (m) => (Array.isArray(m?.pinned) ? m.pinned : ['tasks', 'wfo', 'deen']).filter((id) => sec(id) && id !== 'today').slice(0, PIN_MAX);

const app = (id) => APPS.find((a) => a.id === id);

// An Assist app shown as a Mizan section, under its own header scene.
function Embedded({ appId, hero, onOpenApp }) {
  const a = app(appId);
  return (
    <>
      {hero}
      <Suspense fallback={<div className="mz-empty" style={{ padding: 30 }}>Opening…</div>}>
        <EmbedCtx.Provider value>
          <CurrentApp.Provider value={a}>
            <a.Screen onBack={() => {}} onOpenApp={onOpenApp} launch={null} />
          </CurrentApp.Provider>
        </EmbedCtx.Provider>
      </Suspense>
    </>
  );
}

// All apps: every section as a tile; "Edit bar" picks the three that sit beside Today.
function AppsSheet({ current, pins, onPick, onPins, onClose }) {
  const [edit, setEdit] = useState(false);
  const toggle = (id) => {
    if (id === 'today') return;
    const on = pins.includes(id);
    if (on) onPins(pins.filter((x) => x !== id));
    else if (pins.length < PIN_MAX) onPins([...pins, id]);
  };
  return (
    <Sheet title={edit ? 'Choose your bar' : 'All apps'} onClose={onClose}
      actions={<button type="button" className="mz-btn sm soft" onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Edit bar'}</button>}>
      {edit && <p className="mz-muted" style={{ margin: '-6px 0 12px' }}>Today is always first. Pick {PIN_MAX} to sit beside it ({pins.length}/{PIN_MAX}).</p>}
      <div className="mz-apps">
        {SECTIONS.map((x) => {
          const pinned = x.id === 'today' || pins.includes(x.id);
          return (
            <button key={x.id} className={'mz-app' + (x.id === current && !edit ? ' on' : '') + (edit && pinned ? ' pinned' : '')}
              onClick={() => (edit ? toggle(x.id) : onPick(x.id))} aria-pressed={edit ? pinned : undefined}>
              <span className="ic" style={{ background: tint(x.t) }}><Icon name={x.icon} size={24} color={strong(x.t)} sw={1.9} /></span>
              <span className="nm">{x.name}</span>
              {edit && pinned && <span className="pin"><Icon name="check" size={11} color="#fff" sw={3.2} /></span>}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function Splash({ leaving }) {
  return (
    <div className={'mz-splash' + (leaving ? ' leaving' : '')} aria-hidden="true">
      <div className="sky" /><div className="sun" /><div className="sea" />
      <div className="mark">
        <svg className="scale" viewBox="0 0 120 96">
          <path d="M60 18 v64 M42 86 h36" stroke="#16213E" strokeWidth="4" strokeLinecap="round" />
          <circle cx="60" cy="14" r="5" fill="#16213E" />
          <g className="beam">
            <path d="M16 30 h88" stroke="#16213E" strokeWidth="4" strokeLinecap="round" />
            <path d="M16 30 l-10 24 h20z M104 30 l-10 24 h20z" fill="none" stroke="#16213E" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M4 54 q12 10 24 0z" fill="#4453D8" /><path d="M92 54 q12 10 24 0z" fill="#F2B36B" />
          </g>
        </svg>
        <div className="name">Mizan</div>
        <div className="tag">balance, every day</div>
      </div>
    </div>
  );
}

export default function Mizan({ storageName }) {
  const [tab, setTab] = useState('today');
  const [dir, setDir] = useState('in-right');
  const [splash, setSplash] = useState('show');
  const [settings, setSettings] = useState(false);
  const [quick, setQuick] = useState(null);
  const [apps, setApps] = useState(false);
  const [quranAt, setQuranAt] = useState(null);
  const [mz, setMz] = useData('mizan');
  const pins = pinsOf(mz);
  // Keep the lock-screen prayer card in step with Deen's marks, the switch and the prayer settings.
  useEffect(() => { syncPrayerCard(); }, [mz?.prayerCard, mz?.deen?.prayers, mz?.deen?.method, mz?.deen?.school]);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  useEffect(() => {
    document.body.classList.add('mizan');
    const t1 = setTimeout(() => setSplash('leaving'), 1900);
    const t2 = setTimeout(() => setSplash(null), 2400);
    const t3 = setTimeout(() => ['wfo', 'cricket', 'holdwise', 'son', 'wife', 'reflect'].forEach((id) => app(id)?.Screen.preload?.().catch(() => {})), 2600);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  const go = (next, at) => {
    if (next === 'quran') setQuranAt(at ? { ...at, t: Date.now() } : null);
    if (!sec(next)) next = 'today';
    setApps(false);
    if (next === tabRef.current) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setDir(order(next) > order(tabRef.current) ? 'in-right' : 'in-left');
    setTab(next);
    window.scrollTo(0, 0);
  };
  const goRef = useRef(go);
  goRef.current = go;
  // Assist apps ask to open another app by id (e.g. Tasks → WFO); ids match section ids.
  const openApp = (id) => goRef.current(id);

  useEffect(() => {
    if (!isNative()) return undefined;
    let remove = () => {};
    import('@capacitor/app').then(({ App: CapApp }) => {
      CapApp.addListener('backButton', () => {
        if (hasOpenSheet()) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        else if (window.__assistBack?.()) { /* handled inside the app */ }
        else if (tabRef.current !== 'today') goRef.current('today');
        else CapApp.exitApp();
      }).then((h) => { remove = () => h.remove(); });
    });
    return () => remove();
  }, []);

  const openSettings = () => setSettings(true);
  const common = { onSettings: openSettings, go, onAdd: () => setQuick('menu') };
  const H = (props) => <Hero onSettings={openSettings} {...props} />;
  let page;
  switch (tab) {
    case 'today': page = <Today {...common} />; break;
    case 'tasks': page = <TasksTab {...common} onOpenApp={openApp} />; break;
    case 'timeline': page = <TimelineTab {...common} />; break;
    case 'plans': page = <Plans {...common} />; break;
    case 'health': page = <Health {...common} />; break;
    case 'library': page = <Library {...common} />; break;
    case 'deen': page = <Deen {...common} />; break;
    case 'quran': page = <QuranTab {...common} open={quranAt} />; break;
    case 'wfo': page = <Embedded appId="wfo" onOpenApp={openApp} hero={<H motif="train" label="WFO planner" title="Office days," italic="planned ahead." sub="Twelve a month, and every train booked on time." />} />; break;
    case 'cricket': page = <Embedded appId="cricket" onOpenApp={openApp} hero={<H motif="cricket" label="Cricket · my batting" title="Every innings," italic="counted." sub="Runs, how you get out, and what to reflect on." />} />; break;
    case 'holdwise': page = <Embedded appId="holdwise" onOpenApp={openApp} hero={<H motif="coins" label="Holdwise" title="Your gold, silver" italic="& SIP." sub="Valued at today's Trichy rates." />} />; break;
    case 'son': page = <Embedded appId="son" onOpenApp={openApp} hero={<H motif="balloons" label="Abdul Ahad" title="Little steps," italic="every day." sub="His moments, vaccines and health in one place." />} />; break;
    case 'wife': page = <Embedded appId="wife" onOpenApp={openApp} hero={<H motif="flowers" label="Khadeeja" title="For her," italic="always." sub="Dates, health, likes and gift ideas." />} />; break;
    case 'reflect': page = <Embedded appId="reflect" onOpenApp={openApp} hero={<H motif="journal" label="Reflect" title="Wins, mistakes," italic="lessons." sub="Look back, so the same mistake doesn't come twice." />} />; break;
    default: page = null;
  }
  const bar = ['today', ...pins];
  const offBar = !bar.includes(tab);
  const cur = sec(tab);

  return (
    <ToastProvider>
      {splash && <Splash leaving={splash === 'leaving'} />}
      <div className="mz">
        <div key={tab} className={`mz-page ${dir}`}>
          <TabGuard><Suspense fallback={<div className="mz-empty" style={{ padding: 40 }}>…</div>}>{page}</Suspense></TabGuard>
          <div style={{ height: 24 }} />
        </div>
      </div>
      <nav className="mz-nav" aria-label="Mizan">
        {bar.map((id) => {
          const x = sec(id);
          return (
            <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              <span className="pill"><Icon name={x.icon} size={22} sw={1.8} /></span><span className="lb">{x.name}</span>
            </button>
          );
        })}
        <button className={offBar ? 'on' : ''} onClick={() => setApps(true)} aria-label="All apps" aria-current={offBar ? 'page' : undefined}>
          <span className="pill"><Icon name={offBar ? cur.icon : 'apps'} size={22} sw={1.8} /></span><span className="lb">{offBar ? cur.name : 'All apps'}</span>
        </button>
      </nav>
      {apps && <AppsSheet current={tab} pins={pins} onPick={go} onClose={() => setApps(false)}
        onPins={(p) => setMz((d) => ({ ...d, pinned: p }))} />}
      {settings && <SettingsSheet onClose={() => setSettings(false)} storageName={storageName} />}
      {quick && <QuickAdd onClose={() => setQuick(null)} go={go} />}
    </ToastProvider>
  );
}
