// A project: its name, then the tree of its threads. A thread that is dragged goes under the one it is dropped on,
// and to the root of the project when it is dropped on its name, which stays in sight.
import { useState } from "react";
import { DropZone } from "react-aria-components";
import type { Card, Destination, Project } from "../../src/card.ts";
import type { Ways } from "../../src/steps.ts";
import type { Tree } from "../../src/tree.ts";
import type { Kinds } from "./kind.ts";
import { ThreadTree } from "./ThreadTree.tsx";
import type { Folds } from "./ThreadTree.tsx";
import { useWords } from "./words.ts";

type Shown = {
  tree: Tree;
  kinds: Kinds;
  ways: Ways;
  today: string;
  selected: string | null;
  isAsked: boolean;
  isBeside: () => boolean;
  select: (card: string) => void;
  goOn: () => void;
  folds: Folds;
  fold: (folds: Folds) => void;
  move: (card: string, to: Destination, before?: string | null) => void;
  link: (card: string, other: string) => void;
  all: Card[];
  isGiving: boolean;
  give: (card: string) => void;
  note: () => void; // asks for an idea, for the root of the project
};
export function ProjectView({ tree: { project, roots }, move, note, ...tree }: Shown) {
  const { web, cli } = useWords(),
    [dragged, drag] = useState<string | null>(null),
    title = project?.title ?? cli.noProject,
    canGoToRoot = dragged !== null && !roots.some(({ card }) => card.id === dragged);
  const noteOne = (
    <button className="link" onClick={note}>
      {web.note}
    </button>
  );
  return (
    <section className={dragged === null && !tree.isGiving ? "" : "dragging"}>
      <Name
        {...{ project, title }}
        drop={canGoToRoot ? () => move(dragged, { project: project?.id ?? null }) : null}
      />
      {roots.length ? (
        <ThreadTree
          label={web.threadsOf(title)}
          {...{ roots, dragged, drag, move }}
          project={project?.id ?? null}
          {...tree}
        >
          {noteOne}
        </ThreadTree>
      ) : (
        <>
          <p>{web.emptyProject}</p>
          <div className="after">{noteOne}</div>
        </>
      )}
    </section>
  );
}

// `drop` is null as long as no thread can be dropped on it.
type Named = { project: Project | null; title: string; drop: (() => void) | null };
function Name({ project, title, drop }: Named) {
  const { web } = useWords(),
    name = <h2 title={project?.description}>{title}</h2>;
  // The place to drop on is only there while something is dragged: it holds a button, for the keyboard, that would be
  // one stop more for nothing the rest of the time.
  return drop ? (
    <DropZone
      className="project root"
      aria-label={web.rootOf(title)}
      getDropOperation={() => "move"}
      onDrop={drop}
    >
      {name}
      <small>{web.dropForRoot}</small>
    </DropZone>
  ) : (
    <div className="project">{name}</div>
  );
}
