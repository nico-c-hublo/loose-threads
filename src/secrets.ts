// The secrets by which a program proves to the server that it is the one it says: each is in a file beside the settings of
// the default notebook, that nobody else on this computer can read.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import type { AbsolutePath } from "./card.ts";
import { isMissing } from "./errors.ts";
import { replaceFile } from "./files.ts";
import { usualHome } from "./notebook.ts";
import { inside } from "./paths.ts";

export const secretPath = (file: string, env = process.env): AbsolutePath =>
  inside(usualHome(env), file);
// null when there is none yet.
export function readSecret(file: string, env = process.env): string | null {
  try {
    return readFileSync(secretPath(file, env), "utf8").trim() || null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
// It is made the first time, for the person to give it to that program.
export function secretOf(file: string, env = process.env): string {
  const known = readSecret(file, env);
  if (known !== null) return known;
  const dir = usualHome(env),
    made = randomBytes(32).toString("base64url");
  mkdirSync(dir, { recursive: true });
  replaceFile(dir, file, `${made}\n`, 0o600);
  return made;
}

// In a time that says nothing of how much of it is right.
export const isSame = (one: string, other: string): boolean => {
  const printOf = (text: string): Buffer => createHash("sha256").update(text).digest();
  return timingSafeEqual(printOf(one), printOf(other));
};
