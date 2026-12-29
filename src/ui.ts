// The state of the panel: what is chosen, typed, said and scrolled to.
import type { Field } from "./field.ts";
import type { Tone } from "./tui/theme.ts";

// What is being written: an idea to note, or a reply to what Claude asks on the card `id`.
export type Input = Field & ({ kind: "idea" } | { kind: "reply"; id: string });

export type Ui = {
  selected: string | null; // the id of a card, or NOTE_IT
  opened: boolean; // on a narrow screen, whether the card takes the whole of it
  search: Field | null; // what is searched for, null when nothing is
  input: Input | null;
  message: { text: string; tone: Tone } | null;
  top: number; // the first line in sight, of the list
  cardTop: number; // and of the card
  follow: boolean; // whether the next drawing scrolls the list to what is selected
};

// Selected in place of a card: the line under the results that notes what was searched for as an idea.
export const NOTE_IT = "+";

export const newUi = (): Ui => ({
  selected: null,
  opened: false,
  search: null,
  input: null,
  message: null,
  top: 0,
  cardTop: 0,
  follow: true,
});
