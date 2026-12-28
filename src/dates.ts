// The days that cards and sessions are dated with, as this computer's clock has them.
export const DAY = 864e5; // in ms
export const dayOf = (date: Date): string => date.toLocaleDateString("sv"); // YYYY-MM-DD
export const today = (): string => dayOf(new Date());
export const isDay = (text: string): boolean => /^\d{4}-\d\d-\d\d$/.test(text);
