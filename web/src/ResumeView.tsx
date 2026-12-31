// What to go back to, as the stops of a line for each project: yellow where it is the person's to move, blue
// where Claude is working.
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { daysBetween } from "../../src/dates.ts";
import { Ring } from "./Knot.tsx";
import { useGlide } from "./motion.ts";
import { writePlace } from "./place.ts";
import type { Group, Placed, Resume } from "./resume.ts";
import { countLeft, leftIn } from "../../src/steps.ts";
import type { Ways } from "../../src/steps.ts";
import type { Proposal } from "../../src/card.ts";
import { briefOf } from "./start.ts";
import { useUnfold } from "./unfold.ts";
import { useWords } from "./words.ts";

const SOME = 3; // threads of a project, before the rest is asked for

type Choice = { today: string; selected: string | null; select: (card: string) => void };
type StopShown = Choice & { thread: Placed; said?: string };
// It says how old it is, unless there is better to say.
function Stop({ thread: { card, kind }, said, today, selected, select }: StopShown) {
  const { web, panel } = useWords(),
    isBusy = kind === "busy",
    age = panel.age(daysBetween(card.date, today));
  return (
    <li className={isBusy ? "busy" : undefined}>
      <button
        className="stop"
        aria-current={card.id === selected || undefined}
        onClick={() => select(card.id)}
      >
        <i className="dot" aria-hidden="true">
          <Ring card={card.id} />
        </i>
        <b>{card.title}</b>
        <small>
          {isBusy
            ? web.working
            : (said ?? (kind === "complete" || kind === "claimed" ? web.kinds[kind] : age))}
        </small>
      </button>
    </li>
  );
}

function Titled({ project, children }: Pick<Group, "project"> & { children: ReactNode }) {
  const { cli } = useWords(),
    to = writePlace({ view: "project", project: project?.id ?? null, card: null });
  return (
    <section className="group">
      <h2>
        <a href={to}>{project?.title ?? cli.noProject}</a>
      </h2>
      {children}
    </section>
  );
}

// The first stops of a line, until the others are asked for. Some are never left out.
type Line<T> = {
  stops: T[];
  isKept?: (stop: T) => boolean;
  idOf: (stop: T) => string;
  selected: string | null;
  children: (stop: T) => ReactNode;
};
function Line<T>({ stops, isKept = () => false, idOf, selected, children }: Line<T>) {
  const { web } = useWords(),
    brief = briefOf(stops, SOME, isKept),
    rest = stops.filter((one) => !brief.includes(one)),
    [whole, setWhole] = useUnfold(
      selected,
      rest.some((one) => idOf(one) === selected),
    );
  return (
    <ul className="route">
      {(whole ? stops : brief).map(children)}
      {rest.length > 0 && (
        <li>
          <button className="stop more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
            {whole ? web.fewer : web.more(rest.length)}
          </button>
        </li>
      )}
    </ul>
  );
}

const Threads = ({ threads, ...choice }: Pick<Group, "threads"> & Choice) => (
  <Line
    stops={threads}
    isKept={(one) => one.kind === "busy"}
    idOf={({ card }) => card.id}
    selected={choice.selected}
  >
    {(thread) => <Stop key={thread.card.id} thread={thread} {...choice} />}
  </Line>
);

// The sessions that wait for the person to say where they go.
export type Reviewing = {
  proposals: Proposal[];
  reviewed: string | null;
  review: (session: string) => void;
};
function Reviews({ proposals, reviewed, review, today }: Reviewing & Pick<Choice, "today">) {
  const { web, panel } = useWords();
  return (
    <section className="group">
      <h2>{web.toReview}</h2>
      <Line stops={proposals} idOf={({ session }) => session.id} selected={reviewed}>
        {({ title, session: { id, date } }) => (
          <li key={id}>
            <button
              className="stop"
              aria-current={id === reviewed || undefined}
              onClick={() => review(id)}
            >
              <i className="dot" aria-hidden="true" />
              <b>{title}</b>
              <small>{panel.age(daysBetween(date, today))}</small>
            </button>
          </li>
        )}
      </Line>
    </section>
  );
}

const keyOf = ({ project }: Group): string => project?.id ?? "";
// Those that call for nothing today, behind a link that counts them.
type Folded = Choice & {
  groups: Group[];
  name: (count: number) => string;
  saidOf?: (thread: Placed) => string;
};
function Folded({ groups, name, saidOf, ...choice }: Folded) {
  const all = groups.flatMap(({ threads }) => threads),
    [isOpen, open] = useUnfold(
      choice.selected,
      all.some(({ card }) => card.id === choice.selected),
    );
  if (!all.length) return null;
  return (
    <div className="asleep">
      <button className="link" aria-expanded={isOpen} onClick={() => open(!isOpen)}>
        {name(all.length)}
      </button>
      {isOpen &&
        groups.map((group) => (
          <Titled key={keyOf(group)} project={group.project}>
            <ul>
              {group.threads.map((thread) => (
                <Stop
                  key={thread.card.id}
                  thread={thread}
                  {...(saidOf && { said: saidOf(thread) })}
                  {...choice}
                />
              ))}
            </ul>
          </Titled>
        ))}
    </div>
  );
}

export function ResumeView({
  resume: { first, groups, dormant, left },
  ways,
  proposals,
  reviewed,
  review,
  ...choice
}: Choice & Reviewing & { resume: Resume; ways: Ways }) {
  const { web, panel, cli } = useWords(),
    list = useRef<HTMLDivElement>(null);
  useGlide(list, "h2, li, .asleep > .link", { opens: 400, closes: 400 });
  // Only when it opens: the thread that comes first changes by itself, and the page must not move for it.
  useLayoutEffect(() => {
    list.current?.querySelector(".stop[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={list} className="resume">
      {first.length > 0 && (
        <section className="group">
          <h2>{web.priorities}</h2>
          <ul className="route">
            {first.map((thread) => (
              <Stop
                key={thread.card.id}
                thread={thread}
                said={thread.project?.title ?? cli.noProject}
                {...choice}
              />
            ))}
          </ul>
        </section>
      )}
      {proposals.length > 0 && (
        <Reviews {...{ proposals, reviewed, review }} today={choice.today} />
      )}
      {groups.map((group) => (
        <Titled key={keyOf(group)} project={group.project}>
          <Threads threads={group.threads} {...choice} />
        </Titled>
      ))}
      {!first.length && !groups.length && !proposals.length && <p>{panel.waiting(0)}</p>}
      <Folded groups={dormant} name={web.dormant} {...choice} />
      <Folded
        groups={left}
        name={web.doneWithLeft}
        saidOf={({ card }) => panel.left(...countLeft(leftIn(card, ways.get(card.id) ?? null)))}
        {...choice}
      />
    </div>
  );
}
