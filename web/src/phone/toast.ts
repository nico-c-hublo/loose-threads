// What is said for a few seconds, over the page of the phone: what has just been done, and how to go back on it.
import { useSyncExternalStore } from "react";
import type { Type } from "../../../src/card.ts";

const SHOWN = 6000; // ms

export type Sign =
  | Type
  | "exploration"
  | "done"
  | "unsent"
  | "paused"
  | "folder"
  | "card"
  | "moved"
  | "priority"
  | "sketch"
  | "newer"
  | "offline"
  | "expired"
  | "bad";
export type Said = { sign: Sign; text: string; undo?: () => void };
let said: Said | null = null,
  timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export function say(next: Said | null): void {
  clearTimeout(timer);
  said = next;
  if (next) timer = setTimeout(() => say(null), SHOWN);
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useSaid = (): Said | null => useSyncExternalStore(subscribe, () => said);
