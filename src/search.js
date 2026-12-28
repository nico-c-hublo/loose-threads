import { plain } from "./store.js";

const fields = (t) => [t.title, t.where, t.asks, ...t.todo, ...t.known, t.question, t.blocked, ...t.done,
  ...t.notes.flatMap((n) => [n.title, ...n.lines]), ...t.sessions.map((s) => s.title), t.dir].filter((x) => x?.trim());

// Threads holding every word of the query, accents and case aside: title matches first, then the
// most recent. `excerpt` is the field that matches best, `words` what to highlight.
export function search(threads, query) {
  const words = plain(query).split(/\s+/).filter(Boolean), count = (x) => words.filter((w) => plain(x).includes(w)).length;
  return threads.flatMap((t) => {
    const fs = fields(t), all = plain(fs.join("\n"));
    if (!words.every((w) => all.includes(w))) return [];
    const excerpt = words.length ? fs.slice(1).toSorted((a, b) => count(b) - count(a))[0] : t.where;
    return [{ t, words, excerpt: excerpt?.trim() ?? "", score: count(t.title) }];
  }).sort((a, b) => b.score - a.score || b.t.date.localeCompare(a.t.date));
}
