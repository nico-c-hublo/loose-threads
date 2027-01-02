// What the person is told when the page itself changes, as the server has a newer one: that it is there, for them to take it at
// once if they want, then that they have it.
import { useSyncExternalStore } from "react";

let isThere = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
// Whether the phone has a newer page than the one that is open.
export const useNewer = (): boolean => useSyncExternalStore(subscribe, () => isThere);
export const isNewer = (): boolean => isThere;
export function sayNewer(): void {
  isThere = true;
  for (const listener of listeners) listener();
}

const KEPT = "loose-threads-phone-page";
// Whether this is another page than the last one that was open here, however that one was closed: `files` are those that it is
// made of, whose names say what is in them. It is said once, and never the first time.
export function hasChanged(files: string, kept: Pick<Storage, "getItem" | "setItem">): boolean {
  const last = kept.getItem(KEPT);
  if (last !== files) kept.setItem(KEPT, files);
  return last !== null && last !== files;
}
