// How the threads relate: the tree they make in each project, and the ones that come first. Cards are
// written by hand too, so what they say may not hold together: one whose parent is gone, or that is under
// itself, goes to the root. This module has no Node: the web interface will use it.
import { PRIORITIES, isClosed, latestFirst } from "./card.ts";
import type { Card, Priority, Project } from "./card.ts";

export type TreeNode = { card: Card; under: TreeNode[] };
type Holding = { card: Card; under: unknown[] };
// It has no session of its own, and is only there for those under it: it is an epic without saying so.
export const isOnlyAbove = ({ card, under }: Holding): boolean =>
  card.sessions.length === 0 && under.length > 0;
export const isEpic = (node: Holding): boolean => node.card.type === "epic" || isOnlyAbove(node);
export const isEpicIn = (cards: Card[], card: Card): boolean =>
  isEpic({ card, under: cards.filter((one) => one.parent === card.id) });
// `project` is null for the threads that are in none.
export type Tree = { project: Project | null; roots: TreeNode[] };

// The cards that a card names, by each of the links that must not loop.
const NAMED = {
  parent: ({ parent }: Card): string[] => (parent === null ? [] : [parent]),
  needs: ({ needs }: Card): string[] => needs,
  doneIn: ({ doneIn }: Card): string[] => (doneIn === null ? [] : [doneIn]),
} as const;
type Link = keyof typeof NAMED;

const byId = (cards: Card[]): Map<string, Card> => new Map(cards.map((card) => [card.id, card]));
// All that one leads to when following a link again and again.
function reached(cards: Map<string, Card>, link: Link, from: string): Set<string> {
  const found = new Set<string>(),
    left = [from];
  for (let id = left.pop(); id !== undefined; id = left.pop()) {
    const card = cards.get(id);
    for (const named of card ? NAMED[link](card) : [])
      if (!found.has(named)) {
        found.add(named);
        left.push(named);
      }
  }
  return found;
}
// Whether naming `to` on the card `from` would lead back to that card.
export const wouldLoop = (cards: Card[], link: Link, from: string, to: string): boolean =>
  from === to || reached(byId(cards), link, to).has(from);

// All the cards under one, however far down.
export function allUnder(cards: Card[], id: string): Card[] {
  const known = byId(cards);
  return cards.filter((card) => card.id !== id && reached(known, "parent", card.id).has(id));
}

// A project that cards name can do without a file.
const unwritten = (id: string): Project => ({ id, title: id, dirs: [], description: "" });

// Every project with its threads, in the order given, those without a file next, then what is in none. A card
// under another is in that one's project, whatever its own `project` says. `order` has the threads that the person put in
// place: beside one another, they come after those that they didn't, which are new there.
export function treeOf(cards: Card[], projects: Project[], order: string[] = []): Tree[] {
  const known = byId(cards),
    ranks = new Map(order.map((id, n) => [id, n])),
    rank = ({ id }: Card): number => ranks.get(id) ?? -1;
  const children = Map.groupBy(
    cards.toSorted((a, b) => rank(a) - rank(b)),
    ({ id, parent }) =>
      parent !== null && known.has(parent) && !reached(known, "parent", id).has(id) ? parent : null,
  );
  const grow = (card: Card): TreeNode => ({ card, under: (children.get(card.id) ?? []).map(grow) });
  const roots = Map.groupBy(children.get(null) ?? [], (card) => card.project);
  const treeIn = (project: Project | null): Tree => ({
    project,
    roots: (roots.get(project?.id ?? null) ?? []).map(grow),
  });
  const written = new Set(projects.map(({ id }) => id)),
    others = [...roots.keys()].filter((id) => id !== null && !written.has(id));
  return [
    ...projects.map(treeIn),
    ...others.flatMap((id) => (id === null ? [] : [treeIn(unwritten(id))])),
    ...(roots.has(null) ? [treeIn(null)] : []),
  ];
}

// Where a card is: its project, the cards above it from the root down, those right under it, and those that have the same parent, with
// itself among them.
export type Spot = { project: Project | null; above: Card[]; under: Card[]; beside: Card[] };
const cardsOf = (nodes: TreeNode[]): Card[] => nodes.map(({ card }) => card);
export function spotOf(trees: Tree[], id: string): Spot | null {
  const look = (nodes: TreeNode[], above: Card[]): Omit<Spot, "project"> | null => {
    for (const { card, under } of nodes) {
      const found =
        card.id === id
          ? { above, under: cardsOf(under), beside: cardsOf(nodes) }
          : look(under, [...above, card]);
      if (found) return found;
    }
    return null;
  };
  for (const { project, roots } of trees) {
    const found = look(roots, []);
    if (found) return { project, ...found };
  }
  return null;
}

// The thread in each of the three places. A closed one leaves its place free, and of two written by hand in the
// same place, the latest has it.
export const prioritiesOf = (cards: Card[]): (Card | null)[] =>
  PRIORITIES.map(
    (place) =>
      cards.filter((card) => card.priority === place && !isClosed(card)).toSorted(latestFirst)[0] ??
      null,
  );
// The place that a card has, not only the one that is written on it.
export const placeOf = (cards: Card[], card: Card): Priority | null =>
  PRIORITIES[prioritiesOf(cards).indexOf(card)] ?? null;
