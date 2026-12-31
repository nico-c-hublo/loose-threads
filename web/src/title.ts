// What the tab of the browser says: how many threads and sessions wait for the person, and in which notebook.
export const APP = "Loose threads";
export const titleOf = (name: string | null, waiting: number): string =>
  `${waiting ? `(${waiting}) ` : ""}${name ?? APP}`;
