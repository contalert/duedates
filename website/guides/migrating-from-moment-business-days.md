---
title: Migrating from moment-business-days
category: Guides
---

# Migrating from moment-business-days

[`moment-business-days`](https://github.com/kalmecak/moment-business-days) adds business days to Moment.js. Its last release is from 2022, and Moment.js describes itself as [a legacy project in maintenance mode](https://momentjs.com/docs/#/-project-status/).

This guide shows how to do the same things with `duedates`, and where the results differ.

## Should you migrate?

It's a good fit if you want to drop Moment.js, if you need TypeScript types, or if your business days belong to deadlines: invoices, payroll, filings, SLAs.

Stay where you are, or look at a plugin for the date library you already use, if:

- the rest of your code passes Moment objects around and you don't plan to change that;
- you need date formatting or parsing, which `duedates` doesn't do;
- you use `monthBusinessWeeks()` or `monthNaturalWeeks()`, which have no equivalent here.

## The main difference

`moment-business-days` returns Moment objects, which are a moment in time. `duedates` takes and returns plain `YYYY-MM-DD` strings, which are a day on the calendar. There is no time zone in them, so a deadline can't move by a day when the server changes zone.

If you still have Moment objects at the edges of your code, convert there:

```js
const date = someMoment.format('YYYY-MM-DD'); // Moment → duedates
const back = moment(date, 'YYYY-MM-DD'); // duedates → Moment
```

## Holidays and working days

Before, the settings belong to a Moment locale, so they apply to the whole program:

```js
moment.updateLocale('en', {
  holidays: ['12-25-2026', '01-01-2027'],
  holidayFormat: 'MM-DD-YYYY',
  workingWeekdays: [1, 2, 3, 4, 5],
});
```

After, they belong to a calendar, and you can have several at once, such as one per country or customer:

```ts
import { createCalendar } from '@contalert/duedates';

const calendar = createCalendar({ holidays: ['2026-12-25', '2027-01-01'] });
const sixDayWeek = createCalendar({ weekend: [7], holidays: ['2026-12-25', '2027-01-01'] });
```

Note that `weekend` lists the days **off**, while `workingWeekdays` lists the days worked. Sunday is 0 in `workingWeekdays` and 7 in `weekend`; Monday to Saturday are 1 to 6 in both.

## Method by method

| moment-business-days | duedates |
| --- | --- |
| `m.isBusinessDay()` | `calendar.isBusinessDay(date)` |
| `m.isHoliday()` | `calendar.isHoliday(date)` |
| `m.businessAdd(3)` | `calendar.addBusinessDays(date, 3)` |
| `m.businessSubtract(3)` | `calendar.addBusinessDays(date, -3)` |
| `m.nextBusinessDay()` | `calendar.addBusinessDays(date, 1)` |
| `m.prevBusinessDay()` | `calendar.addBusinessDays(date, -1)` |
| `end.businessDiff(start)` | `calendar.businessDaysBetween(start, end)`, see below |
| `m.businessDaysIntoMonth()` | `calendar.businessDaysBetween(lastDayOfPreviousMonth, date)` |
| `m.monthBusinessDays()` | a loop with `isBusinessDay`, see below |

With the calendar above:

```ts
calendar.isBusinessDay('2026-12-25'); // false
calendar.addBusinessDays('2026-12-24', 1); // '2026-12-28'
calendar.addBusinessDays('2027-01-04', -1); // '2026-12-31'
calendar.businessDaysBetween('2026-12-21', '2026-12-31'); // 7
```

`nextBusinessDay()` looks only 7 days ahead unless you raise `nextBusinessDayLimit`. There is no such setting to remember here.

The business days of a month:

```ts
import { addDays, daysInMonth } from '@contalert/duedates';

const january = Array.from({ length: daysInMonth(2027, 1) }, (_, i) => addDays('2027-01-01', i));
january.filter((date) => calendar.isBusinessDay(date)).length; // 20
```

## Check your differences

`businessDiff()` is the one method that can give another number. When both dates are business days, or both are days off, the results are the same. When only one of them is a day off, they differ by one, because `moment-business-days` counts the first day and not the last, and `duedates` counts the last day and not the first:

| From | To | `businessDiff` | `businessDaysBetween` |
| --- | --- | --- | --- |
| Mon 2026-11-02 | Fri 2026-11-13 | 9 | 9 |
| Mon 2026-11-02 | Sat 2026-11-14 | 10 | 9 |
| Sun 2026-11-01 | Mon 2026-11-02 | 0 | 1 |

`businessDiff()` also ignores the order of the dates by default, while `businessDaysBetween` is negative when the end comes first. Use `Math.abs()` if you relied on that.

## How this guide was checked

We ran both libraries side by side over 400 consecutive days, with weekends and four holidays. Checking, adding and subtracting business days gave the same answer every time, and the only differences were the ones described above.

## What you can do next

Once the dates are plain strings, the rest of the library works on the same calendar:

```ts
import { occurrences, reminderDates } from '@contalert/duedates';

// Due on the 1st, or the next business day
occurrences({ type: 'dayOfMonth', day: 1, adjust: 'following' }, { from: '2027-01-01', count: 1, calendar })[0].due; // '2027-01-04'

// Remind 3 and 1 business days before
reminderDates('2027-01-04', [3, 1], { calendar }); // ['2026-12-29', '2026-12-31']
```

Something missing for your migration? [Open an issue](https://github.com/contalert/duedates/issues).
