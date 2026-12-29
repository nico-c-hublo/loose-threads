// What the page shows, as written in its address: what to go back to, every project, or the threads of one.
// `card` is the one that is shown beside the list, null when none was chosen. `project` is null for the threads
// that are in none.
export type Place =
  | { view: "resume"; card: string | null }
  | { view: "projects" }
  | { view: "project"; project: string | null; card: string | null };

function named(id: string | undefined): string | null {
  try {
    return id ? decodeURIComponent(id) : null;
  } catch {
    return null; // typed by hand
  }
}
export function readPlace(hash: string): Place {
  if (hash === "#projects") return { view: "projects" };
  const [, inProject, project, card] =
    /^#(project=([^&]*)(?:&|$))?(?:card=([^&]*))?$/.exec(hash) ?? [];
  return inProject === undefined
    ? { view: "resume", card: named(card) }
    : { view: "project", project: named(project), card: named(card) };
}
export function writePlace(place: Place): string {
  if (place.view === "projects") return "#projects";
  const project =
      place.view === "project" ? [`project=${encodeURIComponent(place.project ?? "")}`] : [],
    card = place.card === null ? [] : [`card=${encodeURIComponent(place.card)}`];
  return `#${[...project, ...card].join("&")}`;
}
