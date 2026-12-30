import { type Day, toYmd, weekday } from './dates';

/** The coach's weekly check of one client. */
export interface Review {
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
  /** Everything up to this day is settled; the next check is the first chosen weekday after it. */
  covers: Day;
  /** When the coach last checked, and what `covers` was before, to take it back. */
  at: Day | null;
  before?: Day;
}

export const dueOf = (r: Review): Day => r.covers + 1 + ((r.weekday - weekday(r.covers + 1) + 7) % 7);

/** A new day starts clean: nothing before today becomes overdue. */
export const planReview = (r: Review | null, day: number, today: Day): Review =>
  ({ weekday: day, covers: r?.at === today ? today : today - 1, at: r?.at ?? null });

/** Checking early settles the coming check, checking late settles everything missed. */
export const checked = (r: Review, today: Day): Review => ({ ...r, covers: Math.max(dueOf(r), today), at: today, before: r.covers });
export const canUndo = (r: Review, today: Day) => r.at === today && r.before !== undefined;
export const undo = (r: Review): Review => ({ weekday: r.weekday, covers: r.before!, at: null });

/** Whose turn it is: longest overdue first, clients without a day last. */
export const byTurn = (a: Review | null, b: Review | null) => (a ? dueOf(a) : Infinity) === (b ? dueOf(b) : Infinity) ? 0 : (a ? dueOf(a) : Infinity) - (b ? dueOf(b) : Infinity);

/** A prefilled weekly event; the coach saves it, and their calendar does the reminding. */
export function calendarLink(name: string, r: Review, today: Day, zone = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const { y, m, d } = toYmd(Math.max(dueOf(r), today + ((r.weekday - weekday(today) + 7) % 7)));
  const date = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: `Kontrola: ${name}`, dates: `${date}T090000/${date}T093000`, recur: 'RRULE:FREQ=WEEKLY', ctz: zone,
  })}`;
}
