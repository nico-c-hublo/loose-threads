// In which other thread one was done, when the work went on there: an idea that became a part of something larger.
import { useState } from "react";
import type { Card } from "../../src/card.ts";
import type { Tree } from "../../src/tree.ts";
import { doersFor } from "./destinations.ts";
import { Finder, ThreadOption } from "./Finder.tsx";
import type { Kinds } from "./kind.ts";
import { useWords } from "./words.ts";

type Shown = {
  card: Card;
  cards: Card[];
  trees: Tree[];
  kinds: Kinds;
  finish: (doneIn: string) => void;
  close: () => void;
  back: () => void;
};
export function DoneInWindow({ card, cards, trees, kinds, finish, close, back }: Shown) {
  const { web } = useWords(),
    [query, type] = useState(""),
    { words, threads } = doersFor(trees, card.id, query),
    now = cards.find(({ id }) => id === card.doneIn);
  return (
    <Finder
      title={web.whereDone(card.title)}
      about={now ? web.isDoneIn(now.title) : web.willBeDone(card.status === "done")}
      field={web.thread}
      offered={web.threads}
      none={web.noThread}
      {...{ query, type, close, back }}
    >
      {threads.map((one) => (
        <ThreadOption
          key={one.card.id}
          {...one}
          {...{ kinds, words }}
          choose={(id) => {
            close();
            finish(id);
          }}
        />
      ))}
    </Finder>
  );
}
