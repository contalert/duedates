// Monthly invoices due on the 20th. When the 20th is not a business day, the invoice is due on the
// next one, and reminders go out 5 and 1 business days before.
//
//   npm run build && node examples/invoice-due-dates.ts
import { createCalendar, occurrences, reminderDates } from '@contalert/duedates';

const calendar = createCalendar({
  holidays: ['2026-12-25', '2027-01-01'],
});

const invoices = occurrences(
  { type: 'dayOfMonth', day: 20, adjust: 'following' },
  { from: '2026-12-01', count: 6, calendar },
);

for (const { nominal, due } of invoices) {
  const reminders = reminderDates(due, [5, 1], { calendar });
  const moved = nominal === due ? '' : ` (moved from ${nominal})`;
  console.log(`Due ${due}${moved} · remind on ${reminders.join(' and ')}`);
}
