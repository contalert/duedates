// Public holidays from the free Nager.Date API (https://date.nager.at), used as a duedates calendar.
// duedates ships no holiday data on purpose; any source works, and Nager.Date covers 100+ countries.
//
//   npm run build && node examples/holidays-from-nager-date.ts BR 2027
//
// This calls the public API over the network. For production, cache the result: holidays for a
// year rarely change, and you shouldn't depend on a third-party API being up to compute a deadline.
import { createCalendar, nextDue } from '@contalert/duedates';

interface NagerHoliday {
  date: string;
  localName: string;
  name: string;
  /** `true` for nationwide holidays, `false` for holidays that only apply in some regions. */
  global: boolean;
  /** Regions (ISO 3166-2) where a non-global holiday applies, e.g. `["BR-SP"]`. */
  counties: string[] | null;
  /** e.g. `["Public"]`, `["Bank", "Optional"]`. */
  types: string[];
}

async function publicHolidays(countryCode: string, year: number, region?: string): Promise<string[]> {
  const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`);
  if (!response.ok) throw new Error(`Nager.Date answered ${response.status} for ${countryCode} ${year}`);
  const holidays = (await response.json()) as NagerHoliday[];
  return holidays
    .filter((holiday) => holiday.types.includes('Public'))
    .filter((holiday) => holiday.global || (region !== undefined && holiday.counties?.includes(region)))
    .map((holiday) => holiday.date);
}

const countryCode = process.argv[2] ?? 'US';
const year = Number(process.argv[3] ?? new Date().getFullYear() + 1);

const holidays = await publicHolidays(countryCode, year);
const calendar = createCalendar({ holidays });

console.log(`${holidays.length} public holidays in ${countryCode} ${year}: ${holidays.join(', ')}`);

for (let month = 1; month <= 12; month++) {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const fifth = nextDue({ type: 'businessDayOfMonth', n: 5 }, { from: first, calendar });
  console.log(`5th business day of ${first.slice(0, 7)}: ${fifth?.due}`);
}
