// What the person sends to Claude from a phone, as a session starts: they read it and change it on the page. This module
// has no Node: the page keeps to the same length.
export const LONGEST_PROMPT = 5000; // letters

// Its lines, without the characters that nobody sees: what is sent is what was read. Those that join the parts of an emoji,
// or two letters in some languages, stay.
export const promptIn = (text: string): string =>
  Array.from(
    text
      .replace(/\r\n?|[\u2028\u2029]/g, "\n")
      .replace(/[^\n\P{Cc}]/gu, " ")
      .replace(/(?!\u200c|\u200d|\ufe0e|\ufe0f)[\p{Default_Ignorable_Code_Point}\p{Cf}]/gu, ""),
  )
    .slice(0, LONGEST_PROMPT)
    .join("")
    .trim();
