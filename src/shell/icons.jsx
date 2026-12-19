// Animated launcher icons (pure SVG + CSS keyframes, so they work offline and
// pause automatically when the phone asks for reduced motion).

export function ReflectIcon({ animate = true }) {
  const id = 'rf' + (animate ? 'a' : 's');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f8a5f" />
          <stop offset="1" stopColor="#1e6b47" />
        </linearGradient>
        <clipPath id={`${id}clip`}>
          <ellipse cx="32" cy="29" rx="14" ry="17" />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="29" y="44" width="6" height="9" rx="2" fill="#cfe5d6" />
      <rect x="22" y="51" width="20" height="4" rx="2" fill="#cfe5d6" />
      <ellipse cx="32" cy="29" rx="16.5" ry="19.5" fill="#cfe5d6" />
      <ellipse cx="32" cy="29" rx="14" ry="17" fill="#f7f3ea" />
      <g clipPath={`url(#${id}clip)`}>
        <g className={animate ? 'reflect-glint' : ''}>
          <rect x="34" y="6" width="7" height="48" fill="#ffffff" opacity="0.95" transform="skewX(-18)" />
        </g>
        <path d="M23 33 l6 5 l12 -13" fill="none" stroke="#1e6b47" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path className={animate ? 'reflect-spark' : ''} d="M47 11 l1.6 4.4 l4.4 1.6 l-4.4 1.6 l-1.6 4.4 l-1.6 -4.4 l-4.4 -1.6 l4.4 -1.6 z" fill="#f2d27a" />
    </svg>
  );
}

export function HoldwiseIcon({ animate = true }) {
  const id = 'hw' + (animate ? 'a' : 's');
  const a = (c) => (animate ? c : '');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1f5f5b" />
          <stop offset="1" stopColor="#123f3d" />
        </linearGradient>
        <linearGradient id={`${id}gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4d27c" />
          <stop offset="1" stopColor="#c8962e" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="10" y="50" width="44" height="3" rx="1.5" fill="#ffffff" opacity="0.18" />
      <rect className={a('hw-bar b1')} x="13" y="31" width="10" height="19" rx="3" fill="#cfd6da" />
      <rect className={a('hw-bar b2')} x="27" y="23" width="10" height="27" rx="3" fill="#7fd1ae" />
      <rect className={a('hw-bar b3')} x="41" y="15" width="10" height="35" rx="3" fill={`url(#${id}gold)`} />
      <g className={a('hw-coin')}>
        <circle cx="46" cy="9" r="3.6" fill="#f4d27c" stroke="#c8962e" strokeWidth="1" />
      </g>
    </svg>
  );
}

export function WfoIcon({ animate = true }) {
  const id = 'wf' + (animate ? 'a' : 's');
  const a = (c) => (animate ? c : '');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3d72bd" />
          <stop offset="1" stopColor="#24497f" />
        </linearGradient>
        <clipPath id={`${id}clip`}><rect width="64" height="64" rx="20" /></clipPath>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="13" y="12" width="38" height="32" rx="7" fill="#f7f3ea" />
      <rect x="13" y="12" width="38" height="9" rx="4.5" fill="#cfdcf0" />
      <rect x="20" y="9" width="3" height="7" rx="1.5" fill="#f7f3ea" />
      <rect x="41" y="9" width="3" height="7" rx="1.5" fill="#f7f3ea" />
      {[[19, 25], [29, 25], [39, 25], [19, 34], [29, 34], [39, 34]].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="6" height="6" rx="2" fill={i === 1 || i === 3 || i === 5 ? '#2f5d9e' : '#dfe6f0'} />
      ))}
      {animate && [[29, 25, 't1'], [19, 34, 't2'], [39, 34, 't3']].map(([x, y, t]) => (
        <path key={t} className={'wfo-tick ' + t} style={{ transformOrigin: `${x + 3}px ${y + 3}px` }} d={`M${x + 1.2} ${y + 3.2} l1.6 1.6 l2.6 -3`} fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <g clipPath={`url(#${id}clip)`}>
        <rect x="0" y="52.5" width="64" height="1.6" fill="#ffffff" opacity=".35" />
        <g className={a('wfo-train')}>
          <rect x="4" y="46" width="18" height="7" rx="3" fill="#f2d27a" />
          <rect x="7" y="47.6" width="3.4" height="2.6" rx=".8" fill="#24497f" />
          <rect x="12" y="47.6" width="3.4" height="2.6" rx=".8" fill="#24497f" />
          <circle cx="9" cy="53.6" r="1.4" fill="#24497f" /><circle cx="18" cy="53.6" r="1.4" fill="#24497f" />
        </g>
      </g>
    </svg>
  );
}

export function TimelineIcon({ animate = true }) {
  const id = 'tl' + (animate ? 'a' : 's');
  const rows = [[18, 14], [32, 10], [46, 16]];
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d0703f" />
          <stop offset="1" stopColor="#9c4422" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="20" y="11" width="3" height="42" rx="1.5" fill="#f7f3ea" opacity=".45" />
      {rows.map(([y, w], i) => (
        <g key={y}>
          <circle className={animate ? `tl-pulse d${i + 1}` : ''} style={{ transformOrigin: `21.5px ${y}px` }} cx="21.5" cy={y} r="4.2" fill={i === 0 ? '#f2d27a' : '#f7f3ea'} />
          <rect x="30" y={y - 4} width={w + 10} height="8" rx="4" fill="#f7f3ea" opacity={i === 0 ? 1 : 0.8} />
        </g>
      ))}
    </svg>
  );
}

export function TasksIcon({ animate = true }) {
  const id = 'tk' + (animate ? 'a' : 's');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6c71d2" />
          <stop offset="1" stopColor="#3b3f92" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="12" y="13" width="40" height="38" rx="8" fill="#f7f3ea" />
      {/* row 1: done */}
      <circle cx="20" cy="23" r="4" fill="#2f9e6e" />
      <path className={animate ? 'tsk-tick' : ''} d="M18.2 23 l1.3 1.4 l2.4 -2.8" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="27" y="21.5" width="18" height="3" rx="1.5" fill="#c9cbe6" />
      {/* row 2: in progress */}
      <circle cx="20" cy="32" r="4" fill="none" stroke="#4a4fb0" strokeWidth="1.8" />
      <rect className={animate ? 'tsk-bar' : ''} x="27" y="30.5" width="14" height="3" rx="1.5" fill="#4a4fb0" style={{ transformOrigin: '27px 32px' }} />
      {/* row 3: to do */}
      <circle cx="20" cy="41" r="4" fill="none" stroke="#b9bbd8" strokeWidth="1.8" />
      <rect x="27" y="39.5" width="11" height="3" rx="1.5" fill="#dcdded" />
    </svg>
  );
}

export function SonIcon({ animate = true }) {
  const id = 'sn' + (animate ? 'a' : 's');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4aa6c9" />
          <stop offset="1" stopColor="#24708f" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <circle cx="32" cy="35" r="17" fill="#fbe3cf" />
      <path d="M27 18.5c2-3 7-3.5 8.5-.5c1 2-1.5 3.5-3 2.5" fill="none" stroke="#7a4a2a" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="20.5" cy="38" r="3" fill="#f4b8a8" opacity=".8" /><circle cx="43.5" cy="38" r="3" fill="#f4b8a8" opacity=".8" />
      <g className={animate ? 'son-blink' : ''} style={{ transformOrigin: '32px 33px' }}>
        <ellipse cx="26" cy="33" rx="2" ry="2.4" fill="#2b2b2b" /><ellipse cx="38" cy="33" rx="2" ry="2.4" fill="#2b2b2b" />
      </g>
      <path d="M27.5 40.5q4.5 4 9 0" fill="none" stroke="#c0564a" strokeWidth="2.2" strokeLinecap="round" />
      <path className={animate ? 'son-star' : ''} d="M50 9 l1.3 3.6 l3.6 1.3 l-3.6 1.3 l-1.3 3.6 l-1.3 -3.6 l-3.6 -1.3 l3.6 -1.3 z" fill="#f2d27a" style={{ transformOrigin: '50px 14px' }} />
    </svg>
  );
}

export function WifeIcon({ animate = true }) {
  const id = 'wf2' + (animate ? 'a' : 's');
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#d06a98" />
          <stop offset="1" stopColor="#9c3a66" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <path d="M32 40 C31 47 29 51 26 55" fill="none" stroke="#bfe0c4" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M29.5 49 c-4-1-7 0-8.5 2.5 c3.5 1 6.5 .3 8.5-2.5z" fill="#bfe0c4" />
      <g className={animate ? 'wife-bloom' : ''} style={{ transformOrigin: '32px 27px' }}>
        {petals.map((r) => <ellipse key={r} cx="32" cy="18.5" rx="5.6" ry="8.2" fill="#fde7ef" transform={`rotate(${r} 32 27)`} />)}
        <circle cx="32" cy="27" r="4.6" fill="#f2c45a" />
      </g>
    </svg>
  );
}

// ---------- small UI icons ----------
const S = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props} />
);
export function CricketIcon({ animate = true }) {
  const id = 'cr' + (animate ? 'a' : 's');
  return (
    <svg className="anim-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a8691" />
          <stop offset="1" stopColor="#17545b" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="20" fill={`url(#${id}bg)`} />
      <rect x="10" y="49" width="44" height="3" rx="1.5" fill="#f7f3ea" opacity="0.35" />
      <g className={animate ? 'cri-bat' : ''} style={{ transformOrigin: '22px 48px' }}>
        <rect x="19" y="14" width="6" height="11" rx="2.5" fill="#3b2a1a" />
        <rect x="17" y="24" width="10" height="25" rx="4" fill="#f1dfb8" />
        <rect x="20.5" y="27" width="3" height="19" rx="1.5" fill="#dcc391" />
      </g>
      <g className={animate ? 'cri-ball' : ''}>
        <circle cx="43" cy="38" r="6" fill="#c4423b" />
        <path d="M38.6 35.2 a6 6 0 0 1 0 5.6 M47.4 35.2 a6 6 0 0 0 0 5.6" fill="none" stroke="#f7f3ea" strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export const IconBack = () => <S><path d="M15 18l-6-6 6-6" /></S>;
export const IconPlus = () => <S strokeWidth="2.6"><path d="M12 5v14M5 12h14" /></S>;
export const IconTrash = () => <S><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></S>;
export const IconList = () => <S><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></S>;
export const IconUser = () => <S><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></S>;
export const IconStar = () => <S><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></S>;
export const IconHome = () => <S><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></S>;
export const IconChart = () => <S><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></S>;
export const IconWallet = () => <S><path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z" /><path d="M16 14h.01" /></S>;
export const IconTools = () => <S><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6" /></S>;
export const IconDrop = () => <S><path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z" /></S>;
export const IconRefresh = () => <S><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" /></S>;
export const IconBook = () => <S><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></S>;
export const IconGear = ({ spin }) => (
  <S>
    <g className={spin ? 'gear-spin' : ''}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </g>
  </S>
);
export const IconCalendar = () => <S><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></S>;
export const IconX = () => <S><path d="M18 6 6 18M6 6l12 12" /></S>;
export const IconMore = () => <S><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></S>;
export const IconRepeat = () => <S><path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></S>;
export const IconPencil = () => <S><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></S>;
export const IconEye = () => <S><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></S>;
export const IconEyeOff = () => <S><path d="M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3 3.9M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" /></S>;
export const IconPalm = () => <S><path d="M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4" /><path d="M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3" /><path d="M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35" /><path d="M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14" /></S>;
export const IconClock = () => <S><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></S>;
export const IconCheck = () => <S><path d="M20 6 9 17l-5-5" /></S>;
export const IconCheckSquare = () => <S><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="m8 12 3 3 5-6" /></S>;
export const IconUndo = () => <S><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></S>;
export const IconGrip = () => <S><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></S>;
export const IconAlert = () => <S><circle cx="12" cy="12" r="9" /><path d="M12 8v4.5M12 16h.01" /></S>;
export const IconTrend = () => <S><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></S>;
export const IconChevDown = () => <S><path d="m6 9 6 6 6-6" /></S>;
export const IconChevRight = () => <S><path d="m9 6 6 6-6 6" /></S>;
export const IconBell = () => <S><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></S>;
export const IconBellOff = () => <S><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7M10.3 21a1.94 1.94 0 0 0 3.4 0M2 2l20 20" /></S>;
export const IconSyringe = () => <S><path d="m18 2 4 4M17 7l3-3M19 9 8.7 19.3a2.4 2.4 0 0 1-3.4 0l-.6-.6a2.4 2.4 0 0 1 0-3.4L15 5M9 11l4 4M5 19l-3 3M14 4l6 6" /></S>;
export const IconHeart = () => <S><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z" /></S>;
export const IconGift = () => <S><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></S>;
export const IconTimeline = () => <S><circle cx="6" cy="5" r="2" /><circle cx="6" cy="12" r="2" /><circle cx="6" cy="19" r="2" /><path d="M6 7v3M6 14v3M11 5h9M11 12h9M11 19h6" /></S>;
export const IconChevUp = () => <S><path d="m18 15-6-6-6 6" /></S>;
export const IconSort = () => <S><path d="m21 16-4 4-4-4" /><path d="M17 20V4" /><path d="m3 8 4-4 4 4" /><path d="M7 4v16" /></S>;
export const IconSparkle = () => <S><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z" /></S>;
export const IconTrain = () => <S><rect x="5" y="3" width="14" height="14" rx="3" /><path d="M5 11h14M9 21l-2-4M15 21l2-4" /><circle cx="9" cy="14" r=".6" /><circle cx="15" cy="14" r=".6" /></S>;
export const IconBuilding = () => <S><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" /></S>;
export const IconBeach = () => <S><path d="M12 12 4 20M3 9a9 9 0 0 1 15-3l-6 6M21 21H8" /></S>;
export const IconHourglass = () => <S><path d="M6 2h12M6 22h12M7 2v4a5 5 0 0 0 10 0V2M7 22v-4a5 5 0 0 1 10 0v4" /></S>;
export const IconAddSquare = () => <S><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><path d="M12 8v8M8 12h8" /></S>;
