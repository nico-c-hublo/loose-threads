// The choices about the page that this browser keeps: what is folded, how dense it is.
import { useState } from "react";

// `read` makes a choice out of what was kept, null when nothing was.
export function useKept<T extends string>(
  name: string,
  read: (kept: string | null) => T,
): [T, (next: T) => void] {
  const [choice, setChoice] = useState(() => read(localStorage.getItem(name)));
  const keep = (next: T): void => {
    localStorage.setItem(name, next);
    setChoice(next);
  };
  return [choice, keep];
}
