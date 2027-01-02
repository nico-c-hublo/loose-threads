// Where to put a thread, when it is too far to be dragged there: under another one, found by its title, or at the
// root of a project.
import { useState } from "react";
import { Header, ListBoxItem, ListBoxSection } from "react-aria-components";
import type { Card, Destination } from "../../src/card.ts";
import { markedIn } from "../../src/search.ts";
import { allUnder, spotOf } from "../../src/tree.ts";
import type { Tree } from "../../src/tree.ts";
import { destinationsFor } from "./destinations.ts";
import { Finder, ThreadOption } from "./Finder.tsx";
import type { Kinds } from "./kind.ts";
import { Marked } from "./Marked.tsx";
import { useWords } from "./words.ts";

type Shown = {
  card: Card;
  cards: Card[];
  trees: Tree[];
  kinds: Kinds;
  move: (to: Destination) => void;
  link: (other: string) => void; // asks what it is to that thread
  close: () => void;
  back: () => void;
};
export function MoveWindow({ card, cards, trees, kinds, move, link, close, back }: Shown) {
  const { web, cli } = useWords(),
    [query, type] = useState(""),
    spot = spotOf(trees, card.id),
    here = spot?.project?.id ?? null,
    { words, threads, projects } = destinationsFor(trees, card.id, query, cli.noProject);
  const choose = (to: Destination): void => {
    close();
    move(to);
  };
  const now = web.isNow(spot?.above.at(-1)?.title ?? null, spot?.project?.title ?? null),
    count = allUnder(cards, card.id).length;
  return (
    <Finder
      title={web.moveOne(card.title)}
      about={[now, count > 0 && web.willFollow(count)].filter(Boolean).join(" ")}
      field={web.threadOrProject}
      offered={web.destinations}
      none={web.noDestination}
      {...{ query, type, close, back }}
    >
      {threads.length > 0 && (
        <ListBoxSection>
          <Header>{web.withThread}</Header>
          {threads.map((one) => (
            <ThreadOption
              key={one.card.id}
              {...one}
              {...{ kinds, words }}
              choose={(other) => {
                close();
                link(other);
              }}
            />
          ))}
        </ListBoxSection>
      )}
      {projects.length > 0 && (
        <ListBoxSection>
          <Header>{web.atRoot}</Header>
          {projects.map((project) => {
            const title = project?.title ?? cli.noProject,
              id = project?.id ?? null;
            return (
              <ListBoxItem
                key={id}
                id={`in ${id ?? ""}`}
                textValue={title}
                onAction={() => choose({ project: id })}
              >
                <span>
                  <Marked parts={markedIn(title, words)} />
                </span>
                {id === here && <small>{web.sameProject}</small>}
              </ListBoxItem>
            );
          })}
        </ListBoxSection>
      )}
    </Finder>
  );
}
