import { describe, expect, it, vi } from 'vitest';
import { loadHolidays, type CacheEntry, type LoadHolidaysOptions } from '../examples/nager-date.ts';
import { createCalendar, nextDue } from '../src/index.js';

const HOLIDAYS = [
  { date: '2027-01-01', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] },
  { date: '2027-03-31', nationalHoliday: false, subdivisionCodes: ['US-CA'], holidayTypes: ['Public'] },
  { date: '2027-04-15', nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Optional'] },
];

const US = { country: 'US', weekendShift: { saturday: -1, sunday: 1 } };

const api = (status = 200, body: unknown = HOLIDAYS) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(JSON.stringify(body), { status }));

describe('examples/nager-date.ts', () => {
  it('keeps public holidays that apply nationwide or in the region', async () => {
    const base = { ...US, years: [2027], cache: new Map<string, CacheEntry>(), fetch: api() };
    const national = await loadHolidays(base);
    expect(['2027-01-01', '2027-03-31', '2027-04-15'].map(national)).toEqual([true, false, false]);
    const california = await loadHolidays({ ...base, region: 'US-CA' });
    expect(california('2027-03-31')).toBe(true);
  });

  it('marks the day off when a holiday falls on a weekend', async () => {
    const official = (...dates: string[]) =>
      api(200, dates.map((date) => ({ date, name: date, nationalHoliday: true, subdivisionCodes: null, holidayTypes: ['Public'] })));
    const base = { country: 'US', years: [2027, 2028] };
    const days = ['2027-12-24', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28'];
    const load = (weekendShift: LoadHolidaysOptions['weekendShift']) =>
      loadHolidays({ ...base, weekendShift, cache: new Map(), fetch: official('2027-12-25', '2027-12-26') });

    // US: Saturday → Friday, Sunday → Monday
    expect(days.map(await load({ saturday: -1, sunday: 1 }))).toEqual([true, true, true, true, false]);
    // UK: Christmas takes Monday, so Boxing Day takes Tuesday
    expect(days.map(await load({ saturday: 2, sunday: 1 }))).toEqual([false, true, true, true, true]);
    expect(days.map(await load({}))).toEqual([false, true, true, false, false]);
    // A rule per holiday
    const onlyChristmas = await load(({ date }) => (date.endsWith('12-25') ? { saturday: 2 } : {}));
    expect(days.map(onlyChristmas)).toEqual([false, true, true, true, false]);

    // New Year's Day 2028 is a Saturday: its day off is in 2027
    const newYear = await loadHolidays({ ...US, years: [2027, 2028], cache: new Map(), fetch: official('2028-01-01') });
    expect(newYear('2027-12-31')).toBe(true);
  });

  it('works as a duedates calendar', async () => {
    const holidays = await loadHolidays({ ...US, years: [2026, 2027], cache: new Map(), fetch: api() });
    const calendar = createCalendar({ holidays });
    expect(nextDue({ type: 'businessDayOfMonth', n: 1 }, { from: '2027-01-01', calendar })?.due).toBe('2027-01-04');
  });

  it('downloads each year once', async () => {
    const fetch = api();
    const cache = new Map<string, CacheEntry>();
    await loadHolidays({ ...US, years: [2026, 2027, 2027], cache, fetch });
    await loadHolidays({ ...US, years: [2026, 2027], cache, fetch });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://nagerholidays.com/api/v4/Holidays/US/2026',
      'https://nagerholidays.com/api/v4/Holidays/US/2027',
    ]);
  });

  it('refreshes expired entries, and falls back to them when the API is down', async () => {
    const expired = { savedAt: Date.now() - 31 * 86_400_000, holidays: HOLIDAYS };
    const cache = new Map<string, CacheEntry>([['v4-US-2027', expired]]);
    const stale = await loadHolidays({ ...US, years: [2027], cache, fetch: api(503) });
    expect(stale('2027-01-01')).toBe(true);
    expect(cache.get('v4-US-2027')).toBe(expired);

    const fresh = await loadHolidays({ ...US, years: [2027], cache, fetch: api(200, []) });
    expect(fresh('2027-01-01')).toBe(false);
  });

  it('fails loudly instead of guessing', async () => {
    const base = { ...US, years: [2027], cache: new Map<string, CacheEntry>() };
    await expect(loadHolidays({ ...base, fetch: api(503) })).rejects.toThrow(/503/);
    await expect(loadHolidays({ ...base, country: 'XX', fetch: api(404) })).rejects.toThrow(/404/);
    await expect(loadHolidays({ ...base, country: 'usa', fetch: api() })).rejects.toThrow(RangeError);
    const holidays = await loadHolidays({ ...base, fetch: api() });
    expect(() => holidays('2028-01-01')).toThrow(/2028 were not loaded/);
  });
});
