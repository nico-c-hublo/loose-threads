// What the phone shows, as written in the address of its page.

// `project` is null for the threads that are in none.
export type Place =
  | { at: "resume" | "note" | "projects" | "search" }
  | { at: "project"; project: string | null }
  | { at: "card"; card: string };
// It opens on one of these two, the one that was used last.
export type Home = "resume" | "projects";

export function readPlace(hash: string, home: Home): Place {
  const [, at, given] = /^#(resume|note|projects|search|project|card)(?:=(.*))?$/.exec(hash) ?? [];
  let id: string | null;
  try {
    id = given ? decodeURIComponent(given) : null;
  } catch {
    id = null; // typed by hand
  }
  switch (at) {
    case "resume":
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
