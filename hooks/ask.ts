// A question to the person, in the dialog of Claude Code, and what became of it.
import { messageOf } from "../src/errors.ts";
import type { $ } from "./notebook.ts";

export const LONGEST_QUESTION = 2000; // characters: with more, the dialog doesn't open
// What Claude Code says when the person has closed the dialog. It fails for other reasons in the same way.
const CLOSED = /user doesn't\s+want to proceed/;

// What the person chose or typed, null when they closed the question without an answer.
export async function askPerson(
  $: $,
  question: string,
  { header, options }: { header: string; options: string[] },
): Promise<string | null> {
  try {
    return await $.ui.ask(question, { header, options });
  } catch (error) {
    if (CLOSED.test(messageOf(error))) return null;
    throw error;
  }
}
