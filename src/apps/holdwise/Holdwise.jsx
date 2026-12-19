import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useData } from '../../core/store.js';
import { uid } from '../../core/platform.js';
import { formatMonth, formatDate, todayISO, addDays, daysBetween } from '../../core/dates.js';
import { AppFrame, Sheet, SheetActions, Seg, DateField, useToast, useConfirm } from '../../shell/ui.jsx';
import { IconChart, IconWallet, IconTools, IconRefresh, IconHome, HoldwiseIcon } from '../../shell/icons.jsx';
import {
  portfolio, goldSilverRatio, classifyRatio, convert, sipFutureValue, metalTotals, sipTotals, inr, g22Of, g22PrevOf, gold22Of, savaranOf,
  toSavaran, pctOf, fmtPct, purchaseNow, overallGain, axisInr, trendRanges, trendSlice, PAVUN_GRAMS,
} from './calc.js';
import { portfolioChange } from '../../core/home.js';
import { FUND, sipDate, unitsFor } from './fund.js';
import { refreshRates, getRateStatus, onRateStatus, isStale } from './service.js';

const thisMonth = () => new Date().toISOString().slice(0, 7);
const fmtG = (g) => `${(+g.toFixed(3)).toLocaleString('en-IN')} g`;
const fmtSav = (g) => `${toSavaran(g).toLocaleString('en-IN')} savaran`;
const sign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '');
function useRateStatus() {
  return useSyncExternalStore(onRateStatus, getRateStatus);
}

function RateStatus({ rates }) {
  const status = useRateStatus();
  const time = rates ? new Date(rates.ts) : null;
  const sameDay = time && time.toDateString() === new Date().toDateString();
  const when = time ? (sameDay ? time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : time.toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) : null;
  return (
    <>
      <div className="row small muted" style={{ fontWeight: 600 }}>
        <span className={'status-dot' + (status.state === 'live' ? ' live' : '')} />
        {status.state === 'loading' ? 'Fetching Trichy rates…'
          : status.state === 'live' ? `Live · Trichy · ${when}`
          : rates ? `Last saved rates · ${when}` : 'No rates yet'}
      </div>
      {status.state === 'error' && (
        <div className="banner warn">
          Couldn't refresh rates: {status.error}{rates ? ' Showing the last saved rates.' : ''}
        </div>
      )}
    </>
  );
}

const Heading = ({ children }) => <div className="group-heading">{children}</div>;
const Change = ({ value }) => (
  <span className={'chg ' + (value > 0 ? 'up' : value < 0 ? 'down' : 'muted')}>
    {Number.isFinite(value) ? `${sign(value)}${inr(Math.abs(value))}` : '--'}
  </span>
);

function RateCards({ rates }) {
  // big = the larger unit's price and change: { price, change }.
  const card = (cls, label, price, prev, bigLabel, big) => (
    <div className={'rate-card ' + cls}>
      <div className="label">{label}</div>
      <div className="value">{rates ? inr(price) : '₹--'}<span className="small muted">/g</span></div>
      <Change value={rates ? price - prev : NaN} />
      <div className="rate-sub">
        <span className="label">{bigLabel}</span>
        <b>{rates ? inr(big.price) : '₹--'}</b>
        <Change value={rates ? big.change : NaN} />
      </div>
    </div>
  );
  return (
    <div className="grid3">
      {card('g24', 'Gold 24K', rates?.g24, rates?.g24prev, '1 Savaran', savaranOf(rates, '24'))}
      {card('g22', 'Gold 22K', g22Of(rates), g22PrevOf(rates), '1 Savaran', savaranOf(rates, '22'))}
      {card('s', 'Silver', rates?.s, rates?.sprev, '1 kg', { price: rates?.s * 1000, change: (rates?.s - rates?.sprev) * 1000 })}
    </div>
  );
}

function Overview({ data }) {
  const rates = data.lastRates;
  const p = portfolio(data, rates);
  const ratio = rates ? goldSilverRatio(rates.g24, rates.s) : null;
  const cls = classifyRatio(ratio);
  const empty = p.gold.grams === 0 && p.silver.grams === 0 && p.sip.value === 0;
  const today = rates ? portfolioChange(data) : null;
  const overall = overallGain(p);
  // Gain on one line ("+₹3,04,804"), then "+77% · 6.5 savaran" under it.
  const gainLines = (gain, invested, extra, fallback) => {
    const known = Number.isFinite(gain) && invested > 0;
    return (
      <>
        {known ? <div className={'small ' + (gain >= 0 ? 'up' : 'down')}>{sign(gain) + inr(Math.abs(gain))}</div> : <div className="small muted">{fallback}</div>}
        {known && <div className={'small ' + (gain >= 0 ? 'up' : 'down')}>{fmtPct(pctOf(gain, invested))}</div>}
        {extra && <div className="small muted stat-extra">{extra}</div>}
      </>
    );
  };
  return (
    <>
      <RateStatus rates={rates} />
      <div className="card">
        <div className="small muted" style={{ fontWeight: 700 }}>NET WORTH</div>
        <div className="big-number">{rates ? inr(p.netWorth) : '₹--'}</div>
        {(today != null || overall) && (
          <div className="nw-change">
            {today != null && Math.abs(today) >= 0.5 && <span className={today > 0 ? 'up' : 'down'}>{today > 0 ? '▲' : '▼'} {inr(Math.abs(today))} today</span>}
            {today != null && Math.abs(today) < 0.5 && <span className="muted">No change today</span>}
            {overall && <span className={overall.gain >= 0 ? 'up' : 'down'}>{sign(overall.gain)}{inr(Math.abs(overall.gain))} overall · {fmtPct(overall.pct)}</span>}
          </div>
        )}
        <div className="alloc-bar">
          <span style={{ width: `${p.allocation.gold}%`, background: 'var(--gold)' }} />
          <span style={{ width: `${p.allocation.silver}%`, background: 'var(--silver)' }} />
          <span style={{ width: `${p.allocation.sip}%`, background: 'var(--sip)' }} />
        </div>
        <div className="legend">
          <span><i style={{ background: 'var(--gold)' }} />Gold {p.allocation.gold.toFixed(0)}%</span>
          <span><i style={{ background: 'var(--silver)' }} />Silver {p.allocation.silver.toFixed(0)}%</span>
          <span><i style={{ background: 'var(--sip)' }} />SIP {p.allocation.sip.toFixed(0)}%</span>
        </div>
        {empty && <div className="small muted" style={{ marginTop: 10 }}>Tap + to add gold, silver or a SIP instalment.</div>}
      </div>
      <Heading>Today's rates · Trichy</Heading>
      <RateCards rates={rates} />
      <Heading>Your holdings · current value</Heading>
      <div className="grid3">
        <div className="stat">
          <div className="label">Gold</div><div className="value">{rates ? inr(p.gold.value) : '--'}</div>
          {gainLines(p.gold.gain, p.gold.invested, p.gold.grams > 0 && fmtSav(p.gold.grams), fmtG(p.gold.grams))}
        </div>
        <div className="stat">
          <div className="label">Silver</div><div className="value">{rates ? inr(p.silver.value) : '--'}</div>
          {gainLines(p.silver.gain, p.silver.invested, p.silver.grams > 0 && fmtG(p.silver.grams), fmtG(p.silver.grams))}
        </div>
        <div className="stat">
          <div className="label">SIP</div><div className="value">{inr(p.sip.value)}</div>
          {gainLines(data.fund?.nav ? p.sip.gain : NaN, p.sip.invested, p.sip.invested > 0 && `${p.sip.units.toFixed(1)} units${p.sip.pending ? ` · ${p.sip.pending} pending` : ''}`, 'invested')}
        </div>
      </div>
      <div className="card ratio-card">
        <div className="ratio-row">
          <h2>Gold–silver ratio</h2>
          {cls && <span className={'ratio-status ' + cls.key}>{cls.label}</span>}
          <b className="ratio-num">{ratio ? ratio.toFixed(1) : '--'}</b>
        </div>
        <div className="ratio-scale slim"><div className="ratio-marker" style={{ left: `${ratio ? Math.min(100, (ratio / 120) * 100) : 50}%` }} /></div>
        <div className="ratio-ends small muted"><span>Gold zone · under 60</span><span>Silver zone · over 80</span></div>
        {cls && <p className="small muted" style={{ marginTop: 6, lineHeight: 1.4 }}>{cls.advice}</p>}
      </div>
    </>
  );
}

function OpeningBalance({ data, setData, metal }) {
  const ob = data.openingBalances[metal];
  const [edit, setEdit] = useState(false);
  const [grams, setGrams] = useState(String(ob.grams || ''));
  const [invested, setInvested] = useState(String(ob.invested || ''));
  if (!edit) {
    return (
      <button className="chip" onClick={() => setEdit(true)}>
        Opening balance: {fmtG(ob.grams)}{ob.invested ? ` · ${inr(ob.invested)}` : ''}
      </button>
    );
  }
  return (
    <div className="grid2" style={{ alignItems: 'end' }}>
      <div className="field" style={{ margin: 0 }}><label>Grams held before</label><input type="number" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} /></div>
      <div className="field" style={{ margin: 0 }}><label>Invested (₹)</label><input type="number" inputMode="decimal" value={invested} onChange={(e) => setInvested(e.target.value)} /></div>
      <button className="btn" style={{ gridColumn: '1 / -1' }} onClick={() => {
        const g = Math.max(0, parseFloat(grams) || 0);
        const i = Math.max(0, parseFloat(invested) || 0);
        setData({ ...data, openingBalances: { ...data.openingBalances, [metal]: { grams: g, invested: i } } });
        setEdit(false);
      }}>Save opening balance</button>
    </div>
  );
}

function Holdings({ data, onEdit }) {
  const rates = data.lastRates;
  const metalBlock = (metal, label, color, soft) => {
    const t = metalTotals(data, metal);
    const rate = rates ? (metal === 'gold' ? rates.g24 : rates.s) : null;
    const list = [...data.purchases[metal]].sort((a, b) => b.m.localeCompare(a.m));
    return (
      <div className="card">
        <div className="metal-head" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0, color }}>{label}</h2>
          <span className="pill-total" style={{ background: soft }}>{fmtG(t.grams)}{metal === 'gold' && t.grams > 0 ? ` · ${fmtSav(t.grams)}` : ''}</span>
        </div>
        <OpeningBalance data={data} setData={onEdit.setData} metal={metal} />
        <div className="hw-rows">
          {list.map((p) => {
            const now = purchaseNow(p, rate);
            return (
              <button type="button" className="hw-row" key={p.id} onClick={() => onEdit.open(metal, p)}>
                <span className="hw-row-main">
                  <b>{fmtG(p.grams)}</b> <span className="muted small">· {formatMonth(p.m)}</span>
                  {now.perGram && <span className="hw-row-sub">{inr(now.perGram)}/g paid</span>}
                </span>
                <span className="hw-row-end">
                  <span className="hw-row-val">{inr(p.invested)}{now.value != null && <> → <b>{inr(now.value)}</b></>}</span>
                  {now.pct != null && <span className={'hw-row-sub ' + (now.gain >= 0 ? 'up' : 'down')}>{sign(now.gain)}{inr(Math.abs(now.gain))} · {fmtPct(now.pct)}</span>}
                </span>
              </button>
            );
          })}
          {!list.length && <div className="small muted">No {label.toLowerCase()} purchases yet.</div>}
        </div>
      </div>
    );
  };
  const sips = [...data.sips].sort((a, b) => sipDate(b).localeCompare(sipDate(a)));
  const t = sipTotals(data);
  const status = useRateStatus();
  return (
    <>
      {metalBlock('gold', 'Gold', 'var(--gold)', 'var(--gold-soft)')}
      {metalBlock('silver', 'Silver', 'var(--silver)', 'var(--silver-soft)')}
      <div className="card">
        <div className="metal-head" style={{ marginBottom: 4 }}>
          <h2 style={{ margin: 0, color: 'var(--sip)' }}>SIP · {FUND.name}</h2>
          <span className="pill-total" style={{ background: 'var(--sip-soft)' }}>{inr(t.value)}</span>
        </div>
        <div className="small muted" style={{ marginBottom: 10 }}>
          {FUND.plan}
          {t.nav ? ` · NAV ₹${t.nav.toFixed(2)} on ${formatDate(data.fund.date, { day: 'numeric', month: 'short' })}` : ' · NAV not loaded yet'}
        </div>
        {sips.length > 0 && (
          <div className="grid3" style={{ marginBottom: 10 }}>
            <div className="stat"><div className="label">Invested</div><div className="value">{inr(t.invested)}</div></div>
            <div className="stat"><div className="label">Units</div><div className="value">{t.units ? t.units.toFixed(3) : '--'}</div></div>
            <div className="stat"><div className="label">Gain</div><div className={'value ' + (t.gain >= 0 ? 'up' : 'down')}>{t.nav ? `${sign(t.gain)}${inr(Math.abs(t.gain))}` : '--'}</div>{t.nav && <div className={'small ' + (t.gain >= 0 ? 'up' : 'down')}>{fmtPct(pctOf(t.gain, t.invested))}</div>}</div>
          </div>
        )}
        {t.pending > 0 && <div className="small muted" style={{ marginBottom: 8 }}>{t.pending} instalment{t.pending === 1 ? '' : 's'} waiting for the NAV of {t.pending === 1 ? 'its' : 'their'} date — counted at the amount paid for now.</div>}
        {status.fundError && <div className="small coral" style={{ marginBottom: 8 }}>Couldn't refresh the NAV: {status.fundError}</div>}
        <div className="hw-rows">
          {sips.map((x) => (
            <button type="button" className="hw-row" key={x.id} onClick={() => onEdit.open('sip', x)}>
              <span className="hw-row-main">
                <b>{inr(x.amt)}</b> <span className="muted small">· {x.date ? formatDate(x.date) : formatMonth(x.m)}</span>
                <span className="hw-row-sub">{x.units > 0 ? `${x.units.toFixed(3)} units @ ₹${x.nav.toFixed(2)}` : 'Waiting for that day\'s NAV'}</span>
              </span>
              {x.units > 0 && t.nav && (
                <span className="hw-row-end">
                  <span className="hw-row-val"><b>{inr(x.units * t.nav)}</b></span>
                  <span className={'hw-row-sub ' + (x.units * t.nav >= x.amt ? 'up' : 'down')}>{fmtPct(pctOf(x.units * t.nav - x.amt, x.amt))}</span>
                </span>
              )}
            </button>
          ))}
          {!sips.length && <div className="small muted">No SIP instalments yet. Tap + and pick SIP.</div>}
        </div>
      </div>
    </>
  );
}

// Quick values for the converter: amounts in ₹, or weights per metal.
const QUICK_AMOUNTS = [10000, 50000, 100000];
const QUICK_GRAMS = { gold: [[1, '1 g'], [PAVUN_GRAMS, '1 savaran'], [10, '10 g']], silver: [[100, '100 g'], [500, '500 g'], [1000, '1 kg']] };
const shortRs = (n) => (n >= 100000 ? `₹${n / 100000} L` : `₹${(n / 1000).toLocaleString('en-IN')}K`);

function Tools({ data }) {
  const rates = data.lastRates;
  const [metal, setMetal] = useState('gold');
  const [mode, setMode] = useState('amount');
  const [value, setValue] = useState('');
  const v = parseFloat(value);
  // Gold shows 24K and 22K side by side; silver one result.
  const results = !rates ? [] : metal === 'gold'
    ? [['24K', rates.g24], ['22K', g22Of(rates)]]
    : [['Silver', rates.s]];
  const quick = mode === 'amount' ? QUICK_AMOUNTS.map((n) => [n, shortRs(n)]) : QUICK_GRAMS[metal];
  const fmtOut = (out) => (out === null ? '--' : mode === 'amount' ? fmtG(out) : inr(out));
  const [sipMode, setSipMode] = useState('sip');
  const [amount, setAmount] = useState('5000');
  const [ret, setRet] = useState('12');
  const [years, setYears] = useState('10');
  const fv = sipFutureValue({ mode: sipMode, amount: parseFloat(amount), annualReturn: parseFloat(ret), years: parseFloat(years) });

  return (
    <>
      <div className="card">
        <h2>Convert</h2>
        <div className="field"><Seg options={[['gold', 'Gold'], ['silver', 'Silver']]} value={metal} onChange={(m) => { setMetal(m); if (mode === 'grams') setValue(''); }} /></div>
        <div className="field"><Seg options={[['amount', '₹ → grams'], ['grams', 'grams → ₹']]} value={mode} onChange={(m) => { setMode(m); setValue(''); }} /></div>
        <div className="field">
          <label htmlFor="hw-conv">{mode === 'amount' ? 'Amount (₹)' : 'Weight (g)'}</label>
          <input id="hw-conv" type="text" inputMode="decimal" value={value} placeholder={mode === 'amount' ? 'e.g. 25000' : 'e.g. 8'} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ''))} />
          <div className="chips no-swipe conv-quick">
            {quick.map(([n, l]) => <button type="button" key={l} className={'chip' + (v === n ? ' on' : '')} onClick={() => setValue(String(n))}>{l}</button>)}
          </div>
        </div>
        {!rates ? <div className="small muted">Load rates first to convert.</div> : (
          <div className={'conv-out' + (results.length > 1 ? ' two' : '')}>
            {results.map(([label, rate]) => (
              <div key={label} className={'conv-tile ' + metal}>
                <span className="label">{label}</span>
                <b>{fmtOut(convert(mode, v, rate))}</b>
                <span className="small muted">at {inr(rate)}/g</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card">
        <h2>{sipMode === 'sip' ? 'SIP calculator' : 'Lumpsum calculator'}</h2>
        <div className="field"><Seg options={[['sip', 'Monthly SIP'], ['lumpsum', 'Lumpsum']]} value={sipMode} onChange={setSipMode} /></div>
        <div className="grid3">
          <div className="field"><label>{sipMode === 'sip' ? '₹ / month' : 'Amount ₹'}</label><input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="field"><label>Return %</label><input type="number" inputMode="decimal" value={ret} onChange={(e) => setRet(e.target.value)} /></div>
          <div className="field"><label>Years</label><input type="number" inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} /></div>
        </div>
        {fv ? (
          <>
            <div className="big-number" style={{ fontSize: 26 }}>{inr(fv.total)}</div>
            <div className="alloc-bar"><span style={{ width: `${(fv.invested / fv.total) * 100}%`, background: 'var(--sip)' }} /><span style={{ width: `${(fv.returns / fv.total) * 100}%`, background: 'var(--green-2)' }} /></div>
            <div className="legend"><span><i style={{ background: 'var(--sip)' }} />Invested {inr(fv.invested)}</span><span><i style={{ background: 'var(--green-2)' }} />Returns {inr(fv.returns)}</span></div>
          </>
        ) : <div className="small muted">Enter an amount, return and period.</div>}
      </div>
    </>
  );
}

const METALS = [['g24', 'Gold 24K'], ['g22', 'Gold 22K'], ['s', 'Silver']];
const metalValue = (h, metal) => Math.round(metal === 'g24' ? h.gold : metal === 'g22' ? gold22Of(h) : h.silver);
const signed = (n) => (n > 0 ? `+${n.toLocaleString('en-IN')}` : n < 0 ? `−${Math.abs(n).toLocaleString('en-IN')}` : '0');

function PriceChart({ points, color }) {
  const [hover, setHover] = useState(null);
  const svgRef = useRef(null);
  if (points.length < 2) return <div className="small muted">Not enough history yet — it builds up each day you open Holdwise.</div>;
  const W = 340, H = 190, L = 58, R = 10, T = 16, B = 26;
  const vs = points.map((p) => p.v);
  let min = Math.min(...vs), max = Math.max(...vs);
  if (max === min) { min -= 1; max += 1; }
  const padY = (max - min) * 0.12;
  const lo = min - padY, hi = max + padY;
  const x = (i) => L + (i / (points.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const ticks = [0, 1, 2, 3].map((k) => lo + ((hi - lo) * k) / 3);
  const iMax = vs.indexOf(Math.max(...vs)), iMin = vs.indexOf(Math.min(...vs));
  const xLabels = [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const pick = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - L) / (W - L - R)) * (points.length - 1)))));
  };
  const h = hover !== null ? points[hover] : null;
  const prevH = hover > 0 ? points[hover - 1] : null;
  const gid = 'grad-' + color.replace('#', '');
  const anchor = (i) => (i > (points.length - 1) / 2 ? 'end' : 'start');
  return (
    <div className="chart no-swipe">
      <div className="chart-readout">
        {h
          ? <><b>{inr(h.v)}</b> · {formatDate(h.date, { weekday: 'short', day: 'numeric', month: 'short' })}{prevH && <span className={h.v > prevH.v ? 'up' : h.v < prevH.v ? 'down' : 'muted'}> · {signed(h.v - prevH.v)}</span>}</>
          : <span className="muted">Touch the chart to see a day's rate</span>}
      </div>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v, k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray="3 4" />
            <text x={L - 6} y={y(v) + 3.5} textAnchor="end" className="axis">{axisInr(v)}</text>
          </g>
        ))}
        {xLabels.map((i, k) => (
          <text key={k} x={x(i)} y={H - 7} textAnchor={k === 0 ? 'start' : k === 2 ? 'end' : 'middle'} className="axis">{formatDate(points[i].date, { day: 'numeric', month: 'short' })}</text>
        ))}
        <path d={`${d} L${x(points.length - 1)},${H - B} L${x(0)},${H - B} Z`} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        {points.length <= 45 && points.map((p, i) => <circle key={p.date} cx={x(i)} cy={y(p.v)} r="2.3" fill={color} />)}
        <text x={x(iMax)} y={y(vs[iMax]) - 7} textAnchor={anchor(iMax)} className="axis hl">High {inr(vs[iMax])}</text>
        <text x={x(iMin)} y={y(vs[iMin]) + 15} textAnchor={anchor(iMin)} className="axis hl">Low {inr(vs[iMin])}</text>
        {h && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--ink)" strokeOpacity="0.35" />
            <circle cx={x(hover)} cy={y(h.v)} r="5" fill="#fff" stroke={color} strokeWidth="2.5" />
          </g>
        )}
      </svg>
    </div>
  );
}

function Trend({ data }) {
  const [metal, setMetal] = useState('g24');
  const [range, setRange] = useState('10');
  const series = data.history.map((h) => ({ date: h.date, v: metalValue(h, metal) }));
  const span = series.length > 1 ? daysBetween(series[0].date, series[series.length - 1].date) : 0;
  const ranges = trendRanges(span);
  const { pts, startIdx } = trendSlice(series, ranges.some((r) => r[0] === range) ? range : '10', addDays);
  // Say what is really shown: "last 10 days", "last 31 days", "last 45 days" (when less history than the range).
  const shownDays = pts.length > 1 ? daysBetween(pts[0].date, pts[pts.length - 1].date) + 1 : pts.length;
  const rangeLabel = range === '10' || !ranges.some((r) => r[0] === range) ? `last ${pts.length} days` : `last ${shownDays} days`;
  const first = pts[0]?.v, last = pts[pts.length - 1]?.v;
  const diff = first && last ? last - first : null;
  const rows = pts.map((p, i) => ({ ...p, change: startIdx + i > 0 ? p.v - series[startIdx + i - 1].v : null })).reverse();
  const color = metal === 's' ? '#7d8a93' : '#b8862b';
  return (
    <>
      <div className="card">
        <div className="field"><Seg options={METALS} value={metal} onChange={setMetal} /></div>
        <div className="row between" style={{ marginBottom: 4, alignItems: 'baseline' }}>
          <div className="big-number" style={{ fontSize: 22 }}>{last ? inr(last) : '--'}<span className="small muted">/g</span></div>
          {diff !== null && (
            <div className={diff > 0 ? 'up' : diff < 0 ? 'down' : 'muted'} style={{ fontWeight: 750, textAlign: 'right' }}>
              {signed(diff)} · {sign(diff)}{Math.abs((diff / first) * 100).toFixed(1)}%
              <div className="small muted" style={{ fontWeight: 600 }}>{rangeLabel}</div>
            </div>
          )}
        </div>
        <PriceChart key={metal + range} points={pts} color={color} />
        {ranges.length > 1 && (
          <div className="chips no-swipe trend-ranges">
            {ranges.map(([id, label]) => <button type="button" key={id} className={'chip' + (range === id ? ' on' : '')} onClick={() => setRange(id)}>{label}</button>)}
          </div>
        )}
      </div>
      {rows.length > 0 && (
        <div className="card">
          <h2>Price history</h2>
          <table className="price-table">
            <thead><tr><th>Date</th><th>{METALS.find((m) => m[0] === metal)[1]}</th><th>Change</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.date}>
                  <td>{formatDate(r.date, { day: 'numeric', month: 'short' })}</td>
                  <td>{inr(r.v)}</td>
                  <td className={r.change > 0 ? 'up' : r.change < 0 ? 'down' : 'muted'}>{r.change === null ? '' : signed(r.change)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// Add a purchase / SIP instalment, or edit one (entry given: no kind switch, 🗑 shown).
function HoldingSheet({ kind: startKind = 'gold', entry, fund, rates, onSave, onDelete, onClose }) {
  const editing = !!entry;
  const [kind, setKind] = useState(startKind);
  const [m, setM] = useState(entry?.m || thisMonth());
  const [date, setDate] = useState(entry?.date || todayISO());
  const [grams, setGrams] = useState(entry?.grams != null ? String(entry.grams) : '');
  const [amount, setAmount] = useState(entry ? String(entry.invested ?? entry.amt ?? '') : '');
  const [error, setError] = useState(null);
  const isSip = kind === 'sip';
  const g = parseFloat(grams), a = parseFloat(amount);
  const save = () => {
    if (isSip ? !/^\d{4}-\d{2}-\d{2}$/.test(date) : !/^\d{4}-\d{2}$/.test(m)) return setError(isSip ? 'Pick a date.' : 'Pick a month.');
    if (!isSip && !(g > 0)) return setError('Enter the grams bought.');
    if (!(a > 0)) return setError('Enter the amount.');
    const id = entry?.id || uid();
    if (!isSip) return onSave(kind, { ...(entry || {}), id, m, grams: g, invested: a });
    // A changed date or amount needs that day's NAV again: units are worked out afresh.
    const same = entry && entry.date === date && entry.amt === a;
    const base = { id, m: date.slice(0, 7), date, amt: a };
    return onSave(kind, same ? { ...entry, ...base } : base);
  };
  // Per gram paid vs today's rate, to catch a typo before saving.
  const perGram = !isSip && g > 0 && a > 0 ? a / g : null;
  // Far from today's rate (under 60% of 22K, or over 140% of 24K): most likely a typo.
  const lo = rates ? (kind === 'gold' ? g22Of(rates) : rates.s) * 0.6 : null;
  const hi = rates ? (kind === 'gold' ? rates.g24 : rates.s) * 1.4 : null;
  const odd = perGram && lo && (perGram < lo || perGram > hi);
  const todayRates = !rates ? null : kind === 'gold' ? `today 24K ${inr(rates.g24)} · 22K ${inr(g22Of(rates))}` : `today ${inr(rates.s)}`;
  const label = kind === 'gold' ? 'gold' : kind === 'silver' ? 'silver' : 'SIP';
  return (
    <Sheet title={editing ? `Edit ${label} ${isSip ? 'instalment' : 'purchase'}` : 'Add to Holdwise'} onClose={onClose}
      actions={<SheetActions onSave={save} onDelete={editing ? onDelete : null} />}>
      {!editing && <div className="field"><Seg options={[['gold', 'Gold'], ['silver', 'Silver'], ['sip', 'SIP']]} value={kind} onChange={(k) => { setKind(k); setError(null); }} /></div>}
      {isSip
        ? <DateField label="Instalment date" value={date} onChange={setDate} />
        : <div className="field"><label htmlFor="hw-month">Month</label><input id="hw-month" type="month" value={m} max={thisMonth()} onChange={(e) => setM(e.target.value)} /></div>}
      {isSip && <div className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>{FUND.name} · {FUND.plan}. Units are worked out from that day's NAV.</div>}
      {!isSip && (
        <div className="field"><label htmlFor="hw-grams">Grams bought</label><input id="hw-grams" type="text" inputMode="decimal" value={grams} onChange={(e) => { setGrams(e.target.value.replace(/[^\d.]/g, '')); setError(null); }} placeholder="e.g. 8" /></div>
      )}
      <div className="field"><label htmlFor="hw-amt">{isSip ? 'Amount contributed (₹)' : 'Amount paid (₹)'}</label><input id="hw-amt" type="text" inputMode="decimal" value={amount} placeholder={isSip ? 'e.g. 5000' : 'e.g. 1,00,000'} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, '')); setError(null); }} /></div>
      {perGram && (
        <div className={'hw-hint' + (odd ? ' odd' : '')}>
          <b>{inr(perGram)}/g</b> you paid{todayRates && <span> · {todayRates}</span>}
          {odd && <span className="hw-hint-warn">That's far from today's rate. Check the grams and amount.</span>}
        </div>
      )}
      {isSip && fund?.nav > 0 && a > 0 && (
        <div className="small muted" style={{ marginTop: -6, marginBottom: 12 }}>
          ≈ <b style={{ color: 'var(--ink)' }}>{unitsFor(a, fund.nav).toFixed(3)} units</b> at the latest NAV ₹{fund.nav.toFixed(2)} — exact units use that day's NAV.
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </Sheet>
  );
}

export default function Holdwise({ onBack }) {
  const [data, setData] = useData('holdwise');
  const [tab, setTab] = useState('overview');
  const [sheet, setSheet] = useState(null); // { kind, entry? }: add (no entry) or edit
  const toast = useToast();
  const confirm = useConfirm();
  const remove = async () => {
    const { kind, entry } = sheet;
    if (!(await confirm(kind === 'sip' ? 'Delete this instalment?' : 'Delete this purchase?'))) return;
    setSheet(null);
    setData((d) => (kind === 'sip' ? { ...d, sips: d.sips.filter((x) => x.id !== entry.id) }
      : { ...d, purchases: { ...d.purchases, [kind]: d.purchases[kind].filter((x) => x.id !== entry.id) } }));
    toast('Deleted');
  };
  const status = useRateStatus();

  useEffect(() => {
    if (isStale(data.lastRates) || getRateStatus().state === 'idle') refreshRates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AppFrame
      title="Holdwise" subtitle="Gold, silver & SIP"
      accent="#1f5f5b" accentSoft="#dcebe9"
      onBack={onBack}
      right={(
        <div className="row" style={{ gap: 6 }}>
        <button className="icon-btn" onClick={() => refreshRates()} aria-label="Refresh rates" disabled={status.state === 'loading'}>
          <span style={{ display: 'grid', animation: status.state === 'loading' ? 'spin 0.9s linear infinite' : 'none' }}><IconRefresh /></span>
        </button>
        </div>
      )}
      tabs={[
        { id: 'overview', label: 'Overview', icon: <IconHome /> },
        { id: 'holdings', label: 'Holdings', icon: <IconWallet /> },
        { id: 'tools', label: 'Tools', icon: <IconTools /> },
        { id: 'trend', label: 'Trend', icon: <IconChart /> },
      ]}
      tab={tab} onTab={setTab} onAdd={() => setSheet({ kind: 'gold' })}
    >
      {tab === 'overview' && <Overview data={data} />}
      {tab === 'holdings' && <Holdings data={data} onEdit={{ setData, open: (kind, entry) => setSheet({ kind, entry }) }} />}
      {tab === 'tools' && <Tools data={data} />}
      {tab === 'trend' && <Trend data={data} />}
      {sheet && (
        <HoldingSheet
          key={sheet.entry?.id || 'new'}
          kind={sheet.kind} entry={sheet.entry} fund={data.fund} rates={data.lastRates}
          onClose={() => setSheet(null)}
          onDelete={sheet.entry ? remove : null}
          onSave={(kind, entry) => {
            const editing = !!sheet.entry;
            setSheet(null);
            setData((d) => kind === 'sip'
              ? { ...d, sips: editing ? d.sips.map((x) => (x.id === entry.id ? entry : x)) : [...d.sips, entry] }
              : { ...d, purchases: { ...d.purchases, [kind]: editing ? d.purchases[kind].map((x) => (x.id === entry.id ? entry : x)) : [...d.purchases[kind], entry] } });
            if (kind === 'sip' && !(entry.units > 0)) refreshRates();
            toast(editing ? 'Saved' : kind === 'sip' ? 'SIP instalment saved' : `${kind === 'gold' ? 'Gold' : 'Silver'} purchase saved`);
          }}
        />
      )}
    </AppFrame>
  );
}

export { HoldwiseIcon };
