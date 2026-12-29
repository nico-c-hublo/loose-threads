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
export function goTo(place: Place): void {
  location.hash = writePlace(place);
}
