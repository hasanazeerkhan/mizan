// Shared refresh logic used by Holdwise and the home glance card:
// Trichy gold/silver rates and the SIP fund's NAV, fetched side by side.
import { getData, setData } from '../../core/store.js';
import { todayISO } from '../../core/dates.js';
import { fetchLiveRates, mergeHistory } from './rates.js';
import { fetchFund, resolveUnits } from './fund.js';

let inFlight = null;
const listeners = new Set();
let status = { state: 'idle', error: null, fundError: null };

export const getRateStatus = () => status;
export const onRateStatus = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const setStatus = (s) => {
  status = s;
  listeners.forEach((fn) => fn(s));
};

export function isStale(lastRates, maxAgeMs = 60 * 60 * 1000) {
  if (!lastRates?.ts) return true;
  return Date.now() - Date.parse(lastRates.ts) > maxAgeMs;
}

async function refreshFund() {
  const data = getData('holdwise');
  const needHistory = (data.sips || []).some((s) => !(s.units > 0));
  const { latest, series } = await fetchFund(needHistory);
  setData('holdwise', (d) => ({
    ...d,
    // prevNav = the NAV before this one (for the home screen's "today's change").
    fund: {
      nav: latest.nav, date: latest.date, ts: new Date().toISOString(),
      prevNav: d.fund && d.fund.date !== latest.date ? d.fund.nav : d.fund?.prevNav ?? null,
    },
    sips: needHistory ? resolveUnits(d.sips || [], series) : d.sips,
  }));
}

async function refreshMetals() {
  const data = getData('holdwise');
  const { gold, silver, history } = await fetchLiveRates(data.lastRates);
  const ts = new Date().toISOString();
  const g22 = gold.price22 > 0 ? { g22: gold.price22, g22prev: gold.prev22 } : {};
  // 1 savaran (8 g) as published, when the page has it.
  const sav = {
    ...(gold.sav > 0 ? { sav24: gold.sav, sav24prev: gold.savPrev } : {}),
    ...(gold.sav22 > 0 ? { sav22: gold.sav22, sav22prev: gold.sav22Prev } : {}),
  };
  const lastRates = { g24: gold.price, g24prev: gold.prev, ...g22, ...sav, s: silver.price, sprev: silver.prev, ts };
  const today = { date: todayISO(), gold: gold.price, ...(gold.price22 > 0 ? { gold22: gold.price22 } : {}), silver: silver.price };
  setData('holdwise', (d) => ({
    ...d,
    lastRates,
    history: mergeHistory(mergeHistory(d.history, history), [today]),
  }));
}

export function refreshRates() {
  if (inFlight) return inFlight;
  setStatus({ state: 'loading', error: null, fundError: null });
  inFlight = Promise.allSettled([refreshMetals(), refreshFund()])
    .then(([metals, fund]) => {
      setStatus({
        state: metals.status === 'fulfilled' ? 'live' : 'error',
        error: metals.status === 'rejected' ? metals.reason?.message || 'Could not load rates.' : null,
        fundError: fund.status === 'rejected' ? fund.reason?.message || 'Could not load the NAV.' : null,
      });
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
