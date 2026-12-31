// Reading JSON written elsewhere: nothing is known of it until it is checked. The mod uses this module
// too, and has no Node.
export const isText = (json: unknown): json is string => typeof json === "string";
const isObject = (json: unknown): json is Record<string, unknown> =>
  typeof json === "object" && json !== null;

// The fields of an object and the items of a list, each still to be checked. None when it is something else.
export const fieldsOf = (json: unknown): Record<string, unknown> => (isObject(json) ? json : {});
export const listOf = (json: unknown): unknown[] => (Array.isArray(json) ? json : []);
export const textsIn = (json: unknown): string[] => listOf(json).filter(isText);
