// The front matter of a Markdown file: `key: value` lines between two `---`, at its top. A change touches
// the line it names, and leaves the others as they were written.
import { isText } from "./json.ts";

const FRONT = /^---\r?\n(?:[\s\S]*?\r?\n)??---(?:\r?\n|$)/;

// The lines at the top, "" when there are none.
export const frontOf = (text: string): string => FRONT.exec(text)?.[0] ?? "";

export const eolOf = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");

function unquoted(value: string): string {
  if (!value.startsWith('"')) return value;
  try {
    const text: unknown = JSON.parse(value);
    return isText(text) ? text : value;
  } catch {
    return value;
  } // not JSON: kept as written
}
export function readFront(text: string): { fields: Record<string, string>; body: string } {
  const front = frontOf(text),
    fields: Record<string, string> = {};
  for (const line of front.split(/\r?\n/)) {
    const [, key, value] = /^([\w-]+):\s*(.*?)\s*$/.exec(line) ?? [];
    if (key && value !== undefined) fields[key] = unquoted(value);
  }
  return { fields, body: text.slice(front.length) };
}

// Several values on one line: `a, b`, or `[a, b]` as YAML has it.
export const valuesIn = (field = ""): string[] =>
  field
    .replace(/^\[(.*)\]$/, "$1")
    .split(",")
    .map((value) => unquoted(value.trim()))
    .filter(Boolean);
export function listed(values: string[]): string {
  const cut = values.find((value) => value.includes(","));
  if (cut !== undefined) throw new Error(`"${cut}" can't go on a list: it has a comma`);
  return values.join(", ");
}

// null takes the line away.
export function setFront(text: string, key: string, value: string | null): string {
  const front = FRONT.exec(text)?.[0],
    line = `${key}: ${value}`,
    eol = eolOf(text);
  if (value === null)
    return front === undefined
      ? text
      : front.replace(new RegExp(`^${key}:.*\r?\n`, "gm"), "") + text.slice(front.length);
  if (front === undefined) return ["---", line, "---", "", text].join(eol);
  const old = new RegExp(`^${key}:.*$`, "m"),
    end = front.lastIndexOf("---");
  const changed = old.test(front)
    ? front.replace(old, () => line)
    : front.slice(0, end) + line + eol + front.slice(end);
  return changed + text.slice(front.length);
}
