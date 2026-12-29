// Which project the one that is dropped goes before: null for the last place, undefined when it stays where it is.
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
