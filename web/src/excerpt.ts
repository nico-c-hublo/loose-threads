// The part of a long text to show around the first of the words that were searched for.
import { markedIn } from "../../src/search.ts";

const BEFORE = 60,
  LONGEST = 220; // letters

export function excerptOf(text: string, words: string[]): ReturnType<typeof markedIn> {
  const line = text.replace(/\s+/g, " ").trim(),
    [start] = markedIn(line, words),
    at = start && !start.marked && start.text.length < line.length ? start.text.length : 0;
  // From the start of a word, unless there is no space to cut at.
  const from = at > BEFORE ? line.indexOf(" ", at - BEFORE) + 1 : 0,
    cut = line.slice(from <= at ? from : at, from + LONGEST);
  return markedIn(`${from > 0 ? "…" : ""}${cut}${from + LONGEST < line.length ? "…" : ""}`, words);
}
