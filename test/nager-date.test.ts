import { describe, expect, it, vi } from 'vitest';
import { loadHolidays, type CacheEntry } from '../examples/nager-date.ts';
import { createCalendar, nextDue } from '../src/index.js';

const HOLIDAYS = [
  { date: '2027-01-01', global: true, counties: null, types: ['Public'] },
  { date: '2027-03-31', global: false, counties: ['US-CA'], types: ['Public'] },
  { date: '2027-04-15', global: true, counties: null, types: ['Optional'] },
];

const api = (status = 200, body: unknown = HOLIDAYS) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(status === 204 ? null : JSON.stringify(body), { status }));

describe('examples/nager-date.ts', () => {
  it('keeps public holidays that apply nationwide or in the region', async () => {
    const base = { country: 'US', years: [2027], cache: new Map<string, CacheEntry>(), fetch: api() };
    const national = await loadHolidays(base);
    expect(['2027-01-01', '2027-03-31', '2027-04-15'].map(national)).toEqual([true, false, false]);
    const california = await loadHolidays({ ...base, region: 'US-CA' });
    expect(california('2027-03-31')).toBe(true);
  });

  it('works as a duedates calendar', async () => {
    const holidays = await loadHolidays({ country: 'US', years: [2026, 2027], cache: new Map(), fetch: api() });
    const calendar = createCalendar({ holidays });
    expect(nextDue({ type: 'businessDayOfMonth', n: 1 }, { from: '2027-01-01', calendar })?.due).toBe('2027-01-04');
  });

  it('downloads each year once', async () => {
    const fetch = api();
    const cache = new Map<string, CacheEntry>();
    await loadHolidays({ country: 'US', years: [2026, 2027, 2027], cache, fetch });
    await loadHolidays({ country: 'US', years: [2026, 2027], cache, fetch });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://date.nager.at/api/v3/PublicHolidays/2026/US',
      'https://date.nager.at/api/v3/PublicHolidays/2027/US',
    ]);
  });

  it('refreshes expired entries, and falls back to them when the API is down', async () => {
    const expired = { savedAt: Date.now() - 31 * 86_400_000, holidays: HOLIDAYS };
    const cache = new Map<string, CacheEntry>([['US-2027', expired]]);
    const stale = await loadHolidays({ country: 'US', years: [2027], cache, fetch: api(503) });
    expect(stale('2027-01-01')).toBe(true);
    expect(cache.get('US-2027')).toBe(expired);

    const fresh = await loadHolidays({ country: 'US', years: [2027], cache, fetch: api(200, []) });
    expect(fresh('2027-01-01')).toBe(false);
  });

  it('fails loudly instead of guessing', async () => {
    const base = { country: 'US', years: [2027], cache: new Map<string, CacheEntry>() };
    await expect(loadHolidays({ ...base, fetch: api(503) })).rejects.toThrow(/503/);
    await expect(loadHolidays({ ...base, country: 'XX', fetch: api(204) })).rejects.toThrow(/204/);
    await expect(loadHolidays({ ...base, country: 'usa', fetch: api() })).rejects.toThrow(RangeError);
    const holidays = await loadHolidays({ ...base, fetch: api() });
    expect(() => holidays('2028-01-01')).toThrow(/2028 were not loaded/);
  });
});
