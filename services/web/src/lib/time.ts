// The API sends naive UTC timestamps (MySQL DATETIME). Mark them as UTC so the
// browser shows them in the reader's local time.
export function parseApiDate(value: string): Date {
  return new Date(/Z|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
}

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Whole calendar days between `date` and `now`, in the reader's timezone. */
export function daysAgo(date: Date, now = new Date()): number {
  return Math.round((startOfDay(now).getTime() - startOfDay(date).getTime()) / DAY);
}

export const GROUPS = ['Today', 'Yesterday', 'This week', 'This month', 'Earlier'] as const;
export type Group = (typeof GROUPS)[number];

export function groupFor(date: Date, now = new Date()): Group {
  const days = daysAgo(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days <= 7) return 'This week';
  if (days <= 30) return 'This month';
  return 'Earlier';
}

/** Group items by date bucket, keeping only non-empty groups, in order. */
export function groupByDate<T>(items: T[], getDate: (item: T) => Date, now = new Date()) {
  const buckets = new Map<Group, T[]>();
  for (const item of items) {
    const g = groupFor(getDate(item), now);
    buckets.set(g, [...(buckets.get(g) ?? []), item]);
  }
  return GROUPS.filter((g) => buckets.has(g)).map((label) => ({ label, items: buckets.get(label)! }));
}

/** "Just now", "12m ago", "3h ago", "Yesterday", "Thu", "12 Oct", "12 Oct 2025". */
export function relativeTime(date: Date, now = new Date()): string {
  const diff = now.getTime() - date.getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  const days = daysAgo(date, now);
  if (days === 0) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: 'short' });
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export function longDate(date: Date): string {
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Reading time at ~200 words per minute, at least 1 minute. */
export function readingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
