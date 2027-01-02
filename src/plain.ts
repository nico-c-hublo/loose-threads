// Lower case without accents, one output character per input character, so positions still match.
export const plain = (text: string): string =>
  Array.from(text, (letter) => letter.normalize("NFD").charAt(0).toLowerCase()).join("");
// On one line too, whatever the spaces: a title that is pasted can have a line break in it.
export const plainLine = (text: string): string => plain(text).replace(/\s+/g, " ").trim();
// What a text comes to where only plain letters, digits and hyphens can go: in the name of a file, or in an address.
export const slugOf = (text: string): string =>
  plain(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
// The same words, inside a sentence.
export const uncapped = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
