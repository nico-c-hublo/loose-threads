// What the page shows, as written in its address: every project, which it opens on, the threads of one, or what to
// go back to, where a session that waits for the person to say where it goes can be chosen too.
// `card` is the one that is shown beside the list, null when none was chosen. `project` is null for the threads
// that are in none.
export type Place =
  | { view: "resume"; card: string | null }
  | { view: "review"; session: string }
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
  const session = named(/^#review=([^&]+)$/.exec(hash)?.[1]);
  if (session !== null) return { view: "review", session };
  const [, view, project, card] = /^#(resume|project=([^&]*))(?:&card=([^&]*))?$/.exec(hash) ?? [];
  if (view === undefined) return { view: "projects" };
  return view === "resume"
    ? { view, card: named(card) }
    : { view: "project", project: named(project), card: named(card) };
}
export function writePlace(place: Place): string {
  if (place.view === "projects") return "#projects";
  if (place.view === "review") return `#review=${encodeURIComponent(place.session)}`;
  const list =
      place.view === "resume" ? "resume" : `project=${encodeURIComponent(place.project ?? "")}`,
    card = place.card === null ? "" : `&card=${encodeURIComponent(place.card)}`;
  return `#${list}${card}`;
}
