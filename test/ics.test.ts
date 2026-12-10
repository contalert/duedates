import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createCalendar, occurrences, toICalendar } from '../src/index.js';

const timestamp = new Date('2026-12-01T12:00:00Z');

/** UTF-8 size of a line. */
const bytes = (line: string) => [...line].reduce((n, c) => n + (c.codePointAt(0)! < 0x80 ? 1 : c.codePointAt(0)! < 0x800 ? 2 : c.codePointAt(0)! < 0x10000 ? 3 : 4), 0);

/** Undoes line folding, so assertions can look at whole content lines. */
const unfold = (ics: string) => ics.replace(/\r\n /g, '').split('\r\n');

describe('toICalendar', () => {
  it('writes one all-day event per deadline', () => {
    const ics = toICalendar([{ date: '2026-12-21', title: 'VAT return' }], { name: 'Tax deadlines', timestamp });
    expect(ics).toBe(
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//duedates//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Tax deadlines',
        'BEGIN:VEVENT',
        `UID:${unfold(ics).find((l) => l.startsWith('UID:'))!.slice(4)}`,
        'DTSTAMP:20261201T120000Z',
        'DTSTART;VALUE=DATE:20261221',
        'DTEND;VALUE=DATE:20261222',
        'SUMMARY:VAT return',
        'TRANSP:TRANSPARENT',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
      ].join('\r\n'),
    );
  });

  it('ends an event on the last day of a year in the next year', () => {
    const lines = unfold(toICalendar([{ date: '2026-12-31', title: 'Year end' }], { timestamp }));
    expect(lines).toContain('DTEND;VALUE=DATE:20270101');
  });

  it('derives stable uids, and keeps the ones you pass', () => {
    const first = toICalendar([{ date: '2026-12-21', title: 'VAT' }], { timestamp });
    const again = toICalendar([{ date: '2026-12-21', title: 'VAT' }], { timestamp: new Date() });
    const uid = (ics: string) => unfold(ics).find((l) => l.startsWith('UID:'));
    expect(uid(first)).toBe(uid(again));
    expect(uid(first)).toMatch(/^UID:20261221-[0-9a-z]+@duedates$/);
    expect(uid(toICalendar([{ date: '2026-12-21', title: 'VAT', uid: 'invoice-42@example.com' }], { timestamp }))).toBe(
      'UID:invoice-42@example.com',
    );
  });

  it('escapes text and folds long lines at 75 bytes without splitting characters', () => {
    const title = 'Déclaration; TVA, trimestre \\ 4\nRappel — ' + 'é'.repeat(80);
    const ics = toICalendar([{ date: '2026-12-21', title, description: 'Line 1\nLine 2' }], { timestamp });
    for (const line of ics.split('\r\n')) expect(bytes(line)).toBeLessThanOrEqual(75);
    const lines = unfold(ics);
    expect(lines).toContain(`SUMMARY:Déclaration\\; TVA\\, trimestre \\\\ 4\\nRappel — ${'é'.repeat(80)}`);
    expect(lines).toContain('DESCRIPTION:Line 1\\nLine 2');
  });

  it('adds reminders at the chosen time of day', () => {
    const ics = toICalendar(
      [
        { date: '2026-12-21', title: 'Default reminders' },
        { date: '2026-12-22', title: 'Own reminders', reminders: [0] },
      ],
      { reminders: [1, 7, 1], reminderTime: '08:30', timestamp },
    );
    const triggers = unfold(ics).filter((l) => l.startsWith('TRIGGER'));
    // 7 and 1 days before at 08:30 (sorted, de-duplicated), then 08:30 on the day itself.
    expect(triggers).toEqual([
      'TRIGGER;RELATED=START:-P6DT15H30M',
      'TRIGGER;RELATED=START:-PT15H30M',
      'TRIGGER;RELATED=START:PT8H30M',
    ]);
  });

  it('writes a zero trigger for a reminder at midnight on the day', () => {
    const ics = toICalendar([{ date: '2026-12-21', title: 'Midnight', reminders: [0] }], {
      reminderTime: '00:00',
      timestamp,
    });
    expect(unfold(ics)).toContain('TRIGGER;RELATED=START:PT0S');
  });

  it('works with occurrences', () => {
    const calendar = createCalendar({ holidays: ['2026-12-25'] });
    const deadlines = occurrences({ type: 'dayOfMonth', day: 20, adjust: 'following' }, { from: '2026-12-01', count: 3, calendar });
    const ics = toICalendar(
      deadlines.map(({ due }) => ({ date: due, title: 'Invoice due', url: 'https://example.com/invoices' })),
      { timestamp },
    );
    expect(unfold(ics).filter((l) => l.startsWith('DTSTART'))).toEqual([
      'DTSTART;VALUE=DATE:20261221',
      'DTSTART;VALUE=DATE:20270120',
      'DTSTART;VALUE=DATE:20270222',
    ]);
    expect(unfold(ics)).toContain('URL:https://example.com/invoices');
  });

  it('rejects invalid input with a clear message', () => {
    expect(() => toICalendar([{ date: '2026-02-30', title: 'x' }])).toThrow(RangeError);
    expect(() => toICalendar([{ date: '2026-12-21', title: '  ' }])).toThrow(/title/);
    expect(() => toICalendar([{ date: '2026-12-21', title: 'x', reminders: [-1] }])).toThrow(/reminder/);
    expect(() => toICalendar([], { reminders: [1.5] })).toThrow(/reminder/);
    expect(() => toICalendar([], { reminderTime: '9am' })).toThrow(/time/);
    expect(() => toICalendar([], { timestamp: new Date('nope') })).toThrow(/timestamp/);
    expect(() => toICalendar([{ date: '2026-12-21', title: 'x', url: 'https://a.com/\nX' }])).toThrow(/url/);
  });

  it('always produces well-formed files', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ title: fc.string({ minLength: 1 }).filter((s) => s.trim() !== ''), day: fc.integer({ min: 0, max: 3000 }) }), {
          maxLength: 5,
        }),
        (items) => {
          const ics = toICalendar(
            items.map(({ title, day }) => ({ title, date: new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10) })),
            { timestamp },
          );
          expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
          const lines = ics.split('\r\n').slice(0, -1);
          for (const line of lines) {
            expect(bytes(line)).toBeLessThanOrEqual(75);
            expect(line).not.toMatch(/[\r\n]/);
          }
          expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(items.length);
        },
      ),
      { numRuns: 300 },
    );
  });
});
