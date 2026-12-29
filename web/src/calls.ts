// The threads that have just started to wait for the person: the one thing on the page that calls for their eyes.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Kinds } from "./kind.ts";

// One that the page didn't know calls too: it may be new.
export const startedToWait = (before: Kinds, now: Kinds): string[] =>
  [...now].flatMap(([id, kind]) =>
    kind === "waiting" && before.get(id) !== "waiting" ? [id] : [],
  );

const SHOWN = 1000, // ms: longer than what it draws, so that a sign that comes later doesn't call again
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
    const started = startedToWait(before, kinds),
      after = started.filter((id) => before.get(id) === "busy"),
      atOnce = started.filter((id) => !after.includes(id));
    const add = (ids: string[]): void => {
      if (ids.length) call((others) => new Set([...others, ...ids]));
    };
    add(atOnce);
    if (after.length)
      setTimeout(() => add(after.filter((id) => last.current.get(id) === "waiting")), SETTLED);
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
