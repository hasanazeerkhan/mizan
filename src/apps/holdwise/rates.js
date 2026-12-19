// Live Trichy gold & silver rates, scraped from Goodreturns directly on the
// phone (Capacitor's native HTTP is not subject to browser CORS rules), so
// there is no server in between. Parsing is kept pure so it can be unit tested
// against saved HTML snapshots.
import { isNative } from '../../core/platform.js';

export const GOLD_URL = 'https://www.goodreturns.in/gold-rates/trichy.html';
export const SILVER_URL = 'https://www.goodreturns.in/silver-rates/trichy.html';

// Plausible per-gram ranges; anything outside is treated as a bad parse.
export const PLAUSIBLE = { gold: [2000, 200000], silver: [20, 5000] };
export const MAX_DAILY_MOVE = 0.1; // ±10%

export const numberFromText = (value) => {
  const match = String(value || '').match(/\d[\d,]*(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[0].replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
};

// Goodreturns quotes some tables per 10 g / 100 g / 1 kg. Scale a raw value by
// powers of ten until it is closest to the per-gram reference.
export function normalizePerGram(raw, ref) {
  if (!(raw > 0)) return null;
  if (!(ref > 0)) return +raw.toFixed(2);
  let best = raw;
  let score = Infinity;
  for (let k = -4; k <= 6; k += 1) {
    const candidate = raw * 10 ** k;
    const d = Math.abs(Math.log10(candidate / ref));
    if (d < score) {
      score = d;
      best = candidate;
    }
  }
  return +best.toFixed(2);
}

export function toDocument(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

// Signed change in brackets inside a price cell, e.g. "₹12,655 (+66)" → 66.
export function deltaFromText(value) {
  const m = String(value || '').match(/\(\s*([+\-−])?\s*₹?\s*(\d[\d,]*(?:\.\d+)?)\s*\)/);
  if (!m) return null;
  const n = Number.parseFloat(m[2].replace(/,/g, ''));
  return m[1] === '-' || m[1] === '−' ? -n : n;
}

// Column of the 22K price in a table's header row ("22K" / "22 Carat"), or -1.
const col22 = (headCells) => headCells.findIndex((h) => /^22\s*(k|carat|ct)/i.test(h));
const headOf = (table) => [...(table?.querySelector('tr')?.querySelectorAll('th, td') || [])].map((c) => c.textContent.trim());

// Price + yesterday's price of one cell (Today/Yesterday columns, or "₹12,655 (+66)").
function cellPrice(cells, idx, yIdx) {
  const price = numberFromText(cells?.[idx]?.textContent);
  let prev = yIdx > 0 ? numberFromText(cells?.[yIdx]?.textContent) : null;
  if (prev === null && price !== null) {
    const delta = deltaFromText(cells?.[idx]?.textContent);
    if (delta !== null) prev = +(price - delta).toFixed(2);
  }
  return { price, prev };
}

// First table, the 1-gram row. Two layouts are in use on Goodreturns:
//   Gram | Today | Yesterday | Change          (silver, older gold page)
//   Gram | 24K (+66) | 22K (+60) | 18K (+45)   (gold since late 2026)
// The second also gives the published 22K price (price22 / prev22).
export function parseRateTable(doc) {
  const table = doc.querySelector('table');
  const rows = table ? [...table.querySelectorAll('tr')] : [];
  const head = headOf(table);
  const dataRows = rows.filter((r) => r.querySelectorAll('td').length >= 2);
  const row = dataRows.find((r) => r.querySelector('td').textContent.trim() === '1') || dataRows[0];
  const cells = row?.querySelectorAll('td');
  const yIdx = head.findIndex((h) => /yesterday/i.test(h));
  const { price, prev } = cellPrice(cells, 1, yIdx);
  if (price === null || prev === null) throw new Error('Could not read the rate table.');
  const out = { price, prev };
  const i22 = col22(head);
  if (i22 > 1) {
    const g22 = cellPrice(cells, i22, -1);
    if (g22.price !== null && g22.prev !== null) Object.assign(out, { price22: g22.price, prev22: g22.prev });
  }
  // The 8-gram row = 1 savaran, as published (24K and 22K).
  const row8 = dataRows.find((r) => r.querySelector('td').textContent.trim() === '8');
  if (row8) {
    const c8 = row8.querySelectorAll('td');
    const s24 = cellPrice(c8, 1, yIdx);
    if (s24.price !== null && s24.prev !== null) Object.assign(out, { sav: s24.price, savPrev: s24.prev });
    if (i22 > 1) {
      const s22 = cellPrice(c8, i22, -1);
      if (s22.price !== null && s22.prev !== null) Object.assign(out, { sav22: s22.price, sav22Prev: s22.prev });
    }
  }
  return out;
}

function dateFromText(text) {
  const patterns = [
    /\b\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}\b/,
    /\b[A-Za-z]{3,9}\s+\d{1,2},\s+\d{4}\b/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const d = new Date(m[0].replace(/(\d{1,2})(st|nd|rd|th)/gi, '$1') + ' 12:00');
      if (!Number.isNaN(d.getTime())) {
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      }
    }
  }
  return null;
}

// Per-gram price for each date in any table: { date, price, price22? } (price22 from a 22K column).
export function parseHistory(doc, refPerGram) {
  const byDate = new Map();
  doc.querySelectorAll('table').forEach((table) => {
    const i22 = col22(headOf(table));
    table.querySelectorAll('tr').forEach((tr) => {
      const tds = tr.querySelectorAll('td');
      if (tds.length < 2) return;
      const date = dateFromText(tr.textContent.replace(/\s+/g, ' ').trim());
      if (!date || byDate.has(date)) return;
      for (let i = 1; i < tds.length; i += 1) {
        const n = numberFromText(tds[i].textContent);
        if (n !== null) {
          const p = normalizePerGram(n, refPerGram);
          if (!p) break;
          const entry = { date, price: p };
          const n22 = i22 > i ? numberFromText(tds[i22]?.textContent) : null;
          const p22 = n22 !== null ? normalizePerGram(n22, p * KARAT_22) : null;
          if (plausible22(p22, p)) entry.price22 = p22;
          byDate.set(date, entry);
          break;
        }
      }
    });
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// A published 22K price should sit near 22/24 of the 24K price; anything else is a bad read.
const KARAT_22 = 22 / 24;
const PAVUN_GRAMS = 8;
export const plausible22 = (p22, p24) => p22 > 0 && p24 > 0 && Math.abs(p22 / p24 - KARAT_22) < 0.03;

// Returns an error message if a parsed rate looks wrong, otherwise null.
export function sanityCheck(metal, { price, prev }, cached) {
  const [lo, hi] = PLAUSIBLE[metal];
  if (!(price >= lo && price <= hi)) return `${metal} rate ₹${price} is outside the expected range.`;
  if (prev > 0 && Math.abs(price - prev) / prev > MAX_DAILY_MOVE) {
    return `${metal} moved more than 10% since yesterday — likely a bad read.`;
  }
  if (cached && cached.price > 0 && cached.ageDays <= 7 &&
      Math.abs(price - cached.price) / cached.price > MAX_DAILY_MOVE) {
    return `${metal} differs more than 10% from the last saved rate — likely a bad read.`;
  }
  return null;
}

export function parseRatesPages(goldHtml, silverHtml, cached = null) {
  const gDoc = toDocument(goldHtml);
  const sDoc = toDocument(silverHtml);
  const gold = parseRateTable(gDoc);
  const { price: sPrice, prev: sPrev } = parseRateTable(sDoc);
  const silver = { price: sPrice, prev: sPrev }; // silver needs per gram only
  const ageDays = cached?.ts ? (Date.now() - Date.parse(cached.ts)) / 86400000 : Infinity;
  const problem =
    sanityCheck('gold', gold, cached && { price: cached.g24, ageDays }) ||
    sanityCheck('silver', silver, cached && { price: cached.s, ageDays });
  if (problem) throw new Error(problem);
  const goldHist = parseHistory(gDoc, gold.price);
  // 22K as published. The older layout has it only in the history table.
  if (gold.price22 == null) {
    const [before, latest] = goldHist.slice(-2);
    if (latest?.price === gold.price && latest.price22 && before?.price22) {
      Object.assign(gold, { price22: latest.price22, prev22: before.price22 });
    }
  }
  if (!plausible22(gold.price22, gold.price) || !plausible22(gold.prev22, gold.prev)) {
    delete gold.price22;
    delete gold.prev22;
  }
  // A published savaran price must be 8 g of that day's per-gram price (within 1%).
  const near8 = (v, perGram) => perGram > 0 && v > 0 && Math.abs(v / (perGram * PAVUN_GRAMS) - 1) < 0.01;
  if (!near8(gold.sav, gold.price) || !near8(gold.savPrev, gold.prev)) { delete gold.sav; delete gold.savPrev; }
  if (!near8(gold.sav22, gold.price22) || !near8(gold.sav22Prev, gold.prev22)) { delete gold.sav22; delete gold.sav22Prev; }
  const silverByDate = new Map(parseHistory(sDoc, silver.price).map((d) => [d.date, d.price]));
  const history = goldHist
    .filter((d) => silverByDate.has(d.date))
    .map((d) => ({ date: d.date, gold: d.price, ...(d.price22 ? { gold22: d.price22 } : {}), silver: silverByDate.get(d.date) }));
  return { gold, silver, history };
}

export function mergeHistory(existing, incoming) {
  const byDate = new Map((existing || []).map((p) => [p.date, p]));
  (incoming || []).forEach((p) => {
    if (!(/^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.gold > 0 && p.silver > 0)) return;
    // Keep a known 22K price when the same day comes in again without one.
    const prior = byDate.get(p.date);
    byDate.set(p.date, !(p.gold22 > 0) && prior?.gold === p.gold && prior.gold22 > 0 ? { ...p, gold22: prior.gold22 } : p);
  });
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function getHtml(url) {
  if (!isNative()) {
    throw new Error('Live rates only load inside the Android app (browsers block this site).');
  }
  const { CapacitorHttp } = await import('@capacitor/core');
  const res = await CapacitorHttp.get({
    url,
    headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36' },
    connectTimeout: 10000,
    readTimeout: 10000,
  });
  if (res.status < 200 || res.status >= 300) throw new Error(`Goodreturns returned HTTP ${res.status}.`);
  return typeof res.data === 'string' ? res.data : String(res.data);
}

// Browser preview only (npm run dev): Goodreturns can't be fetched from a browser,
// so make up plausible Trichy rates — a steady random walk seeded by the date, so
// a day's numbers stay the same across reloads. Never used in the Android app.
export function sampleRates(today = new Date()) {
  const day = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const rand = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const t0 = day(today);
  const at = (t) => {
    let g = 13000, s = 170;
    for (let i = t0 - 40; i <= t; i += 1) {
      g *= 1 + (rand(i) - 0.48) * 0.016;
      s *= 1 + (rand(i + 0.5) - 0.48) * 0.024;
    }
    return { gold: Math.round(g), gold22: Math.round((g * 22) / 24 / 5) * 5, silver: Math.round(s * 10) / 10 };
  };
  const history = [];
  for (let k = 9; k >= 0; k -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - k);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    history.push({ date: iso, ...at(t0 - k) });
  }
  const [prev, now] = history.slice(-2);
  return {
    gold: { price: now.gold, prev: prev.gold, price22: now.gold22, prev22: prev.gold22 },
    silver: { price: now.silver, prev: prev.silver },
    history,
  };
}

export async function fetchLiveRates(cached) {
  if (!isNative() && import.meta.env.DEV) return sampleRates();
  const [goldHtml, silverHtml] = await Promise.all([getHtml(GOLD_URL), getHtml(SILVER_URL)]);
  return parseRatesPages(goldHtml, silverHtml, cached);
}
