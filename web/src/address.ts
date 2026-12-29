// The address of the page, which says what it shows: a reload, or the browser's Back button, brings it back.
import { useSyncExternalStore } from "react";
import { readPlace, writePlace } from "./place.ts";
import type { Place } from "./place.ts";

const subscribe = (listener: () => void): (() => void) => {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
};
export const usePlace = (): Place | null =>
  readPlace(useSyncExternalStore(subscribe, () => location.hash));
// Going through the tree with the arrows leaves one step for the Back button, not one for each thread.
const PASSING = 800; // ms
let last = 0;
export function goTo(place: Place): void {
  const isPassing = Date.now() - last < PASSING;
  last = Date.now();
  if (isPassing) location.replace(writePlace(place));
  else location.hash = writePlace(place);
}
