// Illustrated, animated header scenes. Every tab shares the same seaside; the sky, sea, sun/moon
// and lights follow the real time of day (dawn · day · dusk · night), and each tab adds its own motif.
import { useEffect, useState } from 'react';

export function phaseOf(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 7) return 'dawn';
  if (h >= 7 && h < 16.5) return 'day';
  if (h >= 16.5 && h < 19.25) return 'dusk';
  return 'night';
}

export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

const PAL = {
  dawn: { sky: ['#F4B3A4', '#F9D6BE', '#FDF0DD'], sea: ['#7FA8D0', '#4A79A8'], wave: '#B8D0EA', sand: '#F2DDB8', ink: '#33415F', dark: false },
  day: { sky: ['#8CC4EE', '#CBE6F8', '#F6E7D2'], sea: ['#5BA4D6', '#2F6FA8'], wave: '#8DC3E8', sand: '#F2DDB8', ink: '#33415F', dark: false },
  dusk: { sky: ['#4E5794', '#D9877A', '#F4C08C'], sea: ['#4A6A9E', '#2C4A7A'], wave: '#8AA0CC', sand: '#D9B892', ink: '#2A3352', dark: true },
  night: { sky: ['#1A254B', '#33407A', '#55599A'], sea: ['#2C3D6E', '#1A284D'], wave: '#5E74AE', sand: '#8C86A8', ink: '#141C38', dark: true },
};

const STARS = [[30, 40], [80, 22], [130, 60], [170, 30], [215, 88], [250, 36], [290, 70], [335, 26], [60, 110], [190, 140], [345, 120], [110, 150]];

function Sky({ p, phase, w, h, sea, id }) {
  return (
    <>
      <defs>
        <linearGradient id={`sk${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} /><stop offset="0.62" stopColor={p.sky[1]} /><stop offset="1" stopColor={p.sky[2]} />
        </linearGradient>
        <linearGradient id={`se${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={p.sea[0]} /><stop offset="1" stopColor={p.sea[1]} /></linearGradient>
      </defs>
      <rect width={w} height={sea} fill={`url(#sk${id})`} />
      {(phase === 'night' || phase === 'dusk') && STARS.map(([x, y], i) => (
        <circle key={i} className="twinkle" cx={x} cy={y * (sea / 300)} r={i % 3 ? 1.2 : 1.7} fill="#fff" opacity={phase === 'dusk' ? 0.5 : 0.9} style={{ animationDelay: `${(i * 0.37) % 2.6}s` }} />
      ))}
      <rect y={sea} width={w} height={h - sea} fill={`url(#se${id})`} />
      <g className="waves"><path d={`M0 ${sea + 20} ${Array.from({ length: 12 }, () => 'q20 -5 40 0 t40 0').join(' ')}`} fill="none" stroke={p.wave} strokeWidth="2" opacity=".7" /></g>
      <g className="waves b"><path d={`M-40 ${sea + 46} ${Array.from({ length: 12 }, () => 'q24 -6 48 0 t48 0').join(' ')}`} fill="none" stroke={p.wave} strokeWidth="2" opacity=".45" /></g>
    </>
  );
}

function Clouds({ p, phase, sea }) {
  const op = phase === 'night' ? 0.18 : phase === 'dusk' ? 0.45 : 0.85;
  const fill = phase === 'night' ? '#C9CDF0' : '#fff';
  return (
    <>
      <g className="drift"><ellipse cx="300" cy={sea * 0.58} rx="40" ry="12" fill={fill} opacity={op} /><ellipse cx="284" cy={sea * 0.55} rx="20" ry="11" fill={fill} opacity={op} /></g>
      <g className="drift slow"><ellipse cx="70" cy={sea * 0.66} rx="34" ry="10" fill={fill} opacity={op * 0.85} /><ellipse cx="86" cy={sea * 0.63} rx="17" ry="9" fill={fill} opacity={op * 0.85} /></g>
      {phase !== 'night' && (
        <g className="fly"><path d={`M0 ${sea * 0.38} q6 -6 12 0 q6 -6 12 0`} fill="none" stroke={p.ink} strokeWidth="1.6" strokeLinecap="round" /><path d={`M22 ${sea * 0.44} q4 -4 8 0 q4 -4 8 0`} fill="none" stroke={p.ink} strokeWidth="1.3" strokeLinecap="round" /></g>
      )}
    </>
  );
}

// Sun or moon in a corner, placed by phase (Today draws its own on the day arc).
function Orb({ phase, x = 300, y = 66, sea }) {
  if (phase === 'night') {
    return (<g><circle cx={x} cy={y} r="22" fill="#F6E7B8" /><circle cx={x + 10} cy={y - 7} r="20" fill="#2A3566" /></g>);
  }
  // Dawn and dusk: low on the horizon, so it never sits behind the title.
  const low = phase !== 'day';
  const yy = low ? sea - 14 : y;
  const xx = low ? 250 : x;
  const col = phase === 'day' ? '#FFD36E' : '#FFB36B';
  return (<g><circle className="glow" cx={xx} cy={yy} r="40" fill={col} opacity=".35" /><circle cx={xx} cy={yy} r="24" fill={col} /></g>);
}

// ---------- per-tab motifs (night lights them up) ----------
const MOTIFS = {
  lighthouse: (p, n, sea) => (
    <>
      <path d={`M280 ${sea + 4} q18 -22 46 -20 q30 2 44 20z`} fill={p.ink} />
      <rect x="313" y={sea - 64} width="16" height="52" fill="#fff" />
      <rect x="313" y={sea - 50} width="16" height="9" fill="#E0605A" /><rect x="313" y={sea - 30} width="16" height="9" fill="#E0605A" />
      <path d={`M309 ${sea - 64} h24 l-4 -10 h-16z`} fill={p.ink} />
      <rect x="316" y={sea - 82} width="10" height="9" fill="#FFD36E" />
      {n && (
        <>
          <defs><linearGradient id="beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stopColor="#FFE9A8" stopOpacity=".55" /><stop offset="1" stopColor="#FFE9A8" stopOpacity="0" /></linearGradient></defs>
          <path className="glow" d={`M321 ${sea - 78} L210 ${sea - 96} L210 ${sea - 62}z`} fill="url(#beam)" />
        </>
      )}
      <path d={`M312 ${sea - 82} h18 l-9 -9z`} fill="#E0605A" />
      <g className="bob"><path d={`M74 ${sea + 36} h44 l-7 10 h-30z`} fill={p.ink} /><path d={`M96 ${sea + 34} v-36 l20 32z`} fill="#fff" /><path d={`M94 ${sea + 34} v-28 l-16 26z`} fill="#F2B36B" /></g>
    </>
  ),
  kites: (p, n, sea) => (
    <>
      <g className="sway"><path d="M290 40 l18 22 -18 22 -18 -22z" fill="#E0605A" /><path d="M290 40 v44 M272 62 h36" stroke="#fff" strokeWidth="1.2" /></g>
      <path d={`M290 84 q-10 30 10 60 q-14 30 -4 ${sea - 144}`} fill="none" stroke={p.ink} strokeWidth="1" />
      <g className="sway" style={{ animationDelay: '-2s' }}><path d="M332 92 l12 14 -12 14 -12 -14z" fill="#F2B36B" /></g>
      <path d={`M332 120 q8 30 -6 ${sea - 120}`} fill="none" stroke={p.ink} strokeWidth="1" />
    </>
  ),
  hill: (p, n, sea) => (
    <>
      <path d={`M196 ${sea} q60 -110 170 -120 v120z`} fill={n ? '#3E6B66' : '#7BC29A'} />
      <path d={`M226 ${sea} q40 -30 60 -60 t50 -50`} fill="none" stroke="#F6E7D2" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 9" opacity=".9" />
      <g className="flutter"><path d={`M338 ${sea - 120} v-34 l20 8 -20 8`} fill="#E0605A" stroke={p.ink} strokeWidth="1.5" /></g>
      <g className="flutter" style={{ animationDelay: '-.6s' }}><path d={`M286 ${sea - 64} v-20 l12 5 -12 5`} fill="#F2B36B" stroke={p.ink} strokeWidth="1.2" /></g>
      <g className="flutter" style={{ animationDelay: '-1s' }}><path d={`M252 ${sea - 28} v-18 l11 4 -11 4`} fill="#fff" stroke={p.ink} strokeWidth="1.2" /></g>
    </>
  ),
  mosque: (p, n, sea) => {
    const c = n ? '#F6E7D2' : '#FFF7EA';
    return (
      <>
        <path d={`M206 ${sea + 2} q80 -16 160 0z`} fill={p.sand} opacity=".5" />
        <g fill={c}>
          <rect x="222" y={sea - 68} width="10" height="68" /><path d={`M220 ${sea - 68} h14 l-7 -16z`} />
          <rect x="326" y={sea - 68} width="10" height="68" /><path d={`M324 ${sea - 68} h14 l-7 -16z`} />
          <rect x="240" y={sea - 40} width="78" height="40" /><path d={`M246 ${sea - 40} a33 30 0 0 1 66 0z`} />
          <rect x="277" y={sea - 84} width="4" height="10" /><circle cx="279" cy={sea - 86} r="3" />
        </g>
        <path d={`M268 ${sea} v-16 a11 11 0 0 1 22 0 v16z`} fill={n ? '#FFD36E' : '#4A4F86'} className={n ? 'glow' : ''} />
        {n && <><rect x="226" y={sea - 52} width="3" height="5" fill="#FFD36E" /><rect x="330" y={sea - 52} width="3" height="5" fill="#FFD36E" /></>}
      </>
    );
  },
  cricket: (p, n, sea) => (
    <>
      <path d={`M196 ${sea + 4} q84 -18 170 0z`} fill={p.sand} />
      <g stroke="#7A5A3A" strokeWidth="3.5" strokeLinecap="round"><path d={`M296 ${sea + 2} v-40`} /><path d={`M308 ${sea + 2} v-40`} /><path d={`M320 ${sea + 2} v-40`} /></g>
      <path d={`M293 ${sea - 39} h15 M306 ${sea - 39} h16`} stroke="#7A5A3A" strokeWidth="2.5" strokeLinecap="round" />
      <g className="sway"><path d={`M240 ${sea - 4} l26 -44`} stroke="#C9A06A" strokeWidth="7" strokeLinecap="round" /><path d={`M264 ${sea - 44} l6 -10`} stroke={p.ink} strokeWidth="4" strokeLinecap="round" /></g>
      <g className="bob"><circle cx="350" cy={sea - 80} r="7" fill="#C2453F" /></g>
    </>
  ),
  palm: (p, n, sea) => (
    <>
      <path d={`M240 ${sea + 4} q40 -14 126 0z`} fill={p.sand} />
      <path d={`M286 ${sea + 4} q6 -60 26 -96`} fill="none" stroke="#7A5A3A" strokeWidth="7" strokeLinecap="round" />
      <g className="sway"><path d={`M312 ${sea - 92} q-30 -12 -50 8 M312 ${sea - 92} q-20 -26 -44 -18 M312 ${sea - 92} q20 -22 44 -12 M312 ${sea - 92} q30 0 38 22 M312 ${sea - 92} q-4 -26 8 -40`} fill="none" stroke={n ? '#2B6B55' : '#2F8F64'} strokeWidth="7" strokeLinecap="round" /></g>
    </>
  ),
  coins: (p, n, sea) => (
    <>
      <path d={`M250 ${sea + 4} q50 -16 116 0z`} fill={p.sand} />
      <g fill="#F2B84B" stroke="#B8812A" strokeWidth="1.5">
        {[0, 8, 16, 24].map((k) => <ellipse key={k} cx="300" cy={sea - 10 - k} rx="22" ry="7" />)}
        <ellipse cx="336" cy={sea - 10} rx="18" ry="6" /><ellipse cx="336" cy={sea - 17} rx="18" ry="6" />
      </g>
      <g className="glow"><path d={`M300 ${sea - 44} v-8 m-4 4 h8`} stroke="#FFE7A0" strokeWidth="2" /></g>
    </>
  ),
  house: (p, n, sea) => (
    <>
      <path d={`M230 ${sea + 4} q60 -20 136 0z`} fill={p.sand} />
      <rect x="276" y={sea - 50} width="56" height="44" fill="#fff" />
      <path d={`M268 ${sea - 48} l36 -30 36 30z`} fill="#E0605A" />
      <rect x="296" y={sea - 30} width="16" height="24" fill={p.ink} />
      <rect x="282" y={sea - 40} width="10" height="10" fill={n ? '#FFD36E' : '#BFE0F5'} className={n ? 'glow' : ''} />
      <rect x="316" y={sea - 40} width="10" height="10" fill={n ? '#FFD36E' : '#BFE0F5'} className={n ? 'glow' : ''} />
      <rect x="322" y={sea - 80} width="8" height="18" fill={p.ink} />
      <path className="smoke" d={`M326 ${sea - 84} q-6 -10 2 -18 q8 -8 0 -18`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
      <circle cx="352" cy={sea - 14} r="10" fill="#2F8F64" /><rect x="350" y={sea - 10} width="4" height="12" fill="#7A5A3A" />
    </>
  ),
  books: (p, n, sea) => (
    <>
      <path d={`M240 ${sea + 4} q60 -16 126 0z`} fill={p.sand} />
      <rect x="270" y={sea - 18} width="80" height="14" rx="2" fill="#6A4FC4" />
      <rect x="276" y={sea - 32} width="70" height="14" rx="2" fill="#2B79C2" />
      <rect x="266" y={sea - 46} width="74" height="14" rx="2" fill="#E0605A" />
      <rect x="280" y={sea - 60} width="62" height="14" rx="2" fill="#F2B36B" />
      <g className="flutter"><path d={`M296 ${sea - 60} q14 -12 30 0 q-14 -4 -30 0z`} fill="#fff" /></g>
      {n && <circle className="glow" cx="311" cy={sea - 70} r="16" fill="#FFE9A8" opacity=".3" />}
    </>
  ),
  train: (p, n, sea) => (
    <>
      <path d={`M150 ${sea - 14} h216`} stroke={p.ink} strokeWidth="5" />
      {[170, 222, 274, 326].map((x) => <path key={x} d={`M${x} ${sea + 6} v-10 a20 10 0 0 1 40 0 v10`} fill="none" stroke={p.ink} strokeWidth="5" />)}
      <g transform="translate(0 20)"><g className="mz-train">
        <rect x="196" y={sea - 58} width="46" height="22" rx="5" fill="#E0605A" />
        <rect x="246" y={sea - 58} width="46" height="22" rx="5" fill="#2B79C2" />
        <rect x="296" y={sea - 58} width="40" height="22" rx="5" fill="#2B79C2" />
        <path d={`M336 ${sea - 58} h8 q10 0 12 14 v8 h-20z`} fill="#2B79C2" />
        {[202, 214, 226, 252, 264, 276, 302, 314].map((x) => <rect key={x} x={x} y={sea - 53} width="8" height="7" rx="1.5" fill={n ? '#FFD36E' : '#DDEFFB'} className={n ? 'glow' : ''} />)}
        {n && <path className="glow" d={`M356 ${sea - 46} l40 -6 v14z`} fill="#FFE9A8" opacity=".5" />}
      </g></g>
    </>
  ),
  balloons: (p, n, sea) => (
    <>
      <path d={`M240 ${sea + 4} q60 -16 126 0z`} fill={p.sand} />
      {[[268, 70, '#F2B36B', 0], [304, 48, '#E0605A', -1.2], [334, 82, '#6FB1E4', -2.2]].map(([x, y, c, d]) => (
        <g key={x} className="bob" style={{ animationDelay: `${d}s` }}>
          <path d={`M${x} ${y + 24} q-6 30 4 ${sea - y - 30}`} fill="none" stroke={p.ink} strokeWidth="1" />
          <ellipse cx={x} cy={y} rx="16" ry="20" fill={c} /><path d={`M${x - 3} ${y + 20} h6 l-3 5z`} fill={c} />
          <ellipse cx={x - 6} cy={y - 7} rx="4" ry="6" fill="#fff" opacity=".35" />
        </g>
      ))}
    </>
  ),
  flowers: (p, n, sea) => (
    <>
      <path d={`M226 ${sea + 4} q70 -22 140 0z`} fill={n ? '#3E6B66' : '#7BC29A'} />
      {[[256, 34, '#E0605A'], [286, 52, '#F2B36B'], [314, 40, '#C98BD8'], [342, 30, '#E0605A']].map(([x, h, c], i) => (
        <g key={x} className="sway" style={{ animationDelay: `${-i * 0.7}s`, transformOrigin: `${x}px ${sea}px` }}>
          <path d={`M${x} ${sea} v-${h}`} stroke="#2F8F64" strokeWidth="3" />
          <path d={`M${x} ${sea - h / 2} q8 -8 14 -4 q-6 8 -14 4z`} fill="#2F8F64" />
          {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={x + 7 * Math.cos((a * Math.PI) / 180)} cy={sea - h + 7 * Math.sin((a * Math.PI) / 180)} r="6" fill={c} />)}
          <circle cx={x} cy={sea - h} r="4" fill="#FFD36E" />
        </g>
      ))}
    </>
  ),
  mushaf: (p, n, sea) => (
    <>
      <path d={`M200 ${sea + 4} q60 -24 166 -6 v10z`} fill={p.sand} />
      {[[232, 70, 0], [262, 92, -1.4]].map(([x, y, d]) => (
        <g key={x} className="bob" style={{ animationDelay: `${d}s` }}>
          <path d={`M${x} 0 v${y - 14}`} stroke={p.ink} strokeWidth="1" />
          <path d={`M${x - 8} ${y - 14} h16 l-3 -5 h-10z`} fill="#B8812A" />
          <path d={`M${x - 9} ${y - 14} q9 30 18 0z`} fill={n ? '#FFD36E' : '#F2B84B'} className={n ? 'glow' : ''} />
          <path d={`M${x - 5} ${y + 2} h10`} stroke="#B8812A" strokeWidth="2" />
        </g>
      ))}
      <path d={`M298 ${sea - 2} l24 -30 l24 30 M306 ${sea - 2} l16 -20 l16 20`} fill="none" stroke="#8A5E12" strokeWidth="4" strokeLinecap="round" />
      <path d={`M322 ${sea - 36} q-16 -8 -32 -2 v-14 q16 -6 32 2z`} fill="#fff" />
      <path d={`M322 ${sea - 36} q16 -8 32 -2 v-14 q-16 -6 -32 2z`} fill="#F6EEDC" />
      <path d={`M296 ${sea - 46} q12 -4 22 0 M296 ${sea - 41} q12 -4 22 0 M326 ${sea - 46} q12 -4 22 0 M326 ${sea - 41} q12 -4 22 0`} stroke="#13808A" strokeWidth="1.2" fill="none" opacity=".7" />
      {n && <circle className="glow" cx="322" cy={sea - 44} r="26" fill="#FFE9A8" opacity=".25" />}
    </>
  ),
  journal: (p, n, sea) => (
    <>
      <path d={`M236 ${sea} q6 -10 14 0z M246 ${sea} v-30 l16 28z`} fill={p.sand} />
      <g className="bob"><path d={`M240 ${sea - 2} h28 l-4 8 h-20z`} fill={p.ink} /></g>
      <path d={`M300 ${sea + 10} q30 -4 60 0`} stroke="#F6E7B8" strokeWidth="2" opacity=".5" />
    </>
  ),
};

// Today's sun/moon travels along an arc from 06:00 to 23:00; time blocks sit on it as dots.
function DayArc({ now, blocks, sea, phase }) {
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const pos = (min) => {
    const t = Math.max(0, Math.min(1, (min - 360) / (17 * 60)));
    const a = Math.PI * (1 - t);
    return { x: 183 + 150 * Math.cos(a), y: sea - 150 * Math.sin(a) };
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const s = pos(nowMin);
  const night = phase === 'night';
  return (
    <>
      <path d={`M33 ${sea} A150 150 0 0 1 333 ${sea}`} fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity=".85" />
      {blocks.map((b, i) => {
        const q = pos(toMin(b.start));
        const past = toMin(b.end) <= nowMin;
        return <circle key={i} cx={q.x} cy={q.y} r="5" fill={past ? '#fff' : b.color || '#4453D8'} stroke="#fff" strokeWidth="2.5" />;
      })}
      {night ? (
        <g><circle cx={s.x} cy={s.y} r="20" fill="#F6E7B8" /><circle cx={s.x + 9} cy={s.y - 6} r="18" fill="#2A3566" /></g>
      ) : (
        <g><circle className="glow" cx={s.x} cy={s.y} r="40" fill="#FFD36E" opacity=".35" /><circle cx={s.x} cy={s.y} r="22" fill={phase === 'day' ? '#FFD36E' : '#FFB36B'} /></g>
      )}
    </>
  );
}

export default function Scene({ motif = 'lighthouse', height = 250, today = null, children, className = '' }) {
  const now = useNow();
  const phase = phaseOf(now);
  const p = PAL[phase];
  const w = 366;
  const sea = Math.round(height * (today ? 0.51 : 0.8));
  const id = motif + height;
  const night = p.dark;
  const Motif = MOTIFS[motif] || MOTIFS.lighthouse;
  return (
    <div className={`mz-hero ${night ? 'night' : ''} ${className}`} style={{ height }}>
      <svg className="scene" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <Sky p={p} phase={phase} w={w} h={height} sea={sea} id={id} />
        <Clouds p={p} phase={phase} sea={sea} />
        {today ? <DayArc now={now} blocks={today.blocks} sea={sea} phase={phase} /> : <Orb phase={phase} sea={sea} x={motif === 'mosque' || motif === 'journal' ? 330 : motif === 'train' || motif === 'balloons' ? 200 : 300} y={phase === 'night' ? 50 : 66} />}
        {Motif(p, night, sea)}
      </svg>
      {children}
    </div>
  );
}
