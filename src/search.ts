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
  ].filter((text) => text.trim());

export const wordsIn = (query: string): string[] => plain(query).split(/\s+/).filter(Boolean);
export const holds = (text: string, words: string[]): boolean => {
  const all = plain(text);
  return words.every((word) => all.includes(word));
};

// How a text has a word: not at all, inside another one, at the start of one, or on its own. `text` is plain already.
type Fit = 0 | 1 | 2 | 3;
const isInWord = (letter: string): boolean => /[\p{L}\p{N}]/u.test(letter);
function fitOf(text: string, word: string): Fit {
  let best: Fit = 0;
  for (let at = text.indexOf(word); at >= 0 && best < 3; at = text.indexOf(word, at + 1)) {
    if (isInWord(text.charAt(at - 1))) best ||= 1;
    else best = isInWord(text.charAt(at + word.length)) ? 2 : 3;
  }
  return best;
}
// What each fit is worth, in the title and in the rest of a card: what starts a word of a title comes before what is only in
// the text, and what is inside a word comes last.
const IN_TITLE = [0, 1, 4, 5] as const,
  IN_TEXT = [0, 0, 2, 3] as const;

// The cards holding every word of the query, accents and case aside: those that have them best first, then the most recent.
// There is no excerpt when only the title has them.
export function search(cards: Card[], query: string): Found[] {
  const words = wordsIn(query),
    sum = (worth: (word: string) => number) => words.reduce((all, word) => all + worth(word), 0);
  return cards
    .flatMap((card) => {
      const texts = fields(card);
      if (!holds(texts.join("\n"), words)) return [];
      const title = plain(card.title),
        // A session often has the title of its thread.
        rest = texts
          .map((text) => ({ text, all: plain(text) }))
          .filter(({ all }) => all.trim() !== title.trim());
      // The one with the most words, then the one that has them best.
      const [best] = rest
        .map(({ text, all }) => ({
          text,
          worth: sum((word) => {
            const fit = fitOf(all, word);
            return fit && 3 + fit;
          }),
        }))
        .toSorted((a, b) => b.worth - a.worth);
      const excerpt = words.length ? (best?.worth ? best.text : "") : card.where,
        score = sum((word) =>
          Math.max(
            IN_TITLE[fitOf(title, word)],
            ...rest.map(({ all }) => IN_TEXT[fitOf(all, word)]),
          ),
        );
      return [{ card, words, excerpt: excerpt.trim(), score }];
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
