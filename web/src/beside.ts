// What shows beside the list.
import type { Place } from "./place.ts";

export type Beside = "thread" | "proposal" | "days" | "empty";
type Shown = {
  view: Place["view"];
  hasThreads: boolean; // in the whole notebook
  isSearching: boolean;
  isReviewing: boolean;
  isInProject: boolean; // false when the project of the address is gone
};

export function besideOf(shown: Shown): Beside {
  if (shown.isSearching) return "thread";
  if (shown.isReviewing) return "proposal";
  if (!shown.hasThreads) return "empty"; // wherever the person is: there is nothing to choose there
  return shown.isInProject || shown.view === "resume" || shown.view === "review"
    ? "thread"
    : "days";
}
