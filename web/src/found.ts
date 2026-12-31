// Which thread shows beside what a search finds.
import type { Found } from "../../src/search.ts";

type Those = Pick<Found, "card">[];
// The one that the person chose there. null until they do: the first one shows then, as it matches best, even if the one
// that was on show before the search is found too.
export const askedIn = (found: Those, chosen: string | null, isPicked: boolean): string | null =>
  isPicked && found.some(({ card }) => card.id === chosen) ? chosen : null;
// The one that an arrow goes to, null at either end.
export function nextIn(found: Those, shown: string | null, by: number): string | null {
  const at = found.findIndex(({ card }) => card.id === shown);
  return found[at < 0 ? 0 : at + by]?.card.id ?? null;
}
