// The days that cards and sessions are dated with, as this computer's clock has them.
export const DAY = 864e5; // in ms
export const dayOf = (date: Date): string => date.toLocaleDateString("sv"); // YYYY-MM-DD
export const today = (): string => dayOf(new Date());
export const noon = (day: string): Date => new Date(`${day}T12:00`); // far enough from midnight for a day to stay itself when clocks change
export const daysBetween = (from: string, to: string): number =>
  Math.round((noon(to).getTime() - noon(from).getTime()) / DAY);
export const daysBefore = (day: string, days: number): string =>
  dayOf(new Date(noon(day).getTime() - days * DAY));
// Written by hand, it can look like a day and not be one: 2026-13-45, or 2026-02-30, which would pass for March 2.
export const isDay = (text: string): boolean =>
  /^\d{4}-\d\d-\d\d$/.test(text) && dayOf(noon(text)) === text;
