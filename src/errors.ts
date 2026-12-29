// What an error says, and what a failed access to a file means: one that isn't there is often expected,
// the rest is an error. The mod uses this module too, and has no Node.
const MISSING = new Set(["ENOENT", "ENOTDIR"]);
const OUT_OF_REACH = new Set([...MISSING, "EACCES", "EPERM", "ELOOP", "ENAMETOOLONG"]);

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
export const codeOf = (error: unknown): string | null =>
  error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : null;

export const isMissing = (error: unknown): boolean => MISSING.has(codeOf(error) ?? "");
// Nothing there that we could open, whether or not something is.
export const isOutOfReach = (error: unknown): boolean => OUT_OF_REACH.has(codeOf(error) ?? "");
