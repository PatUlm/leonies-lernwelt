import { describe, expect, it } from 'vitest';
import { backspace, complete, emptyEntry, toField, toMinutes, typeDigit, type TimeEntry } from '../../src/modules/clock2/entry';
import { dragHour, dragMinute, handAngles, handAt } from '../../src/modules/clock2/face';

function type(entry: TimeEntry, digits: string): TimeEntry {
  return [...digits].reduce((e, d) => typeDigit(e, Number(d)) ?? e, entry);
}

describe('typing a time', () => {
  it('keeps every digit in its field: the hour, then "Minuten", then two minute digits', () => {
    let e = type(emptyEntry(), '8');
    expect(e).toEqual({ hour: '8', minute: '', field: 'hour' });
    expect(complete(e)).toBe(false);
    e = type(toMinutes(e)!, '15');
    expect(e).toEqual({ hour: '8', minute: '15', field: 'minute' });
    expect(complete(e)).toBe(true);
  });

  it('takes the hour with or without a leading zero', () => {
    expect(type(emptyEntry(), '08').hour).toBe('08');
    expect(type(emptyEntry(), '0').hour).toBe('0');
    expect(type(emptyEntry(), '23').hour).toBe('23');
  });

  it('refuses a digit no time has there', () => {
    expect(typeDigit(type(emptyEntry(), '3'), 0)).toBeNull();
    expect(typeDigit(type(emptyEntry(), '2'), 4)).toBeNull();
    expect(typeDigit(type(emptyEntry(), '12'), 3)).toBeNull();
    const minutes = toMinutes(type(emptyEntry(), '8'))!;
    expect(typeDigit(minutes, 6)).toBeNull();
    expect(typeDigit(type(minutes, '59'), 1)).toBeNull();
    expect(type(minutes, '59').minute).toBe('59');
  });

  it('does not go on to the minutes without an hour, and needs both minute digits', () => {
    expect(toMinutes(emptyEntry())).toBeNull();
    expect(complete(type(toMinutes(type(emptyEntry(), '8'))!, '5'))).toBe(false);
  });

  it('deletes digit by digit and goes back to the hour from empty minutes', () => {
    let e = type(toMinutes(type(emptyEntry(), '12'))!, '4');
    e = backspace(e);
    expect(e).toEqual({ hour: '12', minute: '', field: 'minute' });
    e = backspace(e);
    expect(e.field).toBe('hour');
    expect(backspace(e).hour).toBe('1');
    expect(toField(e, 'minute').field).toBe('minute');
  });
});

describe('the hands', () => {
  it('lets the hour hand move on with the minutes', () => {
    expect(handAngles(0)).toEqual({ hour: 0, minute: 0 });
    expect(handAngles(8 * 60 + 30)).toEqual({ hour: 255, minute: 180 });
    expect(handAngles(11 * 60 + 59).hour).toBeCloseTo(359.5);
  });

  it('gives a finger the hand whose grip is nearest', () => {
    // 3:00: the hour grip to the right, the minute grip at the top.
    expect(handAt(46, 0, 3 * 60)).toBe('hour');
    expect(handAt(0, -78, 3 * 60)).toBe('minute');
    expect(handAt(-60, 60, 3 * 60)).toBeNull();
  });

  it('tells the hands apart at 12:00 where they lie on each other: inside the hour, outside the minutes', () => {
    expect(handAt(0, -46, 0)).toBe('hour');
    expect(handAt(4, -52, 0)).toBe('hour');
    expect(handAt(0, -78, 0)).toBe('minute');
    expect(handAt(-4, -70, 0)).toBe('minute');
  });

  it('drags the hour hand by whole hours and keeps the minutes', () => {
    expect(dragHour(90, 8 * 60 + 20)).toBe(3 * 60 + 20);
    // At 20 past, the hand of hour 3 stands at 100°.
    expect(dragHour(100, 8 * 60 + 20)).toBe(3 * 60 + 20);
    expect(dragHour(2, 5 * 60)).toBe(0);
    expect(dragHour(358, 5 * 60)).toBe(0);
  });

  it('drags the minute hand over the 12 into the next or the last hour', () => {
    // 8:55 on to 9:05.
    let moved = dragMinute(8 * 60 + 55, 30, 5);
    expect(moved.dial).toBe(9 * 60 + 5);
    // And back to 8:50.
    moved = dragMinute(moved.total, 300, 5);
    expect(moved.dial).toBe(8 * 60 + 50);
    // 12:05 back over the 12 to 11:55.
    expect(dragMinute(5, 330, 5).dial).toBe(11 * 60 + 55);
    // 11:55 on over the 12 to 12:05.
    expect(dragMinute(11 * 60 + 55, 30, 5).dial).toBe(5);
  });

  it('snaps to the step: single minutes or the five-minute grid', () => {
    // 43° is a little past minute 7.
    expect(dragMinute(3 * 60, 43, 1).dial).toBe(3 * 60 + 7);
    expect(dragMinute(3 * 60, 43, 5).dial).toBe(3 * 60 + 5);
    expect(dragMinute(3 * 60, 46, 5).dial).toBe(3 * 60 + 10);
  });
});
