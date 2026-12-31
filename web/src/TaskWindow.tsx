// Where to put a task, when it is too far to be dragged there: in another step of its thread, in none, or in another
// thread, found by its title.
import { useState } from "react";
import { Header, ListBoxItem, ListBoxSection } from "react-aria-components";
import type { TaskAt, TaskDestination } from "../../src/card.ts";
import { markedIn } from "../../src/search.ts";
import { stepOf } from "../../src/steps.ts";
import type { Way } from "../../src/steps.ts";
import type { Tree } from "../../src/tree.ts";
import { unmarked } from "./blocks.ts";
import { taskDestinationsFor } from "./destinations.ts";
import { Finder, ThreadOption } from "./Finder.tsx";
import type { Kinds } from "./kind.ts";
import { Marked } from "./Marked.tsx";
import { useWords } from "./words.ts";

type Shown = {
  card: string;
  what: TaskAt;
  isLeaving: boolean; // its thread is to be done: it can only go to another
  way: Way | null;
  trees: Tree[];
  kinds: Kinds;
  put: (to: TaskDestination) => void;
  close: () => void;
};
export function TaskWindow({ kinds, put, close, ...asked }: Shown) {
  const { web } = useWords(),
    [query, type] = useState(""),
    { words, steps, threads } = taskDestinationsFor({ ...asked, query }, web.noStep),
    { what, way, isLeaving } = asked,
    step = stepOf(way, what.of)?.name ?? what.of;
  const choose = (to: TaskDestination): void => {
    close();
    put(to);
  };
  return (
    <Finder
      title={web.moveOne(unmarked(what.task))}
      about={web.taskIsIn(step)}
      field={isLeaving ? web.thread : web.stepOrThread}
      offered={web.destinations}
      none={isLeaving ? web.noThread : web.noStepNorThread}
      {...{ query, type, close }}
    >
      {steps.length > 0 && (
        <ListBoxSection>
          <Header>{web.inThisThread}</Header>
          {steps.map(({ name, to }, n) => (
            <ListBoxItem key={n} id={`step ${n}`} textValue={name} onAction={() => choose(to)}>
              <span>
                <Marked parts={markedIn(name, words)} />
              </span>
            </ListBoxItem>
          ))}
        </ListBoxSection>
      )}
      {threads.length > 0 && (
        <ListBoxSection>
          <Header>{web.inAnotherThread}</Header>
          {threads.map((one) => (
            <ThreadOption
              key={one.card.id}
              {...one}
              {...{ kinds, words }}
              choose={(id) => choose({ card: id })}
            />
          ))}
        </ListBoxSection>
      )}
    </Finder>
  );
}
