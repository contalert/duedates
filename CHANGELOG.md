# Changelog

## 0.4.1 — 2026-12-21

- `examples/nager-date.ts` uses version 4 of the Nager.Date API, because version 3 reaches its end of life on
  2027-01-31. If you copied the file, copy it again. The new API only gives the official date of a holiday, so there is a
  new required option, `weekendShift`, for the day off when it falls on a weekend. The npm package itself is not affected.
- New guide: [migrating from moment-business-days](https://contalert.github.io/duedates/documents/Migrating_from_moment-business-days.html).
- npm description and keywords. No changes to the library code.

## 0.4.0 — 2026-12-15

- All rules accept `interval` and `anchor` for "every N weeks" and "every N months", e.g. biweekly payroll.
  Rules without `interval` behave as before.
- New copy-and-paste helper, [`examples/nager-date.ts`](https://github.com/contalert/duedates/blob/main/examples/nager-date.ts): public holidays from
  Nager.Date with a cache. It is not part of the npm package.
- API documentation site built with TypeDoc, from [`website/`](https://github.com/contalert/duedates/tree/main/website).

## 0.3.0 — 2026-12-10

- `toICalendar(events, options?)` exports deadlines as an iCalendar (`.ics`) file with all-day events and
  optional reminders, ready to import into Google Calendar, Apple Calendar or Outlook.
- Examples in [`examples/`](https://github.com/contalert/duedates/tree/main/examples), including public holidays from the free Nager.Date API.
- Property-based tests (fast-check) and a coverage threshold in CI. No changes to existing behavior.

## 0.2.0 — 2026-11-05

- Business hours for SLAs: `workingHours` calendar option (with breaks and per-weekday hours), and the
  `addBusinessHours`, `addBusinessMinutes`, `businessMinutesBetween` and `isWithinBusinessHours` methods.
- `now(timeZone?)` returns the current wall-clock moment as `YYYY-MM-DDTHH:mm`.

## 0.1.1 — 2026-11-03

- Releases are now built and published from GitHub Actions through npm trusted publishing, with provenance attestations. No library code changes.

## 0.1.0 — 2026-11-03

First release.

- Rules: `dayOfMonth`, `weekdayOfMonth`, `businessDayOfMonth` and `weekly`, with optional `months` filter.
- Business-day adjustments: `following`, `preceding`, `modifiedFollowing`, `modifiedPreceding`.
- Calendars with configurable weekends and holidays (list or function).
- `reminderDates` in business or calendar days.
- Time-zone-safe date helpers, including `today(timeZone)`.
