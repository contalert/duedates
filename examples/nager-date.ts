// Public holidays from the free Nager.Date API (https://date.nager.at), with a cache.
//
// Copy this file into your project: it has no dependencies. It isn't part of the npm package because
// duedates never talks to the network or ships holiday data.

interface NagerHoliday {
  date: string;
  /** `true` for nationwide holidays, `false` for holidays that only apply in some regions. */
  global: boolean;
  /** Regions (ISO 3166-2) where a non-global holiday applies, e.g. `["US-CA"]`. */
  counties: string[] | null;
  /** e.g. `["Public"]`, `["Bank", "Optional"]`. */
  types: string[];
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

export interface LoadHolidaysOptions {
  /** ISO 3166-1 country code, e.g. `US`. */
  country: string;
  /** Every year your deadlines can touch. Include the neighbors: a January deadline may look at December. */
  years: readonly number[];
  /** ISO 3166-2 region, e.g. `US-CA`, to include its regional holidays. */
  region?: string;
  cache: HolidayCache;
  /** Download a year again after this many days. Defaults to 30. */
  maxAgeDays?: number;
  fetch?: typeof globalThis.fetch;
}

/**
 * Downloads the years that aren't cached and returns a function for `createCalendar({ holidays })`.
 *
 * - If the API is down, an expired cache entry is used; with no entry at all, it throws.
 * - Asking about a year that wasn't loaded throws, instead of silently treating its holidays as business days.
 */
export async function loadHolidays(options: LoadHolidaysOptions): Promise<(date: string) => boolean> {
  const { country, region, cache } = options;
  if (!/^[A-Z]{2}$/.test(country)) throw new RangeError(`Invalid country ${JSON.stringify(country)}: expected e.g. "US"`);

  const years = new Set(options.years);
  const dates = new Set<string>();
  for (const year of years) {
    for (const holiday of await loadYear(country, year, options, cache)) {
      const applies = holiday.global || (region !== undefined && holiday.counties?.includes(region));
      if (applies && holiday.types.includes('Public')) dates.add(holiday.date);
    }
  }

  return (date) => {
    const year = Number(date.slice(0, 4));
    if (!years.has(year)) throw new RangeError(`Holidays for ${country} ${year} were not loaded`);
    return dates.has(date);
  };
}

async function loadYear(country: string, year: number, options: LoadHolidaysOptions, cache: HolidayCache) {
  const key = `${country}-${year}`;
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
  const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`, {
    signal: AbortSignal.timeout(10_000),
  });
  // Unknown countries get an empty 204 answer, which is "ok" but has no holidays in it.
  if (response.status !== 200) throw new Error(`Nager.Date answered ${response.status} for ${country} ${year}`);
  return (await response.json()) as NagerHoliday[];
}
