// The start of a list, until the rest is asked for. One that would be left alone is shown: saying that there is
// one more takes the same room.
export const startOf = <Item>(all: Item[], count: number): Item[] =>
  all.length <= count + 1 ? all : all.slice(0, count);
