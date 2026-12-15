import { addDays, parseDate, type DateString } from './date.js';
import { parseTime, type TimeString } from './hours.js';

/** One all-day deadline in a calendar file. */
export interface DeadlineEvent {
  /** The day the deadline falls on. */
  date: DateString;
  /** Shown as the event title, e.g. `"VAT return"`. */
  title: string;
  /** Optional longer text. */
  description?: string;
  /** Optional link, e.g. to the deadline in your own system. */
  url?: string;
  /**
   * A stable, unique id. Calendar apps use it to update an event instead of duplicating it
   * when the same file is imported again. Defaults to an id derived from `date` and `title`.
   */
  uid?: string;
  /** Reminders, in calendar days before `date`. `0` reminds on the day itself. Overrides the file-wide default. */
  reminders?: readonly number[];
}

export interface ICalendarOptions {
  /** Calendar name shown by apps that support it (Google Calendar, Apple Calendar, Outlook). */
  name?: string;
  /** Reminders for every event, in calendar days before the deadline. Defaults to none. */
  reminders?: readonly number[];
  /** Time of day the reminders go off, in the reader's local time. Defaults to `'09:00'`. */
  reminderTime?: TimeString;
  /** Identifies the program that made the file. Defaults to `-//duedates//EN`. */
  productId?: string;
  /** Creation time written into each event. Defaults to now; pass a fixed `Date` for reproducible output. */
  timestamp?: Date;
}

const MAX_LINE_BYTES = 75;

/** Size of a string in UTF-8 bytes (no TextEncoder needed, so it runs on any ES2022 runtime). */
function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/**
 * An iCalendar (`.ics`, RFC 5545) file with one all-day event per deadline, ready to import
 * into Google Calendar, Apple Calendar or Outlook, or to serve as a calendar subscription.
 * Lines end with CRLF, as the standard requires.
 *
 * @example
 * ```ts
 * const deadlines = occurrences({ type: 'dayOfMonth', day: 20 }, { from: '2027-01-01', count: 12 });
 *
 * const file = toICalendar(
 *   deadlines.map(({ due }) => ({ date: due, title: 'Invoices due' })),
 *   { name: 'Billing', reminders: [3, 1] },
 * );
 * ```
 *
 * @category Calendar files
 */
export function toICalendar(events: Iterable<DeadlineEvent>, options: ICalendarOptions = {}): string {
  const reminderMinute = parseTime(options.reminderTime ?? '09:00', false);
  const defaultReminders = validateReminders(options.reminders ?? []);
  const stamp = formatTimestamp(options.timestamp ?? new Date());

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${escapeText(options.productId ?? '-//duedates//EN')}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  if (options.name !== undefined) lines.push(`X-WR-CALNAME:${escapeText(options.name)}`);

  for (const event of events) {
    const { year, month, day } = parseDate(event.date);
    if (typeof event.title !== 'string' || event.title.trim() === '') {
      throw new RangeError(`Invalid event on ${event.date}: \`title\` must be a non-empty string`);
    }
    const start = `${String(year).padStart(4, '0')}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}`;
    const end = addDays(event.date, 1).replaceAll('-', '');

    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(event.uid ?? `${start}-${hash(event.title)}@duedates`)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeText(event.title)}`,
      'TRANSP:TRANSPARENT',
    );
    if (event.description !== undefined) lines.push(`DESCRIPTION:${escapeText(event.description)}`);
    if (event.url !== undefined) {
      if (/[\s"]/.test(event.url)) throw new RangeError(`Invalid url ${JSON.stringify(event.url)}: spaces and line breaks are not allowed`);
      lines.push(`URL:${event.url}`);
    }

    const reminders = event.reminders === undefined ? defaultReminders : validateReminders(event.reminders);
    for (const daysBefore of [...new Set(reminders)].sort((a, b) => b - a)) {
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(event.title)}`,
        `TRIGGER;RELATED=START:${formatTrigger(reminderMinute - daysBefore * 1440)}`,
        'END:VALARM',
      );
    }
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

function validateReminders(reminders: readonly number[]): readonly number[] {
  for (const daysBefore of reminders) {
    if (!Number.isInteger(daysBefore) || daysBefore < 0) {
      throw new RangeError(`Invalid reminder ${daysBefore}: expected a non-negative whole number of days`);
    }
  }
  return reminders;
}

/** Escapes TEXT values (RFC 5545, section 3.3.11). */
function escapeText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/** A signed duration in minutes as an iCalendar DURATION, e.g. `-P1DT15H` or `PT9H`. */
function formatTrigger(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  let rest = Math.abs(minutes);
  const days = Math.floor(rest / 1440);
  rest -= days * 1440;
  const hours = Math.floor(rest / 60);
  const mins = rest % 60;
  let time = '';
  if (hours) time += `${hours}H`;
  if (mins) time += `${mins}M`;
  if (!days && !time) return 'PT0S';
  return `${sign}P${days ? `${days}D` : ''}${time ? `T${time}` : ''}`;
}

function formatTimestamp(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid timestamp: expected a valid Date');
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Folds a content line at 75 bytes without splitting a character (RFC 5545, section 3.1). */
function fold(line: string): string {
  if (utf8Length(line) <= MAX_LINE_BYTES) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const size = utf8Length(char);
    // Continuation lines start with a space, which counts toward their 75 bytes.
    const limit = parts.length === 0 ? MAX_LINE_BYTES : MAX_LINE_BYTES - 1;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

function hash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
