// What the phone shows, as written in the address of its page.

// `project` is null for the threads that are in none.
export type Place =
  | { at: "resume" | "sessions" | "note" | "projects" | "search" }
  | { at: "project"; project: string | null }
  | { at: "card"; card: string };
// It opens on one of these, the one that was used last.
const HOMES = ["resume", "sessions", "projects"] as const;
export type Home = (typeof HOMES)[number];
export const isHome = (at: string | null): at is Home => HOMES.some((one) => one === at);

export function readPlace(hash: string, home: Home): Place {
  const [, at, given] =
    /^#(resume|sessions|note|projects|search|project|card)(?:=(.*))?$/.exec(hash) ?? [];
  let id: string | null;
  try {
    id = given ? decodeURIComponent(given) : null;
  } catch {
    id = null; // typed by hand
  }
  switch (at) {
    case "resume":
    case "sessions":
    case "note":
    case "projects":
    case "search":
      return { at };
    case "project":
      return { at, project: id };
    case "card":
      return id === null ? { at: home } : { at, card: id };
    case undefined:
    default:
      return { at: home };
  }
}
export function writePlace(place: Place): string {
  if (place.at === "project") return `#project=${encodeURIComponent(place.project ?? "")}`;
  return place.at === "card" ? `#card=${encodeURIComponent(place.card)}` : `#${place.at}`;
}
