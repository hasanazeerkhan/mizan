import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRatesPages, normalizePerGram, numberFromText, sanityCheck, mergeHistory } from '../src/apps/holdwise/rates.js';
import { portfolio, goldSilverRatio, classifyRatio, convert, sipFutureValue } from '../src/apps/holdwise/calc.js';

const fixture = (name) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', name), 'utf8');
const GOLD = fixture('gold-trichy.html');
const SILVER = fixture('silver-trichy.html');

describe('Goodreturns parser (saved snapshots)', () => {
  it('reads today and yesterday per gram', () => {
    const { gold, silver } = parseRatesPages(GOLD, SILVER);
    expect(gold).toEqual({ price: 17084, prev: 17209, price22: 15660, prev22: 15775, sav: 136672, savPrev: 137672 });
    expect(silver).toEqual({ price: 315, prev: 325 });
  });
  it('builds per-gram history from 10 g and 1 kg tables, only dates present for both', () => {
    const { history } = parseRatesPages(GOLD, SILVER);
    expect(history).toEqual([
      { date: '2026-11-25', gold: 17209, gold22: 15775, silver: 325 },
      { date: '2026-11-26', gold: 17084, gold22: 15660, silver: 315 },
    ]);
  });
  it('fails loudly when the table layout changes', () => {
    expect(() => parseRatesPages('<html><p>redesigned</p></html>', SILVER)).toThrow(/rate table/);
  });
  it('rejects a parse that jumps more than 10% from the last saved rate', () => {
    const cached = { g24: 12000, s: 315, ts: new Date().toISOString() };
    expect(() => parseRatesPages(GOLD, SILVER, cached)).toThrow(/10%/);
  });
  it('ignores an old cached rate (over 7 days) for the jump check', () => {
    const cached = { g24: 12000, s: 315, ts: new Date(Date.now() - 30 * 86400000).toISOString() };
    expect(() => parseRatesPages(GOLD, SILVER, cached)).not.toThrow();
  });
});

describe('parser helpers', () => {
  it('numberFromText handles Indian digit grouping and ₹', () => {
    expect(numberFromText('₹1,36,672')).toBe(136672);
    expect(numberFromText('n/a')).toBeNull();
  });
  it('normalizePerGram scales 10 g and 1 kg quotes', () => {
    expect(normalizePerGram(170840, 17084)).toBe(17084);
    expect(normalizePerGram(315000, 315)).toBe(315);
  });
  it('sanityCheck catches out-of-range and big daily moves', () => {
    expect(sanityCheck('gold', { price: 50, prev: 50 })).toMatch(/range/);
    expect(sanityCheck('silver', { price: 400, prev: 300 })).toMatch(/10%/);
    expect(sanityCheck('silver', { price: 310, prev: 300 })).toBeNull();
  });
  it('mergeHistory keeps one point per date, newest value wins', () => {
    const merged = mergeHistory(
      [{ date: '2026-11-25', gold: 1, silver: 1 }],
      [{ date: '2026-11-25', gold: 2, silver: 2 }, { date: '2026-11-24', gold: 3, silver: 3 }, { date: 'bad', gold: 1, silver: 1 }],
    );
    expect(merged).toEqual([{ date: '2026-11-24', gold: 3, silver: 3 }, { date: '2026-11-25', gold: 2, silver: 2 }]);
  });
});

describe('net worth', () => {
  const data = {
    openingBalances: { gold: { grams: 10, invested: 100000 }, silver: { grams: 0, invested: 0 } },
    purchases: { gold: [{ m: '2026-10', grams: 2, invested: 30000 }], silver: [{ m: '2026-10', grams: 100, invested: 30000 }] },
    sips: [{ m: '2026-10', amt: 5000 }, { m: '2026-11', amt: 5000 }],
  };
  const rates = { g24: 17000, s: 300 };
  it('values gold at 24K, silver at silver rate, SIPs at contributions', () => {
    const p = portfolio(data, rates);
    expect(p.gold.value).toBe(12 * 17000);
    expect(p.gold.gain).toBe(204000 - 130000);
    expect(p.silver.value).toBe(30000);
    expect(p.sip.value).toBe(10000);
    expect(p.netWorth).toBe(244000);
    expect(p.allocation.gold + p.allocation.silver + p.allocation.sip).toBeCloseTo(100);
  });
  it('no net worth without rates', () => {
    expect(portfolio(data, null).netWorth).toBeNull();
  });
});

describe('ratio, converter, SIP calculator', () => {
  it('classifies the gold-silver ratio', () => {
    expect(classifyRatio(goldSilverRatio(17084, 315)).key).toBe('gold'); // 54.2
    expect(classifyRatio(70).key).toBe('hold');
    expect(classifyRatio(45).key).toBe('goldFavored');
    expect(classifyRatio(110).key).toBe('strongSilver');
  });
  it('converts both ways', () => {
    expect(convert('amount', 17000, 17000)).toBe(1);
    expect(convert('grams', 2, 300)).toBe(600);
    expect(convert('amount', 0, 300)).toBeNull();
  });
  it('SIP future value matches the website formula', () => {
    const r = sipFutureValue({ mode: 'sip', amount: 5000, annualReturn: 12, years: 10 });
    expect(r.invested).toBe(600000);
    expect(Math.round(r.total)).toBe(1120179);
  });
  it('lumpsum compounds yearly', () => {
    const r = sipFutureValue({ mode: 'lumpsum', amount: 100000, annualReturn: 10, years: 2 });
    expect(Math.round(r.total)).toBe(121000);
  });
});

describe('browser sample rates', () => {
  it('are plausible, 10 days long and the same for a given day', async () => {
    const { sampleRates, sanityCheck } = await import('../src/apps/holdwise/rates.js');
    const day = new Date(2026, 10, 29);
    const r = sampleRates(day);
    expect(r.history).toHaveLength(10);
    expect(r.history[9]).toMatchObject({ date: '2026-11-29', gold: r.gold.price, silver: r.silver.price });
    expect(sanityCheck('gold', r.gold, null)).toBeNull();
    expect(sanityCheck('silver', r.silver, null)).toBeNull();
    expect(sampleRates(day)).toEqual(r);
  });
});
