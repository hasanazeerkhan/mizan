import { describe, it, expect } from 'vitest';
import { AFTER_SALAH, MOMENTS, momentsNow } from '../src/mizan/duas.js';

const at = (h, m = 0) => new Date(2026, 11, 19, h, m);
const times = { sunrise: at(6, 27), list: [['Fajr', 5, 12], ['Dhuhr', 12, 13], ['Asr', 15, 30], ['Maghrib', 17, 57], ['Isha', 19, 13]].map(([name, h, m]) => ({ name, at: at(h, m) })) };

describe('duas', () => {
  it('has the after-salah adhkar with the 33 / 33 / 33 tasbih', () => {
    expect(AFTER_SALAH.filter((d) => d.n === 33)).toHaveLength(3);
    expect(AFTER_SALAH.find((d) => d.id === 'kursi')).toMatchObject({ quran: '2:255' });
    expect(AFTER_SALAH.find((d) => d.id === 'kursi').ar.length).toBeGreaterThan(200);
    expect(AFTER_SALAH.find((d) => d.id === 'ten').only).toEqual(['Fajr', 'Maghrib']);
  });
  it('every moment has Arabic, a meaning and a reference', () => {
    for (const d of MOMENTS) { expect(d.ar).toBeTruthy(); expect(d.m).toBeTruthy(); expect(d.ref).toBeTruthy(); }
  });
  it('picks the moment by the time of day', () => {
    expect(momentsNow(times, at(6, 30))).toEqual(['wake', 'dress']);
    expect(momentsNow(times, at(13))).toEqual(['eat', 'ate']);
    expect(momentsNow(times, at(22))).toEqual(['sleep']);
  });
});
