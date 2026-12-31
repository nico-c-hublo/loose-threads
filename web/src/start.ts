// The start of a list, until the rest is asked for. One that would be left alone is shown: saying that there is
// one more takes the same room.
export const startOf = <Item>(all: Item[], count: number): Item[] =>
  all.length <= count + 1 ? all : all.slice(0, count);
// The same, with those that are never left out, wherever they are.
export function briefOf<Item>(all: Item[], count: number, isKept: (one: Item) => boolean): Item[] {
  const start = startOf(all, count),
    brief = all.filter((one) => start.includes(one) || isKept(one));
  return all.length - brief.length > 1 ? brief : all;
}
