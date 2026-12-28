// What a failed access to a file means: one that isn't there is often expected, the rest is an error.
const MISSING = new Set(["ENOENT", "ENOTDIR"]);
const OUT_OF_REACH = new Set([...MISSING, "EACCES", "EPERM", "ELOOP", "ENAMETOOLONG"]);

export const isMissing = (error) => MISSING.has(error.code);
// Nothing there that we could open, whether or not something is.
export const isOutOfReach = (error) => OUT_OF_REACH.has(error.code);
