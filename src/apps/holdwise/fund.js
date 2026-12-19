// The one SIP fund: Tata Ethical Fund – Direct Plan – Growth (AMFI 119172).
// NAVs come from mfapi.in (a free mirror of AMFI's daily NAV file). Each SIP
// instalment is converted to units at the NAV of its date (or the next day a
// NAV was published), so the SIP is valued at today's NAV like a statement.
import { isNative } from '../../core/platform.js';

export const FUND = { code: 119172, name: 'Tata Ethical Fund', plan: 'Direct · Growth' };
export const FUND_URL = `https://api.mfapi.in/mf/${FUND.code}`;
export const STAMP_DUTY = 0.00005; // 0.005% on every purchase since July 2020

// mfapi dates are DD-MM-YYYY; returns [{ date:'YYYY-MM-DD', nav }] oldest first.
export function parseNavSeries(json) {
  const rows = Array.isArray(json?.data) ? json.data : [];
  return rows
    .map((r) => {
      const m = String(r.date || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
      const nav = Number.parseFloat(r.nav);
      return m && nav > 0 ? { date: `${m[3]}-${m[2]}-${m[1]}`, nav } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));
}

// NAV that applies to a purchase on `iso`: that day's, or the next published one.
export function navFor(series, iso) {
  return series.find((p) => p.date >= iso) || null;
}

export const unitsFor = (amount, nav) => +((amount * (1 - STAMP_DUTY)) / nav).toFixed(3);

export const sipDate = (s) => s.date || `${s.m}-01`;

// Fill in units/nav for instalments that don't have them yet.
export function resolveUnits(sips, series) {
  return sips.map((s) => {
    if (s.units > 0) return s;
    const p = navFor(series, sipDate(s));
    return p ? { ...s, nav: p.nav, navDate: p.date, units: unitsFor(s.amt, p.nav) } : s;
  });
}

async function getJson(url) {
  if (isNative()) {
    const { CapacitorHttp } = await import('@capacitor/core');
    const res = await CapacitorHttp.get({ url, connectTimeout: 10000, readTimeout: 15000 });
    if (res.status < 200 || res.status >= 300) throw new Error(`NAV service returned HTTP ${res.status}.`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`NAV service returned HTTP ${res.status}.`);
  return res.json();
}

// Latest NAV, plus the full history only when some instalments still need units.
export async function fetchFund(needHistory) {
  const series = parseNavSeries(await getJson(needHistory ? FUND_URL : `${FUND_URL}/latest`));
  const latest = series[series.length - 1];
  if (!latest) throw new Error('No NAV in the response.');
  return { latest, series };
}
