// What the server says of the notebook, and what the page asks of it.
import { useSyncExternalStore } from "react";
import { isNews, isReply } from "../../src/snapshot.ts";
import type { News, Reply } from "../../src/snapshot.ts";

// `news` is the last that was told, null before the first. `lost` when the server no longer answers.
type Connection = { news: News | null; lost: boolean };
let connection: Connection = { news: null, lost: false };
const listeners = new Set<() => void>();
function change(next: Connection): void {
  connection = next;
  for (const listener of listeners) listener();
}

export function connect(): void {
  const events = new EventSource("/api/events"); // it tries again by itself
  events.addEventListener("message", ({ data }) => {
    // The server that is back may be a newer one, with a page of its own.
    if (connection.lost) return location.reload();
    const news: unknown = JSON.parse(String(data));
    if (isNews(news)) change({ news, lost: false });
  });
  events.addEventListener("error", () => change({ ...connection, lost: true }));
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useConnection = (): Connection => useSyncExternalStore(subscribe, () => connection);

// null when the server doesn't answer.
async function ask(path: string, what: object): Promise<Reply | null> {
  try {
    const answer = await fetch(path, { method: "POST", body: JSON.stringify(what) }),
      reply: unknown = await answer.json();
    return isReply(reply) ? reply : null;
  } catch {
    return null; // the server has stopped
  }
}
// Goes to a session in Rex, or opens it there.
export const showSession = (card: string, session: string): Promise<Reply | null> =>
  ask("/api/show", { card, session });
// Puts a project before another, or last.
export const placeProject = (project: string, before: string | null): Promise<Reply | null> =>
  ask("/api/order", { project, before });
