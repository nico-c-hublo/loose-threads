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
    ...card.steps.flatMap(({ name, detail, tasks }) => [name, detail, ...tasks.todo]),
    ...card.todo,
    ...card.known,
    card.question,
    card.blocked,
    ...card.steps.flatMap(({ tasks }) => [...tasks.done, ...tasks.aside]),
    ...card.done,
    ...card.stepsAside.flatMap(({ name, tasks }) => [name, ...tasks.todo]),
    ...card.aside,
    ...card.notes.flatMap((note) => [note.title, ...note.lines]),
    ...card.sessions.map((session) => session.title),
    card.dir ?? "",
  ].filter((text) => text.trim());

export const wordsIn = (query: string): string[] => plain(query).split(/\s+/).filter(Boolean);
export const holds = (text: string, words: string[]): boolean => {
  const all = plain(text);
  return words.every((word) => all.includes(word));
};

// The cards holding every word of the query, accents and case aside: title matches first, then the most recent.
export function search(cards: Card[], query: string): Found[] {
  const words = wordsIn(query),
    count = (text: string) => words.filter((word) => plain(text).includes(word)).length;
  return cards
    .flatMap((card) => {
      const texts = fields(card);
      if (!holds(texts.join("\n"), words)) return [];
      const excerpt = words.length
        ? texts.slice(1).toSorted((a, b) => count(b) - count(a))[0]
        : card.where;
      return [{ card, words, excerpt: excerpt?.trim() ?? "", score: count(card.title) }];
    })
    .sort((a, b) => b.score - a.score || b.card.date.localeCompare(a.card.date));
}

// The text, cut where one of the words starts or ends, to make them stand out.
export function markedIn(text: string, words: string[]): { text: string; marked: boolean }[] {
  const letters = Array.from(text),
    searched = plain(text),
    marked = letters.map(() => false),
    parts: { text: string; marked: boolean }[] = [];
  for (const word of words)
    for (let i = searched.indexOf(word); i >= 0; i = searched.indexOf(word, i + 1))
      marked.fill(true, i, i + word.length);
  for (let from = 0, to = 0; from < letters.length; from = to) {
    while (to < letters.length && marked[to] === marked[from]) to++;
    parts.push({ text: letters.slice(from, to).join(""), marked: marked[from] === true });
  }
  return parts;
}
