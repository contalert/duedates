// Public holidays from the free Nager.Date API (https://nagerholidays.com), with a cache.
//
// Copy this file into your project: it has no dependencies. It isn't part of the npm package because
// duedates never talks to the network or ships holiday data.

interface NagerHoliday {
  /** The official date, even when the day off is moved because it falls on a weekend. */
  date: string;
  name: string;
  /** `true` for nationwide holidays, `false` for holidays that only apply in some regions. */
  nationalHoliday: boolean;
  /** Regions (ISO 3166-2) where a non-national holiday applies, e.g. `["US-CA"]`. */
  subdivisionCodes: string[] | null;
  /** e.g. `["Public"]`, `["Bank", "Optional"]`. */
  holidayTypes: string[];
}

export interface CacheEntry {
  /** When the data was downloaded, in milliseconds since 1970. */
  savedAt: number;
  holidays: NagerHoliday[];
}

/** Where downloaded years are kept. A `Map` works; so does a wrapper around a file, Redis or a database table. */
export interface HolidayCache {
  get(key: string): CacheEntry | undefined | Promise<CacheEntry | undefined>;
  set(key: string, entry: CacheEntry): unknown;
}

/** How many days a holiday moves when it falls on a weekend. `{}` means it doesn't move. */
export interface WeekendShift {
  saturday?: number;
  sunday?: number;
}

export interface LoadHolidaysOptions {
  /** ISO 3166-1 country code, e.g. `US`. */
  country: string;
  /** Every year your deadlines can touch. Include the neighbors: a January deadline may look at December.
   * The API covers last year to 5 years ahead. */
  years: readonly number[];
  /** ISO 3166-2 region, e.g. `US-CA`, to include its regional holidays. */
  region?: string;
  /**
   * The day off when a holiday falls on a weekend. The API only gives the official date, so you have to choose:
   *
   * - US federal offices: `{ saturday: -1, sunday: 1 }` (Friday or Monday)
   * - United Kingdom: `{ saturday: 2, sunday: 1 }` (the next weekday that isn't a holiday)
   * - South Africa: `{ sunday: 1 }`
   * - Germany, Brazil and others that don't move holidays: `{}`
   *
   * Pass a function when the rule isn't the same for every holiday, e.g. in Australia, where Easter Saturday stays put.
   * Check your country's rule: it can also vary by region or employer.
   */
  weekendShift: WeekendShift | ((holiday: { date: string; name: string }) => WeekendShift);
  cache: HolidayCache;
  /** Download a year again after this many days. Defaults to 30. */
  maxAgeDays?: number;
  fetch?: typeof globalThis.fetch;
}

/**
 * Downloads the years that aren't cached and returns a function for `createCalendar({ holidays })`.
 *
 * - If the API is down, an expired cache entry is used; with no entry at all, it throws.
 * - A holiday on a weekend also marks its day off, following `weekendShift`.
 * - Asking about a year that wasn't loaded throws, instead of silently treating its holidays as business days.
 */
export async function loadHolidays(options: LoadHolidaysOptions): Promise<(date: string) => boolean> {
  const { country, region, cache } = options;
  if (!/^[A-Z]{2}$/.test(country)) throw new RangeError(`Invalid country ${JSON.stringify(country)}: expected e.g. "US"`);

  const years = new Set(options.years);
  const dates = new Set<string>();
  const applicable: NagerHoliday[] = [];
  for (const year of years) {
    for (const holiday of await loadYear(country, year, options, cache)) {
      const applies = holiday.nationalHoliday || (region !== undefined && holiday.subdivisionCodes?.includes(region));
      // The API can list a date twice, e.g. once per group of regions.
      if (applies && holiday.holidayTypes.includes('Public') && !dates.has(holiday.date)) {
        applicable.push(holiday);
        dates.add(holiday.date);
      }
    }
  }
  for (const holiday of applicable) {
    const dayOff = shifted(holiday, options.weekendShift, dates);
    if (dayOff) dates.add(dayOff);
  }

  return (date) => {
    const year = Number(date.slice(0, 4));
    if (!years.has(year)) throw new RangeError(`Holidays for ${country} ${year} were not loaded`);
    return dates.has(date);
  };
}

function shifted(holiday: NagerHoliday, rule: LoadHolidaysOptions['weekendShift'], taken: ReadonlySet<string>) {
  const time = Date.parse(holiday.date); // a date without a time is midnight UTC
  const weekday = new Date(time).getUTCDay();
  const shift = typeof rule === 'function' ? rule(holiday) : rule;
  const days = weekday === 6 ? shift.saturday : weekday === 0 ? shift.sunday : undefined;
  if (!days) return undefined;

  // Christmas on Saturday and Boxing Day on Sunday can't share the same Monday: the second one takes Tuesday.
  const step = Math.sign(days);
  for (let offset = days; ; offset += step) {
    const date = new Date(time + offset * 86_400_000).toISOString().slice(0, 10);
    if (!taken.has(date)) return date;
  }
}

async function loadYear(country: string, year: number, options: LoadHolidaysOptions, cache: HolidayCache) {
  // "v4" is the API version: a cache filled by another version has other fields.
  const key = `v4-${country}-${year}`;
  const cached = await cache.get(key);
  const maxAge = (options.maxAgeDays ?? 30) * 86_400_000;
  if (cached && Date.now() - cached.savedAt < maxAge) return cached.holidays;

  let holidays: NagerHoliday[];
  try {
    holidays = await download(country, year, options.fetch ?? globalThis.fetch);
  } catch (error) {
    if (cached) return cached.holidays;
    throw error;
  }
  await cache.set(key, { savedAt: Date.now(), holidays });
  return holidays;
}

async function download(country: string, year: number, fetch: typeof globalThis.fetch): Promise<NagerHoliday[]> {
  const response = await fetch(`https://nagerholidays.com/api/v4/Holidays/${country}/${year}`, {
    signal: AbortSignal.timeout(10_000),
  });
  // 404 is an unknown country, 400 a year the API doesn't cover.
  if (response.status !== 200) throw new Error(`Nager.Date answered ${response.status} for ${country} ${year}`);
  return (await response.json()) as NagerHoliday[];
}
