// Holdwise maths: holdings, net worth, gold-silver ratio, converter, SIP calculator.

export const KARAT_22 = 22 / 24;
export const PAVUN_GRAMS = 8; // 1 pavun / savaran = 8 g of 22K gold

// 22K per gram as Goodreturns publishes it; 24K × 22/24 only for rates saved
// before the 22K price was read (or a page without it).
export const g22Of = (r) => (r?.g22 > 0 ? r.g22 : r?.g24 * KARAT_22);
export const g22PrevOf = (r) => (r?.g22 > 0 && r.g22prev > 0 ? r.g22prev : r?.g24prev * KARAT_22);
// 1 savaran (8 g) and its change since yesterday: the page's 8-gram price when
// saved, else 8 × the per-gram price. karat: '24' | '22'.
export function savaranOf(r, karat) {
  if (!r) return { price: NaN, change: NaN };
  const pub = karat === '22' ? [r.sav22, r.sav22prev] : [r.sav24, r.sav24prev];
  if (pub[0] > 0 && pub[1] > 0) return { price: pub[0], change: pub[0] - pub[1] };
  const [now, prev] = karat === '22' ? [g22Of(r), g22PrevOf(r)] : [r.g24, r.g24prev];
  return { price: now * PAVUN_GRAMS, change: (now - prev) * PAVUN_GRAMS };
}
export const gold22Of = (h) => (h?.gold22 > 0 ? h.gold22 : h?.gold * KARAT_22);

export const inr = (n) =>
  Number.isFinite(n) ? '₹' + Math.round(n).toLocaleString('en-IN') : '₹--';

export function metalTotals(data, metal) {
  const opening = data.openingBalances?.[metal] || { grams: 0, invested: 0 };
  const list = data.purchases?.[metal] || [];
  return {
    grams: opening.grams + list.reduce((s, p) => s + p.grams, 0),
    invested: opening.invested + list.reduce((s, p) => s + p.invested, 0),
  };
}

export function sipTotal(data) {
  return (data.sips || []).reduce((s, x) => s + x.amt, 0);
}

// SIP valued at the latest NAV. Instalments whose units aren't known yet
// (no NAV for their date) count at the amount paid.
export function sipTotals(data) {
  const sips = data.sips || [];
  const nav = data.fund?.nav;
  const invested = sipTotal(data);
  const units = sips.reduce((s, x) => s + (x.units > 0 ? x.units : 0), 0);
  const pending = sips.filter((x) => !(x.units > 0));
  const value = nav > 0
    ? units * nav + pending.reduce((s, x) => s + x.amt, 0)
    : invested;
  return { invested, units, value, gain: value - invested, pending: pending.length, nav: nav > 0 ? nav : null };
}

// Gold is valued at the 24K rate, as on the Holdwise website.
export function portfolio(data, rates) {
  const gold = metalTotals(data, 'gold');
  const silver = metalTotals(data, 'silver');
  const sipT = sipTotals(data);
  const sip = sipT.value;
  const goldValue = rates ? gold.grams * rates.g24 : null;
  const silverValue = rates ? silver.grams * rates.s : null;
  const netWorth = rates ? goldValue + silverValue + sip : null;
  const pct = (v) => (netWorth > 0 ? (v / netWorth) * 100 : 0);
  return {
    gold: { ...gold, value: goldValue, gain: rates ? goldValue - gold.invested : null },
    silver: { ...silver, value: silverValue, gain: rates ? silverValue - silver.invested : null },
    sip: { value: sip, invested: sipT.invested, gain: sipT.gain, units: sipT.units, pending: sipT.pending },
    netWorth,
    allocation: rates
      ? { gold: pct(goldValue), silver: pct(silverValue), sip: pct(sip) }
      : { gold: 0, silver: 0, sip: 0 },
  };
}

export const RATIO = { goldFavoredBelow: 50, goldZoneBelow: 60, holdThrough: 80, silverThrough: 100 };

export function goldSilverRatio(goldPerGram, silverPerGram) {
  if (!(goldPerGram > 0) || !(silverPerGram > 0)) return null;
  return goldPerGram / silverPerGram;
}

export function classifyRatio(ratio) {
  if (!(ratio > 0)) return null;
  if (ratio < RATIO.goldFavoredBelow) return { key: 'goldFavored', label: 'Gold-favored', advice: 'Gold is much cheaper than silver. Consider buying gold.' };
  if (ratio < RATIO.goldZoneBelow) return { key: 'gold', label: 'Gold zone', advice: 'Gold is cheaper than silver. Consider buying gold.' };
  if (ratio <= RATIO.holdThrough) return { key: 'hold', label: 'Hold', advice: 'Gold and silver are similarly valued. Continue your planned investments.' };
  if (ratio <= RATIO.silverThrough) return { key: 'silver', label: 'Silver zone', advice: 'Silver is cheaper than gold. Consider buying silver.' };
  return { key: 'strongSilver', label: 'Silver-favored', advice: 'Silver is much cheaper than gold. Consider buying silver.' };
}

export function convert(mode, value, ratePerGram) {
  if (!(value > 0) || !(ratePerGram > 0)) return null;
  return mode === 'amount' ? value / ratePerGram : value * ratePerGram;
}

// Same as the website: effective monthly rate, installments at the start of each month.
export function sipFutureValue({ mode, amount, annualReturn, years }) {
  if (!(amount > 0) || !(years > 0) || annualReturn < 0) return null;
  const r = Math.max(annualReturn, 1) / 100;
  const months = years * 12;
  if (mode === 'lumpsum') {
    const total = amount * (1 + r) ** years;
    return { invested: amount, total, returns: total - amount };
  }
  const m = (1 + r) ** (1 / 12) - 1;
  const total = amount * (((1 + m) ** months - 1) / m) * (1 + m);
  const invested = amount * months;
  return { invested, total, returns: total - invested };
}

// ---------- display helpers ----------
// 52 g → 6.5 (savaran = 8 g), two decimals at most.
export const toSavaran = (grams) => +(grams / PAVUN_GRAMS).toFixed(2);
// Gain as a % of what was put in, or null when nothing was.
export const pctOf = (gain, invested) => (invested > 0 && Number.isFinite(gain) ? (gain / invested) * 100 : null);
export const fmtPct = (p) => (p == null ? '' : `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p) >= 10 ? Math.round(Math.abs(p)) : Math.abs(p).toFixed(1)}%`);

// One purchase against today's rate: { perGram paid, value, gain, pct }. Gold at 24K, like the portfolio.
export function purchaseNow(p, ratePerGram) {
  const perGram = p.grams > 0 ? p.invested / p.grams : null;
  if (!(ratePerGram > 0)) return { perGram, value: null, gain: null, pct: null };
  const value = p.grams * ratePerGram;
  const gain = value - p.invested;
  return { perGram, value, gain, pct: pctOf(gain, p.invested) };
}

// Overall gain over everything put in (gold + silver + SIP), with %; null before rates load.
export function overallGain(p) {
  if (p.netWorth == null) return null;
  const invested = p.gold.invested + p.silver.invested + p.sip.invested;
  if (!(invested > 0)) return null;
  const gain = p.netWorth - invested;
  return { invested, gain, pct: pctOf(gain, invested) };
}

// Chart axis label: full rupees under ₹1 lakh (₹13,598), short above it.
export const axisInr = (v) => (Math.abs(v) >= 100000 ? `₹${(v / 100000).toFixed(2)}L` : inr(v));

// Trend ranges: last 10 rates, then 1 month / 3 months / all of the saved history —
// offered only once the history spans more than the range before it (spanDays = last − first date).
export const TREND_RANGES = [['10', '10 days', 10], ['30', '1 month', 30], ['90', '3 months', 90], ['all', 'All', Infinity]];
export function trendRanges(spanDays) {
  const out = [TREND_RANGES[0]];
  if (spanDays > 10) out.push(TREND_RANGES[1]);
  if (spanDays > 30) out.push(TREND_RANGES[2]);
  if (spanDays > 90) out.push(TREND_RANGES[3]);
  return out;
}
// Points of a series ({ date, v }) for a range id: '10' = the last 10, else dates within N days of the last.
export function trendSlice(series, range, addDays) {
  if (!series.length) return { pts: [], startIdx: 0 };
  const r = TREND_RANGES.find((x) => x[0] === range) || TREND_RANGES[0];
  let startIdx;
  if (r[0] === '10') startIdx = Math.max(0, series.length - 10);
  else if (r[2] === Infinity) startIdx = 0;
  else {
    const from = addDays(series[series.length - 1].date, -r[2]);
    startIdx = Math.max(0, series.findIndex((x) => x.date >= from));
  }
  return { pts: series.slice(startIdx), startIdx };
}
