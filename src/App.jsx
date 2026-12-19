import { Suspense, useEffect, useRef, useState } from 'react';
import { isNative } from './core/platform.js';
import { onNotificationTap } from './core/notify.js';
import { APPS } from './registry.js';
import Home from './shell/Home.jsx';
import Settings from './shell/Settings.jsx';
import { ToastProvider, hasOpenSheet, CurrentApp } from './shell/ui.jsx';
import { navigate, canViewTransition, reduceMotion } from './core/motion.js';

// Older WebViews have no View Transitions: pages then just fade in (styles.css).
if (!canViewTransition()) document.documentElement.classList.add('no-vt');

export default function App({ storageName }) {
  const [route, setRoute] = useState('home'); // 'home' | 'settings' | app id
  const [splash, setSplash] = useState('show');
  // Set when a notification is tapped: { app, taskId?, at } — the app reads what it needs.
  const [launch, setLaunch] = useState(null);
  useEffect(() => {
    const reduce = reduceMotion();
    const t1 = setTimeout(() => setSplash('leaving'), reduce ? 150 : 900);
    const t2 = setTimeout(() => setSplash(null), reduce ? 300 : 1350);
    // Load every app's code once the splash is gone, so opening one is instant.
    const t3 = setTimeout(() => APPS.forEach((a) => a.Screen.preload?.().catch(() => {})), 1600);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);
  const routeRef = useRef(route);
  routeRef.current = route;

  // Every page change goes through here: home → app slides forward, back to home slides back.
  const go = (next, extra) => {
    if (next === routeRef.current) { if (extra !== undefined) setLaunch(extra); return; }
    const target = APPS.find((a) => a.id === next);
    navigate(() => {
      if (extra !== undefined) setLaunch(extra);
      setRoute(next);
    }, { dir: next === 'home' ? 'back' : 'forward', before: target?.Screen.preload });
  };
  const goRef = useRef(go);
  goRef.current = go;

  // Android back button: from an app go home, from home leave the app.
  useEffect(() => {
    if (!isNative()) return undefined;
    let remove = () => {};
    import('@capacitor/app').then(({ App: CapApp }) => {
      CapApp.addListener('backButton', () => {
        if (hasOpenSheet()) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        } else if (window.__assistBack?.()) {
          // the open app handled it (e.g. closed a menu or went to its first tab)
        } else if (routeRef.current !== 'home') {
          goRef.current('home');
        } else {
          CapApp.exitApp();
        }
      }).then((h) => { remove = () => h.remove(); });
    });
    return () => remove();
  }, []);

  useEffect(() => onNotificationTap((extra) => {
    if (!APPS.some((a) => a.id === extra.app)) return;
    goRef.current(extra.app, { ...extra, at: Date.now() });
  }), []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const app = APPS.find((a) => a.id === route);
  const goHome = () => go('home');

  return (
    <ToastProvider>
      {splash && (
        <div className={'splash' + (splash === 'leaving' ? ' leaving' : '')} aria-hidden="true">
          <svg className="logo" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="20" fill="#1E6B47" />
            <rect x="14" y="14" width="16" height="16" rx="5" fill="#F7F3EA" />
            <rect x="34" y="14" width="16" height="16" rx="5" fill="#E6C77A" />
            <rect x="14" y="34" width="16" height="16" rx="5" fill="#E8A29D" />
            <rect x="34" y="34" width="16" height="16" rx="5" fill="#8fb0de" />
          </svg>
          <div className="name">Assist</div>
        </div>
      )}
      {route === 'home' && <Home onOpen={(id, extra) => go(id, extra ? { app: id, ...extra, at: Date.now() } : undefined)} onSettings={() => go('settings')} />}
      {route === 'settings' && <Settings onBack={goHome} storageName={storageName} />}
      {app && (
        <Suspense fallback={<div className="empty">Opening {app.name}…</div>}>
          <CurrentApp.Provider value={app}>
            <app.Screen onBack={goHome} onOpenApp={go} launch={launch?.app === app.id ? launch : null} />
          </CurrentApp.Provider>
        </Suspense>
      )}
    </ToastProvider>
  );
}
