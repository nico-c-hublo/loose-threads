// What a name stands for, as the person or Claude gives it: a card, a project, a step or a task.
import { plain } from "./plain.ts";

// Those that have this name, or else those of which it is a part: one when it is clear, none when nothing is called so.
// The first text of each is the one that it goes by.
export function namedIn<One>(all: One[], name: string, textsOf: (one: One) => string[]): One[] {
  const wanted = plain(name).trim();
  if (!wanted) return [];
  const says = (isIt: (text: string) => boolean) => (one: One) =>
    textsOf(one).some((text) => isIt(plain(text)));
  const goesBy = (one: One): boolean => plain(textsOf(one)[0] ?? "") === wanted;
  for (const isIt of [
    goesBy,
    says((text) => text === wanted),
    says((text) => text.includes(wanted)),
  ]) {
    const found = all.filter(isIt);
    if (found.length) return found;
  }
  return [];
}
