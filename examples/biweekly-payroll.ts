// Payday every other Friday, moved back to the previous business day when it falls on a holiday.
//
//   npm run build && node examples/biweekly-payroll.ts
import { createCalendar, occurrences } from '@contalert/duedates';

const calendar = createCalendar({ holidays: ['2026-12-25', '2027-01-01'] });

const paydays = occurrences(
  { type: 'weekly', weekday: 5, interval: 2, anchor: '2026-12-18', adjust: 'preceding' },
  { from: '2026-12-15', count: 6, calendar },
);

for (const { nominal, due } of paydays) {
  console.log(due === nominal ? due : `${due}  (moved from ${nominal})`);
}
