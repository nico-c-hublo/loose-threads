// The rows of a list of names, each with a key of its own: two of them may be the same.
export type Named = { id: string; said: string };
export const rowsFor = (names: string[]): Named[] =>
  names.map((said, n) => ({
    id: `${names.slice(0, n).filter((name) => name === said).length} ${said}`,
    said,
  }));

// Which one the one that is dropped goes before: null for the last place, undefined when it stays where it is.
export function beforeWhich(
  ids: string[],
  moved: string,
  target: string,
  isAfter: boolean,
): string | null | undefined {
  if (moved === target) return undefined;
  const others = ids.filter((id) => id !== moved);
  return isAfter ? (others[others.indexOf(target) + 1] ?? null) : target;
}
