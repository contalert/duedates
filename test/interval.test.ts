import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, createCalendar, nextDue, occurrences, weekdayOf, type Rule, type Weekday } from '../src/index.js';

const dues = (rule: Rule, from: string, count: number) => occurrences(rule, { from, count }).map(({ due }) => due);

describe('weekly interval', () => {
  it('runs every other week, in step with the anchor', () => {
    const rule: Rule = { type: 'weekly', weekday: 5, interval: 2, anchor: '2026-12-18' };
    expect(dues(rule, '2026-12-15', 3)).toEqual(['2026-12-18', '2027-01-01', '2027-01-15']);
    expect(dues(rule, '2026-12-19', 2)).toEqual(['2027-01-01', '2027-01-15']);
  });

  it('accepts any day of the anchor week, Monday to Sunday', () => {
    for (const anchor of ['2026-12-14', '2026-12-18', '2026-12-20']) {
      expect(dues({ type: 'weekly', weekday: 5, interval: 2, anchor }, '2026-12-14', 1)).toEqual(['2026-12-18']);
    }
    expect(dues({ type: 'weekly', weekday: 5, interval: 2, anchor: '2026-12-21' }, '2026-12-14', 1)).toEqual(['2026-12-25']);
  });

  it('only sets the rhythm: dates before the anchor are included', () => {
    expect(dues({ type: 'weekly', weekday: 5, interval: 3, anchor: '2026-12-18' }, '2026-11-01', 3)).toEqual([
      '2026-11-06',
      '2026-11-27',
      '2026-12-18',
    ]);
  });

  it('moves a payday off a holiday without changing the rhythm', () => {
    const calendar = createCalendar({ holidays: ['2027-01-01'] });
    const rule: Rule = { type: 'weekly', weekday: 5, interval: 2, anchor: '2026-12-18', adjust: 'preceding' };
    expect(occurrences(rule, { from: '2026-12-19', count: 2, calendar })).toEqual([
      { nominal: '2027-01-01', due: '2026-12-31' },
      { nominal: '2027-01-15', due: '2027-01-15' },
    ]);
  });
});

describe('monthly interval', () => {
  it('runs every 2 months across a year boundary', () => {
    expect(dues({ type: 'dayOfMonth', day: 10, interval: 2, anchor: '2026-11-01' }, '2026-12-01', 3)).toEqual([
      '2027-01-10',
      '2027-03-10',
      '2027-05-10',
    ]);
  });

  it('supports intervals that do not divide a year', () => {
    expect(dues({ type: 'dayOfMonth', day: 'last', interval: 5, anchor: '2026-12-15' }, '2026-12-01', 4)).toEqual([
      '2026-12-31',
      '2027-05-31',
      '2027-10-31',
      '2028-03-31',
    ]);
  });

  it('works with the other monthly rules', () => {
    expect(dues({ type: 'businessDayOfMonth', n: 1, interval: 6, anchor: '2027-01-01' }, '2026-12-01', 2)).toEqual([
      '2027-01-01',
      '2027-07-01',
    ]);
    expect(dues({ type: 'weekdayOfMonth', weekday: 1, nth: 1, interval: 3, anchor: '2027-02-01' }, '2027-01-01', 2)).toEqual([
      '2027-02-01',
      '2027-05-03',
    ]);
  });
});

describe('interval validation', () => {
  const next = (rule: Rule) => () => nextDue(rule, { from: '2026-12-15' });

  it('rejects bad intervals and missing or invalid anchors', () => {
    expect(next({ type: 'weekly', weekday: 5, interval: 0 })).toThrow(/interval/);
    expect(next({ type: 'weekly', weekday: 5, interval: 1.5, anchor: '2026-12-18' })).toThrow(/interval/);
    expect(next({ type: 'weekly', weekday: 5, interval: 2 })).toThrow(/anchor/);
    expect(next({ type: 'dayOfMonth', day: 1, interval: 2, anchor: '2026-02-30' })).toThrow(RangeError);
    expect(next({ type: 'dayOfMonth', day: 1, interval: 2, anchor: '2026-12-01', months: [1] })).toThrow(/not both/);
  });

  it('treats an interval of 1 like no interval', () => {
    expect(dues({ type: 'weekly', weekday: 5, interval: 1 }, '2026-12-15', 4)).toEqual(
      dues({ type: 'weekly', weekday: 5 }, '2026-12-15', 4),
    );
  });
});

describe('interval properties', () => {
  const date = fc.integer({ min: -36_000, max: 70_000 }).map((n) => addDays('2000-01-01', n));
  const interval = fc.integer({ min: 1, max: 30 });
  const monthIndex = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));

  it('weekly dates are exactly 7 × interval days apart and in step with the anchor', () => {
    fc.assert(
      fc.property(date, date, interval, fc.integer({ min: 1, max: 7 }), (from, anchor, n, weekday) => {
        const list = dues({ type: 'weekly', weekday: weekday as Weekday, interval: n, anchor }, from, 4);
        expect(list).toHaveLength(4);
        expect(list[0]! < addDays(from, 7 * n)).toBe(true);
        list.slice(1).forEach((d, i) => expect(d).toBe(addDays(list[i]!, 7 * n)));
        // The occurrence in the anchor's own week must be part of the series.
        const inAnchorWeek = addDays(anchor, weekday - weekdayOf(anchor));
        expect(dues({ type: 'weekly', weekday: weekday as Weekday, interval: n, anchor }, inAnchorWeek, 1)).toEqual([inAnchorWeek]);
      }),
      { numRuns: 500 },
    );
  });

  it('monthly dates are exactly `interval` months apart and in step with the anchor', () => {
    fc.assert(
      fc.property(date, date, interval, fc.integer({ min: 1, max: 31 }), (from, anchor, n, day) => {
        const list = dues({ type: 'dayOfMonth', day, interval: n, anchor }, from, 4);
        expect(list).toHaveLength(4);
        for (const d of list) expect(Math.abs(monthIndex(d) - monthIndex(anchor)) % n).toBe(0);
        list.slice(1).forEach((d, i) => expect(monthIndex(d) - monthIndex(list[i]!)).toBe(n));
      }),
      { numRuns: 500 },
    );
  });
});
