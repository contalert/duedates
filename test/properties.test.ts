// Property-based tests: instead of a few hand-picked dates, fast-check generates thousands of
// random dates, calendars and rules, and checks invariants that must hold for all of them.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  createCalendar,
  daysInMonth,
  occurrences,
  reminderDates,
  weekdayOf,
  type Calendar,
  type DateString,
  type Rule,
  type Weekday,
} from '../src/index.js';

const RUNS = { numRuns: 500 };

/** Any date from 1900 to 2199. */
const date = fc.integer({ min: -36_524, max: 73_048 }).map((offset) => addDays('2000-01-01', offset));

const weekday = fc.integer({ min: 1, max: 7 }) as fc.Arbitrary<Weekday>;

/** A weekend of 0 to 3 days, and a pseudo-random set of holidays (about 1 day in `rate`). */
const calendar: fc.Arbitrary<Calendar> = fc
  .record({
    weekend: fc.uniqueArray(weekday, { minLength: 0, maxLength: 3 }),
    seed: fc.integer({ min: 1, max: 1_000_000 }),
    rate: fc.integer({ min: 5, max: 40 }),
  })
  .map(({ weekend, seed, rate }) =>
    createCalendar({
      weekend,
      holidays: (d) => hash(`${seed}:${d}`) % rate === 0,
    }),
  );

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function toUtcDate(d: DateString): Date {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  const value = new Date(0);
  value.setUTCFullYear(y, m - 1, day);
  return value;
}

describe('date arithmetic', () => {
  it('addDays is reversible and agrees with UTC Date math', () => {
    fc.assert(
      fc.property(date, fc.integer({ min: -5000, max: 5000 }), (d, n) => {
        const moved = addDays(d, n);
        expect(addDays(moved, -n)).toBe(d);
        expect(toUtcDate(moved).getTime() - toUtcDate(d).getTime()).toBe(n * 86_400_000);
      }),
      RUNS,
    );
  });

  it('weekdayOf repeats every 7 days and matches Date#getUTCDay', () => {
    fc.assert(
      fc.property(date, (d) => {
        expect(weekdayOf(addDays(d, 7))).toBe(weekdayOf(d));
        expect(weekdayOf(d)).toBe(toUtcDate(d).getUTCDay() || 7);
      }),
      RUNS,
    );
  });

  it('daysInMonth matches the day before the 1st of the next month', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1900, max: 2199 }), fc.integer({ min: 1, max: 12 }), (year, month) => {
        const nextFirst = new Date(Date.UTC(year, month, 1));
        nextFirst.setUTCDate(0);
        expect(daysInMonth(year, month)).toBe(nextFirst.getUTCDate());
      }),
      RUNS,
    );
  });
});

describe('calendar', () => {
  it('following / preceding land on the nearest business day', () => {
    fc.assert(
      fc.property(calendar, date, (cal, d) => {
        const next = cal.adjust(d, 'following');
        const previous = cal.adjust(d, 'preceding');
        expect(cal.isBusinessDay(next)).toBe(true);
        expect(cal.isBusinessDay(previous)).toBe(true);
        expect(next >= d && previous <= d).toBe(true);
        for (let x = d; x < next; x = addDays(x, 1)) expect(cal.isBusinessDay(x)).toBe(false);
        for (let x = d; x > previous; x = addDays(x, -1)) expect(cal.isBusinessDay(x)).toBe(false);
        if (cal.isBusinessDay(d)) expect(next === d && previous === d).toBe(true);
      }),
      RUNS,
    );
  });

  it('modified conventions stay in the month whenever the month has a business day there', () => {
    fc.assert(
      fc.property(calendar, date, (cal, d) => {
        const modifiedFollowing = cal.adjust(d, 'modifiedFollowing');
        const modifiedPreceding = cal.adjust(d, 'modifiedPreceding');
        expect(cal.isBusinessDay(modifiedFollowing)).toBe(true);
        expect(cal.isBusinessDay(modifiedPreceding)).toBe(true);
        const month = d.slice(0, 7);
        const following = cal.adjust(d, 'following');
        const preceding = cal.adjust(d, 'preceding');
        if (following.startsWith(month)) expect(modifiedFollowing).toBe(following);
        else if (preceding.startsWith(month)) expect(modifiedFollowing).toBe(preceding);
        if (preceding.startsWith(month)) expect(modifiedPreceding).toBe(preceding);
        else if (following.startsWith(month)) expect(modifiedPreceding).toBe(following);
      }),
      RUNS,
    );
  });

  it('addBusinessDays and businessDaysBetween agree', () => {
    fc.assert(
      fc.property(calendar, date, fc.integer({ min: 0, max: 60 }), (cal, d, n) => {
        const later = cal.addBusinessDays(d, n);
        expect(cal.businessDaysBetween(d, later)).toBe(n);
        expect(cal.businessDaysBetween(later, d)).toBe(n === 0 ? 0 : -n);
        if (n > 0) expect(cal.isBusinessDay(later)).toBe(true);
        // Going back from a business day is the exact inverse.
        const start = cal.adjust(d, 'following');
        expect(cal.addBusinessDays(cal.addBusinessDays(start, n), -n)).toBe(start);
      }),
      RUNS,
    );
  });
});

describe('rules', () => {
  const adjustment = fc.constantFrom('none', 'following', 'preceding', 'modifiedFollowing', 'modifiedPreceding');
  const rule: fc.Arbitrary<Rule> = fc.oneof(
    fc.record({
      type: fc.constant('dayOfMonth' as const),
      day: fc.oneof(fc.integer({ min: 1, max: 31 }), fc.constant('last' as const)),
      adjust: adjustment,
    }),
    fc.record({
      type: fc.constant('weekdayOfMonth' as const),
      weekday,
      nth: fc.constantFrom(1, 2, 3, 4, -1, -2),
      adjust: adjustment,
    }),
    fc.record({
      type: fc.constant('businessDayOfMonth' as const),
      n: fc.constantFrom(1, 2, 5, 10, -1, -3),
    }),
    fc.record({ type: fc.constant('weekly' as const), weekday, adjust: adjustment }),
  );

  it('occurrences are sorted, unique and inside the requested range', () => {
    fc.assert(
      fc.property(calendar, rule, date, fc.integer({ min: 1, max: 400 }), (cal, r, from, span) => {
        const to = addDays(from, span);
        const list = occurrences(r, { from, to, calendar: cal });
        for (let i = 0; i < list.length; i++) {
          const { due, nominal } = list[i]!;
          expect(due >= from && due <= to).toBe(true);
          if (i > 0) expect(due > list[i - 1]!.due).toBe(true);
          if (r.type === 'businessDayOfMonth') {
            expect(due).toBe(nominal);
            expect(cal.isBusinessDay(due)).toBe(true);
          } else {
            expect(due).toBe(cal.adjust(nominal, r.adjust ?? 'none'));
          }
        }
      }),
      RUNS,
    );
  });

  it('count returns a prefix of the unbounded list', () => {
    fc.assert(
      fc.property(calendar, rule, date, fc.integer({ min: 1, max: 12 }), (cal, r, from, count) => {
        const firstFew = occurrences(r, { from, count, calendar: cal });
        const wide = occurrences(r, { from, count: count + 5, calendar: cal });
        expect(wide.slice(0, firstFew.length)).toEqual(firstFew);
      }),
      RUNS,
    );
  });
});

describe('reminders', () => {
  it('are sorted, unique and never after the due date', () => {
    fc.assert(
      fc.property(
        calendar,
        date,
        fc.array(fc.integer({ min: 0, max: 30 }), { maxLength: 6 }),
        fc.constantFrom('businessDays' as const, 'calendarDays' as const),
        (cal, due, offsets, unit) => {
          const dates = reminderDates(due, offsets, { calendar: cal, unit });
          expect(dates).toEqual([...new Set(dates)].sort());
          for (const d of dates) expect(d <= due).toBe(true);
        },
      ),
      RUNS,
    );
  });
});

describe('business hours', () => {
  const minuteOfDay = fc.integer({ min: 0, max: 24 * 60 - 1 });
  const dateTime = fc
    .tuple(date, minuteOfDay)
    .map(([d, m]) => `${d}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

  it('addBusinessMinutes and businessMinutesBetween agree', () => {
    const cal = createCalendar({ workingHours: [['09:00', '12:00'], ['13:00', '18:00']] });
    fc.assert(
      fc.property(dateTime, fc.integer({ min: 0, max: 5000 }), (start, minutes) => {
        const end = cal.addBusinessMinutes(start, minutes);
        expect(end >= start).toBe(true);
        expect(cal.businessMinutesBetween(start, end)).toBe(minutes);
      }),
      RUNS,
    );
  });
});
