// Where to put a thread, when it is too far to be dragged there: under another one, found by its title, or at the
// root of a project.
import { useState } from "react";
import {
  Autocomplete,
  Header,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  TextField,
} from "react-aria-components";
import { Search } from "lucide-react";
import type { Card, Destination } from "../../src/card.ts";
import { markedIn } from "../../src/search.ts";
import { allUnder, spotOf } from "../../src/tree.ts";
import type { Tree } from "../../src/tree.ts";
import { destinationsFor } from "./destinations.ts";
import type { Kinds } from "./kind.ts";
import { Knot } from "./Knot.tsx";
import { Marked } from "./Marked.tsx";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

type Shown = {
  card: Card;
  cards: Card[];
  trees: Tree[];
  kinds: Kinds;
  move: (to: Destination) => void;
  close: () => void;
  back: () => void;
};
export function MoveWindow({ card, cards, trees, kinds, move, close, back }: Shown) {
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
    <Window name="finder" label={web.moveOne(card.title)} close={close} back={back}>
      <h2>{web.moveOne(card.title)}</h2>
      <p>{[now, count > 0 && web.willFollow(count)].filter(Boolean).join(" ")}</p>
      <Autocomplete inputValue={query} onInputChange={type}>
        <TextField className="search" aria-label={web.threadOrProject} autoFocus>
          <Search aria-hidden="true" />
          <Input placeholder={web.threadOrProject} />
        </TextField>
        <ListBox
          className="offered"
          aria-label={web.destinations}
          renderEmptyState={() => web.noDestination}
        >
          {threads.length > 0 && (
            <ListBoxSection>
              <Header>{web.underThread}</Header>
              {threads.map(({ card: one, project }) => (
                <ListBoxItem
                  key={one.id}
                  id={`under ${one.id}`}
                  textValue={`${one.title}, ${project?.title ?? cli.noProject}`}
                  onAction={() => choose({ parent: one.id })}
                >
                  <Knot kind={kinds.get(one.id) ?? one.status} card={one} />
                  <span>
                    <Marked parts={markedIn(one.title, words)} />
                  </span>
                  <small>{project?.title ?? cli.noProject}</small>
                </ListBoxItem>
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
        </ListBox>
      </Autocomplete>
    </Window>
  );
}
