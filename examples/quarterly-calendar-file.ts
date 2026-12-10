// Quarterly filings due on the last day of each quarter (modified following), exported as an
// .ics file that Google Calendar, Apple Calendar or Outlook can import, with reminders 7 and
// 1 days before at 09:00.
//
//   npm run build && node examples/quarterly-calendar-file.ts > quarterly.ics
import { createCalendar, occurrences, toICalendar } from '@contalert/duedates';

const calendar = createCalendar({
  holidays: ['2027-12-31'],
});

const filings = occurrences(
  { type: 'dayOfMonth', day: 'last', months: [3, 6, 9, 12], adjust: 'modifiedFollowing' },
  { from: '2027-01-01', to: '2027-12-31', calendar },
);

const ics = toICalendar(
  filings.map(({ due }) => ({
    date: due,
    title: 'Quarterly filing',
    description: 'Submit the quarterly report.',
    uid: `quarterly-filing-${due}@example.com`,
  })),
  { name: 'Filings 2027', reminders: [7, 1], reminderTime: '09:00' },
);

process.stdout.write(ics);
