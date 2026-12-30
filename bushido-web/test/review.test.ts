import { describe, expect, it } from 'vitest';
import { fromYmd } from '../src/core/dates';
import { byTurn, calendarLink, checked, dueOf, planReview, type Review, undo } from '../src/core/review';

const wed = fromYmd(2026, 12, 30);
const review = (weekday: number, covers: number): Review => ({ weekday, covers, at: null });

describe('weekly check', () => {
  it('starts with the coming chosen day, today included', () => {
    expect(dueOf(planReview(null, 2, wed))).toBe(wed);
    expect(dueOf(planReview(null, 1, wed))).toBe(wed + 6);
    expect(dueOf(planReview(null, 6, wed))).toBe(wed + 4);
  });
  it('stays overdue from the first missed day until checked', () => {
    const r = review(0, wed - 16);
    expect(dueOf(r)).toBe(wed - 9);
    expect(dueOf(checked(r, wed))).toBe(wed + 5);
  });
  it('an early check settles the coming one, on the day the next week', () => {
    expect(dueOf(checked(review(4, wed - 1), wed))).toBe(wed + 9);
    expect(dueOf(checked(review(2, wed - 1), wed))).toBe(wed + 7);
  });
  it('can be taken back, and a new day after a check does not ask again today', () => {
    const r = review(0, wed - 9), c = checked(r, wed);
    expect(dueOf(undo(c))).toBe(dueOf(r));
    expect(dueOf(planReview(c, 2, wed))).toBe(wed + 7);
  });
  it('orders by turn, without a day last', () => {
    const [late, now] = [review(0, wed - 9), review(2, wed - 1)];
    expect([null, now, late, null].sort(byTurn)).toEqual([late, now, null, null]);
  });
  it('makes a weekly calendar event, never starting in the past', () => {
    const q = new URL(calendarLink('Eva & Jan', review(4, wed - 9), wed, 'Europe/Prague')).searchParams;
    expect(q.get('dates')).toBe('20270101T090000/20270101T093000');
    expect(q.get('recur')).toBe('RRULE:FREQ=WEEKLY');
    expect(q.get('text')).toBe('Kontrola: Eva & Jan');
  });
});
