// What the page shows, as written in its address.
// A card, or a project when no card is chosen: its id, null for the threads that are in none.
export type Place = { card: string } | { project: string | null };

export function readPlace(hash: string): Place | null {
  const [, kind, id = ""] = /^#(card|project)=(.*)$/.exec(hash) ?? [];
  if (!kind) return null;
  let name: string;
  try {
    name = decodeURIComponent(id);
  } catch {
    return null; // typed by hand
  }
  return kind === "card" ? { card: name } : { project: name || null };
}
export const writePlace = (place: Place): string =>
  "card" in place
    ? `#card=${encodeURIComponent(place.card)}`
    : `#project=${encodeURIComponent(place.project ?? "")}`;
