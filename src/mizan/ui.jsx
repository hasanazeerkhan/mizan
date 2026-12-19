// Small building blocks shared by Mizan's tabs.
import { useEffect, useState } from 'react';
import Scene, { phaseOf } from './Scene.jsx';

export const P = {
  Today: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  Calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  Plans: 'M4 20V5M4 5h11l-2 4 2 4H4',
  Deen: 'M15 3a9 9 0 1 0 6 15.5A7.5 7.5 0 0 1 15 3zM18 6l.6 1.4L20 8l-1.4.6L18 10l-.6-1.4L16 8l1.4-.6z',
  Cricket: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6.5c2.5 2 2.5 9 0 11M18 6.5c-2.5 2-2.5 9 0 11',
  Health: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  Holdwise: 'M4 20V13M10 20V8M16 20v-5M22 20V4M2 20h20',
  Family: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 1 0 0-5M17 15c2 0 4 1.5 4 4',
  Library: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
  Journal: 'M5 20h4L19 10l-4-4L5 16zM14 7l4 4',
  tasks: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 12l2.5 2.5 4.5-5',
  wfo: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 11h16M8 14.5h.01M16 14.5h.01M8 18l-2 3M16 18l2 3',
  son: 'M12 3a5 5 0 0 1 5 5c0 3.5-3 6-5 6s-5-2.5-5-6a5 5 0 0 1 5-5zM11 14l-1 2h4l-1-2M12 16c0 2 1.5 3 .5 5',
  wife: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  reflect: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  apps: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2',
  check: 'M5 12l5 5 9-10',
  plus: 'M12 5v14M5 12h14',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  bell: 'M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6zM10 20h4',
  drop: 'M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z',
  steps: 'M8 4c-2 0-3 2-3 5s1 5 3 5 3-2 3-5-1-5-3-5zM16 10c-2 0-3 2-3 5s1 5 3 5 3-2 3-5-1-5-3-5z',
  book: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  leaf: 'M12 20c-4-2-7-6-7-10a7 7 0 0 1 14 0c0 4-3 8-7 10zM12 20V10',
  smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  bars: 'M5 20V10M12 20V4M19 20v-7',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  mosque: 'M4 21V11M20 21V11M4 11V7M20 11V7M7 21v-6a5 5 0 0 1 10 0v6M3 21h18M12 6a4 4 0 0 1 4 4H8a4 4 0 0 1 4-4zM12 3v3',
  hand: 'M4 14h3l4 2h4a2 2 0 0 0 0-4h-3M7 14v6H4M15 12l4-3a2 2 0 0 1 3 2l-6 7H9',
  dumbbell: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  plate: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8a4 4 0 1 0 0 8',
  cart: 'M4 5h2l2 10h10l2-7H7M9 19h.01M17 19h.01',
  flag: 'M5 21V4M5 4h12l-2 4 2 4H5',
  ticket: 'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14 7v10',
  review: 'M5 4h14v16H5zM9 9h6M9 13h6M9 17h3',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11v2',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  pen: 'M5 20h4L19 10l-4-4L5 16z',
  note: 'M5 4h10l4 4v12H5zM9 12h6M9 16h4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  x: 'M6 6l12 12M18 6L6 18',
  chev: 'M9 6l6 6-6 6',
  shelf: 'M3 20h18M6 20V6h3v14M11 20V9h3v11M16 20l1-12 3 .5-1 11.5',
};

export function Icon({ name, size = 18, color = 'currentColor', sw = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

export const tint = (t) => `var(--t-${t})`;
export const strong = (t) => `var(--s-${t})`;
export const deep = (t) => `var(--d-${t})`;

export function Badge({ icon, t = 'indigo' }) {
  return <span className="mz-badge" style={{ background: tint(t) }}><Icon name={icon} color={strong(t)} /></span>;
}

export function Pill({ t = 'indigo', children, style }) {
  return <span className="mz-pill" style={{ background: tint(t), color: deep(t), ...style }}>{children}</span>;
}

export function Card({ icon, t = 'indigo', title, sub, right, children, gap, style }) {
  return (
    <section className="mz-card" style={{ ...(gap != null ? { gap } : null), ...style }}>
      {title && (
        <div className="mz-card-head">
          {icon && <Badge icon={icon} t={t} />}
          <div className="tx"><h2>{title}</h2>{sub && <small>{sub}</small>}</div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Check({ on, onClick, label }) {
  return (
    <button type="button" className={'mz-check' + (on ? ' on' : '')} onClick={onClick} aria-label={label || (on ? 'Mark not done' : 'Mark done')} aria-pressed={!!on}>
      {on && <Icon name="check" color="#fff" sw={3.2} size={14} />}
    </button>
  );
}

export function Ring({ pct = 0, size = 48, sw = 5, t = 'indigo', track, children }) {
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setShown(pct)); return () => cancelAnimationFrame(id); }, [pct]);
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: `0 0 ${size}px` }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track || tint(t)} strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={strong(t)} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, shown)) / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: Math.max(11, size / 4), fontWeight: 600 }}>{children}</span>
    </div>
  );
}

export function Bar({ pct, t = 'indigo', h = 6, bg }) {
  return <div className="mz-bar" style={{ height: h, background: bg || tint(t) }}><i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: strong(t) }} /></div>;
}

export function Stats({ items, cols = 3 }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 8, borderTop: '1px solid #ECEEF4', paddingTop: 12 }}>
      {items.map(([a, b]) => <div key={a} className="mz-stat"><p>{a}</p><b>{b}</b></div>)}
    </div>
  );
}

export function Switch({ on, onChange, label }) {
  return <button type="button" className={'mz-switch' + (on ? ' on' : '')} aria-pressed={!!on} aria-label={label} onClick={() => onChange(!on)} />;
}

const GREET = { dawn: 'Good morning', day: null, dusk: 'Good evening', night: 'Good night' };
export function greeting(d = new Date()) {
  const ph = phaseOf(d);
  if (GREET[ph]) return GREET[ph];
  return d.getHours() < 12 ? 'Good morning' : 'Good afternoon';
}

// Hero = animated scene + label + title (+ an optional italic second line) + subtitle.
export function Hero({ motif, label, title, italic, sub, height = 250, today, onSettings, onAdd, right, children }) {
  return (
    <Scene motif={motif} height={height} today={today}>
      <div className="hero-top">
        <span className="label">{label}</span>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {right}
          {onAdd && <button className="gear add" onClick={onAdd} aria-label="Quick add"><Icon name="plus" sw={2.4} /></button>}
          {onSettings && <button className="gear" onClick={onSettings} aria-label="Mizan settings"><Icon name="gear" /></button>}
        </span>
      </div>
      <div className="hero-text">
        <h1>{title}{italic && <><br /><i>{italic}</i></>}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </Scene>
  );
}

export const uid = () => Math.random().toString(36).slice(2, 10);
export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
