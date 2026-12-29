// Finding a thread again from a word or two of what its card says.
import type { Card } from "./card.ts";
import { plain } from "./plain.ts";

// `excerpt` is the field that matches best, `words` what to highlight.
export type Found = { card: Card; words: string[]; excerpt: string; score: number };

const fields = (card: Card): string[] =>
  [
    card.title,
    card.where,
    card.asks,
    ...card.todo,
    ...card.known,
    card.question,
    card.blocked,
    ...card.done,
    ...card.notes.flatMap((note) => [note.title, ...note.lines]),
    ...card.sessions.map((session) => session.title),
    card.dir ?? "",
  ].filter((text) => text.trim());

// The cards holding every word of the query, accents and case aside: title matches first, then the most recent.
export function search(cards: Card[], query: string): Found[] {
  const words = plain(query).split(/\s+/).filter(Boolean),
    count = (text: string) => words.filter((word) => plain(text).includes(word)).length;
  return cards
    .flatMap((card) => {
      const texts = fields(card),
        all = plain(texts.join("\n"));
      if (!words.every((word) => all.includes(word))) return [];
      const excerpt = words.length
        ? texts.slice(1).toSorted((a, b) => count(b) - count(a))[0]
        : card.where;
      return [{ card, words, excerpt: excerpt?.trim() ?? "", score: count(card.title) }];
    })
    .sort((a, b) => b.score - a.score || b.card.date.localeCompare(a.card.date));
}
