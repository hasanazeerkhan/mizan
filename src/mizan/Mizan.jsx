// Mizan: one bottom bar of tabs, each with an animated header scene. The existing Assist apps
// (WFO, Tasks, Cricket, Holdwise, Timeline) run inside tabs on their own data and logic.
import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { isNative } from '../core/platform.js';
import { useData } from '../core/store.js';
import { APPS } from '../registry.js';
import { ToastProvider, hasOpenSheet, CurrentApp, EmbedCtx } from '../shell/ui.jsx';
import { Hero, Icon } from './ui.jsx';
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
const Health = lazy(() => import('./tabs/Health.jsx'));
const Plans = lazy(() => import('./tabs/Plans.jsx'));
const Library = lazy(() => import('./tabs/Library.jsx'));
const Journal = lazy(() => import('./tabs/Journal.jsx'));

export const TABS = ['Today', 'Calendar', 'Plans', 'Deen', 'Cricket', 'Health', 'Holdwise', 'Family', 'Library', 'Journal'];

const app = (id) => APPS.find((a) => a.id === id);

// An Assist app shown as a Mizan tab, under its own header scene.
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

function CalendarTab({ onSettings, onOpenApp }) {
  const [mode, setMode] = useState('tasks');
  const hero = (
    <Hero motif="kites" label="Calendar" title="All your dates," italic="together." sub="Tasks and dates from every tab, plus your WFO plan and trains." onSettings={onSettings} />
  );
  return (
    <>
      {hero}
      <div className="mz-seg"><button className={mode === 'tasks' ? 'on' : ''} onClick={() => setMode('tasks')}>Calendar</button><button className={mode === 'wfo' ? 'on' : ''} onClick={() => setMode('wfo')}>WFO planner</button></div>
      <div key={mode} className="mz-page in-right" style={{ paddingTop: 0 }}>
        <Embedded appId={mode === 'wfo' ? 'wfo' : 'tasks'} onOpenApp={onOpenApp} hero={null} />
      </div>
    </>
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
  const [tab, setTab] = useState('Today');
  const [dir, setDir] = useState('in-right');
  const [splash, setSplash] = useState('show');
  const [settings, setSettings] = useState(false);
  const [quick, setQuick] = useState(null);
  const [mz] = useData('mizan');
  const tabRef = useRef(tab);
  tabRef.current = tab;

  useEffect(() => {
    document.body.classList.add('mizan');
    const t1 = setTimeout(() => setSplash('leaving'), 1900);
    const t2 = setTimeout(() => setSplash(null), 2400);
    const t3 = setTimeout(() => ['wfo', 'tasks', 'cricket', 'holdwise', 'timeline'].forEach((id) => app(id)?.Screen.preload?.().catch(() => {})), 2600);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  const go = (next) => {
    if (next === tabRef.current) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setDir(TABS.indexOf(next) > TABS.indexOf(tabRef.current) ? 'in-right' : 'in-left');
    setTab(next);
    window.scrollTo(0, 0);
  };
  const goRef = useRef(go);
  goRef.current = go;
  // Assist apps ask to open another app by id (e.g. Tasks → WFO).
  const openApp = (id) => goRef.current({ wfo: 'Calendar', tasks: 'Calendar', cricket: 'Cricket', holdwise: 'Holdwise', timeline: 'Family' }[id] || 'Today');

  useEffect(() => {
    if (!isNative()) return undefined;
    let remove = () => {};
    import('@capacitor/app').then(({ App: CapApp }) => {
      CapApp.addListener('backButton', () => {
        if (hasOpenSheet()) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        else if (window.__assistBack?.()) { /* handled inside the app */ }
        else if (tabRef.current !== 'Today') goRef.current('Today');
        else CapApp.exitApp();
      }).then((h) => { remove = () => h.remove(); });
    });
    return () => remove();
  }, []);

  const openSettings = () => setSettings(true);
  const common = { onSettings: openSettings, go };
  let page;
  switch (tab) {
    case 'Today': page = <Today {...common} />; break;
    case 'Calendar': page = <CalendarTab onSettings={openSettings} onOpenApp={openApp} />; break;
    case 'Plans': page = <Plans {...common} />; break;
    case 'Deen': page = <Deen {...common} />; break;
    case 'Health': page = <Health {...common} />; break;
    case 'Library': page = <Library {...common} />; break;
    case 'Journal': page = <Journal {...common} />; break;
    case 'Cricket': page = <Embedded appId="cricket" onOpenApp={openApp} hero={<Hero motif="cricket" label="Cricket · my batting" title="Every innings," italic="counted." sub="Runs, how you get out, and what to reflect on." onSettings={openSettings} />} />; break;
    case 'Holdwise': page = <Embedded appId="holdwise" onOpenApp={openApp} hero={<Hero motif="coins" label="Holdwise" title="Your gold, silver" italic="& SIP." sub="Valued at today's Trichy rates." onSettings={openSettings} />} />; break;
    case 'Family': page = <Embedded appId="timeline" onOpenApp={openApp} hero={<Hero motif="house" label="Family" title="Birthdays &" italic="days that matter." sub="Never miss a birthday, anniversary or milestone." onSettings={openSettings} />} />; break;
    default: page = null;
  }
  const embeddedTab = ['Calendar', 'Cricket', 'Holdwise', 'Family'].includes(tab);

  return (
    <ToastProvider>
      {splash && <Splash leaving={splash === 'leaving'} />}
      <div className="mz">
        <div key={tab} className={`mz-page ${dir}`}>
          <TabGuard><Suspense fallback={<div className="mz-empty" style={{ padding: 40 }}>…</div>}>{page}</Suspense></TabGuard>
          <div style={{ height: 24 }} />
        </div>
      </div>
      {!embeddedTab && (
        <div className="mz-fabs">
          <button className="mz-fab" aria-label="Quick add" onClick={() => setQuick('menu')}><Icon name="plus" color="#fff" sw={2.2} /></button>
        </div>
      )}
      <nav className="mz-nav" aria-label="Mizan">
        {TABS.map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
            <Icon name={t} size={20} sw={1.8} /><span>{t}</span>
          </button>
        ))}
      </nav>
      {settings && <SettingsSheet onClose={() => setSettings(false)} storageName={storageName} />}
      {quick && <QuickAdd onClose={() => setQuick(null)} go={go} />}
      {mz?.version == null && null}
    </ToastProvider>
  );
}
