// Which thread a session goes on with, when it isn't the one that was proposed.
import { useState } from "react";
import type { Tree } from "../../src/tree.ts";
import { joinableIn } from "./destinations.ts";
import { Finder, ThreadOption } from "./Finder.tsx";
import type { Kinds } from "./kind.ts";
import { useWords } from "./words.ts";

type Shown = {
  title: string; // of the session
  project: string | null; // where it may go: its threads are offered first
  trees: Tree[];
  kinds: Kinds;
  join: (card: string) => void;
  close: () => void;
};
export function JoinWindow({ title, project, trees, kinds, join, close }: Shown) {
  const { web } = useWords(),
    [query, type] = useState(""),
    { words, threads } = joinableIn(trees, project, query);
  return (
    <Finder
      title={web.whichThread(title)}
      about={web.willJoin}
      field={web.thread}
      offered={web.threads}
      none={web.noThread}
      {...{ query, type, close }}
    >
      {threads.map((one) => (
        <ThreadOption
          key={one.card.id}
          {...one}
          {...{ kinds, words }}
          choose={(id) => {
            close();
            join(id);
          }}
        />
      ))}
    </Finder>
  );
}
