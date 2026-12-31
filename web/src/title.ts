// What the tab of the browser shows: how many threads and sessions wait for the person, in which notebook, and its icon.
export const APP = "Loose threads";
export const titleOf = (name: string | null, waiting: number): string =>
  `${waiting ? `(${waiting}) ` : ""}${name ?? APP}`;
// A browser keeps the icon of a tab for days, whatever it is told, unless its address changes.
export const iconOf = (changed: number | null): string => `/icon.svg?${changed ?? "page"}`;
