/**
 * A 24-hour time typed into two fields: the hour first (one or two digits),
 * the key "Minuten" moves on, then both minute digits. A digit stays in the
 * field it was typed into.
 */
export interface TimeEntry {
  hour: string;
  minute: string;
  field: 'hour' | 'minute';
}

export function emptyEntry(): TimeEntry {
  return { hour: '', minute: '', field: 'hour' };
}

/** The entry with the digit in the active field, or null if no time has it there (hour 30, minute 75, a third digit). */
export function typeDigit(e: TimeEntry, d: number): TimeEntry | null {
  const text = e[e.field] + String(d);
  if (text.length > 2) return null;
  if (e.field === 'hour') return Number(text) > 23 ? null : { ...e, hour: text };
  return Number(text.padEnd(2, '0')) > 59 ? null : { ...e, minute: text };
}

/** On to the minutes, or null as long as there is no hour. */
export function toMinutes(e: TimeEntry): TimeEntry | null {
  return e.hour === '' ? null : { ...e, field: 'minute' };
}

export function toField(e: TimeEntry, field: TimeEntry['field']): TimeEntry {
  return { ...e, field };
}

/** Deletes the last digit of the active field; from empty minutes it goes back to the hour. */
export function backspace(e: TimeEntry): TimeEntry {
  if (e.field === 'hour') return { ...e, hour: e.hour.slice(0, -1) };
  return e.minute === '' ? toField(e, 'hour') : { ...e, minute: e.minute.slice(0, -1) };
}

/** The hour and both minute digits are there. */
export function complete(e: TimeEntry): boolean {
  return e.hour !== '' && e.minute.length === 2;
}
