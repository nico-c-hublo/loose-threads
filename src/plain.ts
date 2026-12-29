// Lower case without accents, one output character per input character, so positions still match.
export const plain = (text: string): string =>
  Array.from(text, (letter) => letter.normalize("NFD").charAt(0).toLowerCase()).join("");
// The same words, inside a sentence.
export const uncapped = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
