// The threads that have just started to wait for the person, or are complete: the one thing on the page that calls for
// their eyes.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { isCalling } from "./kind.ts";
import type { Kinds } from "./kind.ts";

// One that the page didn't know calls too: it may be new.
export const newlyYours = (before: Kinds, now: Kinds): string[] =>
  [...now].flatMap(([id, kind]) => (isCalling(kind) && before.get(id) !== kind ? [id] : []));

const SHOWN = 1500, // ms: longer than what it draws, so that a sign that comes later doesn't call again
  // When Claude ends a reply, the card has its former question until the mod has brought it up to date, two or three
  // seconds later. It may be settled.
  SETTLED = 4000;

const NONE: ReadonlySet<string> = new Set();
export function useCallsOf(kinds: Kinds): ReadonlySet<string> {
  const [calls, call] = useState(NONE),
    last = useRef(kinds);
  useEffect(() => {
    const before = last.current;
    last.current = kinds;
    const started = newlyYours(before, kinds),
      after = started.filter((id) => before.get(id) === "busy"),
      atOnce = started.filter((id) => !after.includes(id));
    const add = (ids: string[]): void => {
      if (ids.length) call((others) => new Set([...others, ...ids]));
    };
    add(atOnce);
    if (after.length)
      setTimeout(() => add(after.filter((id) => isCalling(last.current.get(id)))), SETTLED);
  }, [kinds]);
  useEffect(() => {
    if (!calls.size) return;
    const timer = setTimeout(() => call(NONE), SHOWN);
    return () => clearTimeout(timer);
  }, [calls]);
  return calls;
}

export const Calls = createContext(NONE);
export const useCalls = (): ReadonlySet<string> => useContext(Calls);
