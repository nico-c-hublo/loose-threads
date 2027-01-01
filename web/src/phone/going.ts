// How the person goes from one place to another on the phone: going back, with a gesture or a button, is the browser's.
import { useSyncExternalStore } from "react";
import { readPlace, writePlace } from "./place.ts";
import type { Home, Place } from "./place.ts";

const KEPT = "loose-threads-phone-home";
const homeKept = (): Home => (localStorage.getItem(KEPT) === "projects" ? "projects" : "resume");

const listeners = new Set<() => void>(),
  gone: string[] = []; // where the person was before, since the page opened
const tell = (): void => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const hashNow = (): string => location.hash || writePlace({ at: homeKept() });
export const usePlace = (): Place => readPlace(useSyncExternalStore(subscribe, hashNow), "resume");

// At once, without waiting for the browser to say so: a field can then be reached in the same gesture, without which a
// phone doesn't open its keyboard.
// `isInstead` when there is nothing to go back to where the person is.
export function goTo(place: Place, isInstead = false): void {
  const from = hashNow(),
    to = writePlace(place);
  if (place.at === "resume" || place.at === "projects") localStorage.setItem(KEPT, place.at);
  if (to === from) return;
  tops.delete(to);
  if (isInstead) history.replaceState(null, "", to);
  else {
    gone.push(from);
    history.pushState(null, "", to);
  }
  tell();
}
// To where the person comes from or, when the page opened here, to where it usually does.
export function goBack(): void {
  if (gone.length) history.back();
  else goTo({ at: homeKept() });
}
export function followBack(): void {
  addEventListener("popstate", () => {
    if (gone.at(-1) === hashNow()) gone.pop();
    tell();
  });
}

// How far each place was scrolled, for the person to find it as they left it.
const tops = new Map<string, number>();
export const keepTop = (top: number): void => void tops.set(hashNow(), top);
export const topHere = (): number => tops.get(hashNow()) ?? 0;
