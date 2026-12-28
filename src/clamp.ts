// The closest to `value` from 0 to `max`, and 0 when there is no room at all.
export const clamp = (value: number, max: number): number => Math.max(0, Math.min(value, max));
