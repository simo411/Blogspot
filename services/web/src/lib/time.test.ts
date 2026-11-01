import { describe, expect, it } from 'vitest';
import { groupByDate, groupFor, parseApiDate, readingMinutes, relativeTime, wordCount } from './time';

const now = new Date(2026, 10, 1, 18, 0); // Sun 1 Nov 2026, 18:00 local
const ago = (days: number, hours = 0) => new Date(now.getTime() - days * 86_400_000 - hours * 3_600_000);

describe('parseApiDate', () => {
  it('treats naive API timestamps as UTC', () => {
    expect(parseApiDate('2026-11-01T08:30:00').toISOString()).toBe('2026-11-01T08:30:00.000Z');
  });
  it('keeps explicit offsets', () => {
    expect(parseApiDate('2026-11-01T08:30:00+05:30').toISOString()).toBe('2026-11-01T03:00:00.000Z');
  });
});

describe('groupFor', () => {
  it.each([
    [ago(0, 2), 'Today'],
    [ago(1), 'Yesterday'],
    [ago(5), 'This week'],
    [ago(20), 'This month'],
    [ago(90), 'Earlier'],
  ])('%s → %s', (date, label) => {
    expect(groupFor(date, now)).toBe(label);
  });
});

describe('groupByDate', () => {
  it('keeps group order and skips empty groups', () => {
    const groups = groupByDate([ago(40), ago(0, 1), ago(0, 3), ago(3)], (d) => d, now);
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ['Today', 2],
      ['This week', 1],
      ['Earlier', 1],
    ]);
  });
});

describe('relativeTime', () => {
  it('reads naturally', () => {
    expect(relativeTime(new Date(now.getTime() - 20_000), now)).toBe('Just now');
    expect(relativeTime(new Date(now.getTime() - 5 * 60_000), now)).toBe('5m ago');
    expect(relativeTime(ago(0, 3), now)).toBe('3h ago');
    expect(relativeTime(ago(1), now)).toBe('Yesterday');
  });
});

describe('reading time', () => {
  it('is at least one minute and ~200 wpm', () => {
    expect(readingMinutes('')).toBe(1);
    expect(readingMinutes('word '.repeat(450))).toBe(3);
    expect(wordCount('  two   words \n')).toBe(2);
  });
});
