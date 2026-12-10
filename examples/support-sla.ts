// Support tickets answered within 4 business hours, with a lunch break and a shorter Friday.
//
//   npm run build && node examples/support-sla.ts
import { createCalendar } from '@contalert/duedates';

const support = createCalendar({
  holidays: ['2026-12-25'],
  workingHours: {
    1: [['09:00', '12:00'], ['13:00', '18:00']],
    2: [['09:00', '12:00'], ['13:00', '18:00']],
    3: [['09:00', '12:00'], ['13:00', '18:00']],
    4: [['09:00', '12:00'], ['13:00', '18:00']],
    5: [['09:00', '13:00']],
  },
});

const tickets = ['2026-12-23T16:30', '2026-12-24T20:00', '2026-12-28T11:15'];

for (const openedAt of tickets) {
  const answerBy = support.addBusinessHours(openedAt, 4);
  console.log(`Opened ${openedAt} → answer by ${answerBy}`);
}
