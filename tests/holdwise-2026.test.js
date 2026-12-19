import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRatesPages, deltaFromText } from '../src/apps/holdwise/rates.js';
import { parseNavSeries, navFor, unitsFor, resolveUnits } from '../src/apps/holdwise/fund.js';
import { sipTotals, portfolio, PAVUN_GRAMS, KARAT_22, g22Of, g22PrevOf, gold22Of, savaranOf } from '../src/apps/holdwise/calc.js';
import { mergeHistory } from '../src/apps/holdwise/rates.js';

const fixture = (name) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', name), 'utf8');

describe('Goodreturns late-2026 layout (24K | 22K | 18K with deltas)', () => {
  const { gold, silver, history } = parseRatesPages(fixture('gold-trichy-2026.html'), fixture('silver-trichy-2026.html'));
  it('reads 24K today and works out yesterday from the (+66) change; 22K as published', () => {
    expect(gold).toEqual({ price: 12655, prev: 12589, price22: 11600, prev22: 11540, sav: 101240, savPrev: 100712, sav22: 92800, sav22Prev: 92320 });
    expect(silver).toEqual({ price: 170, prev: 165 });
  });
  it('builds history from the 1 g and 1 kg tables', () => {
    expect(history).toEqual([
      { date: '2026-11-25', gold: 12458, gold22: 11420, silver: 165 },
      { date: '2026-11-26', gold: 12589, gold22: 11540, silver: 165 },
      { date: '2026-11-27', gold: 12655, gold22: 11600, silver: 170 },
    ]);
  });
  it('deltaFromText reads signs and Indian grouping', () => {
    expect(deltaFromText('₹12,458 (-322)')).toBe(-322);
    expect(deltaFromText('₹1,70,000 (+5,000)')).toBe(5000);
    expect(deltaFromText('₹12,508 (0)')).toBe(0);
    expect(deltaFromText('₹12,508')).toBeNull();
  });
  it('one pavun is 8 g of the published 22K price, matching the page (₹92,800)', () => {
    expect(g22Of({ g24: 12655, g22: 11600 }) * PAVUN_GRAMS).toBe(92800);
    expect(g22PrevOf({ g24: 12655, g24prev: 12589, g22: 11600, g22prev: 11540 })).toBe(11540);
  });
  it('1 savaran shows the page\'s 8-gram price and change, for 24K and 22K', () => {
    const r = { g24: 12655, g24prev: 12589, g22: 11600, g22prev: 11540, sav24: 101240, sav24prev: 100712, sav22: 92800, sav22prev: 92320 };
    expect(savaranOf(r, '24')).toEqual({ price: 101240, change: 528 });
    expect(savaranOf(r, '22')).toEqual({ price: 92800, change: 480 });
    // Saved before the 8-gram row was read: 8 × per gram.
    expect(savaranOf({ g24: 12655, g24prev: 12589, g22: 11600, g22prev: 11540 }, '22')).toEqual({ price: 92800, change: 480 });
  });
  it('drops a savaran price that is not 8 g of the per-gram price', () => {
    const bad = fixture('gold-trichy-2026.html').replace('&#x20b9;92,800', '&#x20b9;98,800');
    const { gold: g } = parseRatesPages(bad, fixture('silver-trichy-2026.html'));
    expect(g.sav22).toBeUndefined();
    expect(g.sav).toBe(101240);
  });
  it('falls back to 24K × 22/24 for rates saved without a 22K price', () => {
    expect(g22Of({ g24: 12000 })).toBe(12000 * KARAT_22);
    expect(g22PrevOf({ g24: 12000, g24prev: 12120, g22: 11000 })).toBe(12120 * KARAT_22);
    expect(gold22Of({ gold: 12000 })).toBe(11000);
    expect(gold22Of({ gold: 12000, gold22: 10995 })).toBe(10995);
  });
  it('keeps a known 22K price when the same day is merged again without one', () => {
    const h = mergeHistory([{ date: '2026-11-27', gold: 12655, gold22: 11600, silver: 170 }], [{ date: '2026-11-27', gold: 12655, silver: 171 }]);
    expect(h).toEqual([{ date: '2026-11-27', gold: 12655, gold22: 11600, silver: 171 }]);
  });
  it('ignores a 22K price that is far from 22/24 of 24K (bad read)', () => {
    const bad = fixture('gold-trichy-2026.html').replace('&#x20b9;11,600 <span class="gr-delta-up">(+60)</span>', '&#x20b9;9,000 <span class="gr-delta-up">(+60)</span>');
    const r = parseRatesPages(bad, fixture('silver-trichy-2026.html'));
    expect(r.gold).toEqual({ price: 12655, prev: 12589, sav: 101240, savPrev: 100712 });
  });
});

describe('SIP fund (Tata Ethical Direct Growth)', () => {
  const series = parseNavSeries({ data: [
    { date: '26-11-2026', nav: '426.02010' },
    { date: '25-11-2026', nav: '422.06730' },
    { date: '21-11-2026', nav: '410.00000' },
  ] });
  it('parses mfapi dates oldest first', () => {
    expect(series.map((p) => p.date)).toEqual(['2026-11-21', '2026-11-25', '2026-11-26']);
  });
  it('uses the next published NAV for a holiday/weekend purchase', () => {
    expect(navFor(series, '2026-11-22').date).toBe('2026-11-25');
    expect(navFor(series, '2026-11-27')).toBeNull();
  });
  it('units allow for 0.005% stamp duty', () => {
    expect(unitsFor(5000, 410)).toBe(12.195); // 5000 × 0.99995 / 410 = 12.1945…
  });
  it('resolves units once and values the SIP at the latest NAV', () => {
    const sips = resolveUnits([
      { id: 'a', m: '2026-11', date: '2026-11-22', amt: 5000 },
      { id: 'b', m: '2026-11', date: '2026-11-30', amt: 5000 }, // no NAV yet
    ], series);
    expect(sips[0]).toMatchObject({ nav: 422.0673, navDate: '2026-11-25', units: unitsFor(5000, 422.0673) });
    expect(sips[1].units).toBeUndefined();
    const t = sipTotals({ sips, fund: { nav: 426.0201 } });
    expect(t.invested).toBe(10000);
    expect(t.pending).toBe(1);
    expect(t.value).toBeCloseTo(sips[0].units * 426.0201 + 5000, 6);
    const p = portfolio({ openingBalances: { gold: { grams: 0, invested: 0 }, silver: { grams: 0, invested: 0 } }, purchases: { gold: [], silver: [] }, sips, fund: { nav: 426.0201 } }, { g24: 1, s: 1 });
    expect(p.sip.value).toBeCloseTo(t.value, 6);
  });
  it('without a NAV the SIP counts at the amount paid', () => {
    expect(sipTotals({ sips: [{ amt: 5000 }] }).value).toBe(5000);
  });
});

describe('Holdwise display helpers', () => {
  it('savaran, gain % and its text', async () => {
    const { toSavaran, pctOf, fmtPct } = await import('../src/apps/holdwise/calc.js');
    expect(toSavaran(52)).toBe(6.5);
    expect(toSavaran(10)).toBe(1.25);
    expect(pctOf(304804, 396000)).toBeCloseTo(76.97, 1);
    expect(pctOf(10, 0)).toBeNull();
    expect(fmtPct(76.97)).toBe('+77%');
    expect(fmtPct(2.46)).toBe('+2.5%');
    expect(fmtPct(-4)).toBe('−4.0%');
  });
  it('a purchase against today\'s rate, with price paid per gram', async () => {
    const { purchaseNow } = await import('../src/apps/holdwise/calc.js');
    expect(purchaseNow({ grams: 8, invested: 72000 }, 13477)).toEqual({ perGram: 9000, value: 107816, gain: 35816, pct: (35816 / 72000) * 100 });
    expect(purchaseNow({ grams: 8, invested: 72000 }, null)).toEqual({ perGram: 9000, value: null, gain: null, pct: null });
  });
  it('overall gain over everything put in', async () => {
    const { overallGain } = await import('../src/apps/holdwise/calc.js');
    const p = { netWorth: 1500, gold: { invested: 600 }, silver: { invested: 200 }, sip: { invested: 200 } };
    expect(overallGain(p)).toEqual({ invested: 1000, gain: 500, pct: 50 });
    expect(overallGain({ ...p, netWorth: null })).toBeNull();
  });
  it('axis labels in full rupees, so nearby lines never read the same', async () => {
    const { axisInr } = await import('../src/apps/holdwise/calc.js');
    expect([13598, 13560, 13520].map(axisInr)).toEqual(['₹13,598', '₹13,560', '₹13,520']);
    expect(axisInr(176000)).toBe('₹1.76L');
  });
  it('trend ranges grow with the saved history; slices by date', async () => {
    const { trendRanges, trendSlice } = await import('../src/apps/holdwise/calc.js');
    const { addDays } = await import('../src/core/dates.js');
    expect(trendRanges(9).map((r) => r[0])).toEqual(['10']);
    expect(trendRanges(45).map((r) => r[0])).toEqual(['10', '30', '90']);
    const series = Array.from({ length: 60 }, (_, i) => ({ date: addDays('2026-10-01', i), v: i }));
    expect(trendSlice(series, '10', addDays).pts).toHaveLength(10);
    expect(trendSlice(series, '30', addDays).pts[0].date).toBe(addDays(series[59].date, -30));
    expect(trendSlice(series, 'all', addDays).pts).toHaveLength(60);
  });
});
