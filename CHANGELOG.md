# Changelog

## 0.3.0 — 2026-12-10

- `toICalendar(events, options?)` exports deadlines as an iCalendar (`.ics`) file with all-day events and
  optional reminders, ready to import into Google Calendar, Apple Calendar or Outlook.
- Examples in [`examples/`](examples), including public holidays from the free Nager.Date API.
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
