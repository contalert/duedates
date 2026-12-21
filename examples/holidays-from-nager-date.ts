// Public holidays from the free Nager.Date API (https://nagerholidays.com), used as a duedates calendar.
// duedates ships no holiday data on purpose; any source works, and Nager.Date covers 100+ countries.
//
//   npm run build && node examples/holidays-from-nager-date.ts 2027
//
// The first run calls the public API; later runs read the copies saved in the temporary folder.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCalendar, occurrences } from '@contalert/duedates';
import { loadHolidays, type CacheEntry, type HolidayCache } from './nager-date.ts';

const folder = join(tmpdir(), 'duedates-holidays');
await mkdir(folder, { recursive: true });

const fileCache: HolidayCache = {
  async get(key) {
    try {
      return JSON.parse(await readFile(join(folder, `${key}.json`), 'utf8')) as CacheEntry;
    } catch {
      return undefined; // not saved yet, or unreadable: download it again
    }
  },
  set: (key, entry) => writeFile(join(folder, `${key}.json`), JSON.stringify(entry)),
};

const year = Number(process.argv[2] ?? new Date().getFullYear() + 1);

const holidays = await loadHolidays({
  country: 'US',
  years: [year - 1, year, year + 1],
  weekendShift: { saturday: -1, sunday: 1 }, // the day off is Friday or Monday
  cache: fileCache,
});
const calendar = createCalendar({ holidays });

const rule = { type: 'businessDayOfMonth', n: 5 } as const;
for (const { due } of occurrences(rule, { from: `${year}-01-01`, to: `${year}-12-31`, calendar })) {
  console.log(`5th business day of ${due.slice(0, 7)}: ${due}`);
}
