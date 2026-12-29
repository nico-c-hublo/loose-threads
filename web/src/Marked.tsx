// A text in which what was searched for stands out.
import type { markedIn } from "../../src/search.ts";

export const Marked = ({ parts }: { parts: ReturnType<typeof markedIn> }) =>
  parts.map(({ text, marked }, n) => (marked ? <mark key={n}>{text}</mark> : text));
