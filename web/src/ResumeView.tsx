// What to go back to, as the stops of a line for each project: yellow where it is the person's to move, blue
// where Claude is working, and neither where nobody is awaited, as one of the three places can be.
import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { daysBetween } from "../../src/dates.ts";
import { Ring } from "./Knot.tsx";
import { turnOf, useKindName } from "./kind.ts";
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
// What a thread is at, when someone is to move. null for the others.
function useTurn(): (thread: Placed, today: string) => string | null {
  const { web } = useWords();
  return ({ card, kind }, today) => {
    if (kind === "busy") return web.working;
    if (kind === "waiting") return web.waits(daysBetween(card.date, today));
    return kind === "complete" || kind === "claimed" ? web.kinds[kind] : null;
  };
}
// It says how old it is, unless there is better to say.
function Stop({ thread, said, today, selected, select }: StopShown) {
  const { panel } = useWords(),
    turn = useTurn(),
    { card, kind } = thread;
  return (
    <li className={turnOf(kind)}>
      <button
        className="stop"
        aria-current={card.id === selected || undefined}
        onClick={() => select(card.id)}
      >
        <i className="dot" aria-hidden="true">
          <Ring card={card.id} />
        </i>
        <b>{card.title}</b>
        <small>{said ?? turn(thread, today) ?? panel.age(daysBetween(card.date, today))}</small>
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
        // Those that it leaves out are the person's to move: Claude's are always shown.
        <li className="yours">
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
          <li key={id} className="yours">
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

// They are of any project, and one of the three can hold a thread that waits for nobody: each says both.
function Priorities({ threads, ...choice }: { threads: Placed[] } & Choice) {
  const { web, cli } = useWords(),
    turn = useTurn(),
    nameOf = useKindName();
  const saidOf = (thread: Placed): string =>
    [
      thread.project?.title ?? cli.noProject,
      turn(thread, choice.today) ?? nameOf(thread.kind),
    ].join(" · ");
  return (
    <section className="group places-first">
      <h2>{web.priorities}</h2>
      <ul className="route">
        {threads.map((thread) => (
          <Stop key={thread.card.id} thread={thread} said={saidOf(thread)} {...choice} />
        ))}
      </ul>
    </section>
  );
}

const keyOf = ({ project }: Group): string => project?.id ?? "";
// Those that call for nothing today, behind a link that counts them.
type Folded = Choice & {
  groups: Group[];
  name: (threads: Placed[]) => string;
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
        {name(all)}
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
  hasThreads,
  ...choice
}: Choice & Reviewing & { resume: Resume; ways: Ways; hasThreads: boolean }) {
  const { web, panel } = useWords(),
    list = useRef<HTMLDivElement>(null);
  useGlide(list, "h2, li, .asleep > .link", { opens: 400, closes: 400 });
  // Only when it opens: the thread that comes first changes by itself, and the page must not move for it.
  useLayoutEffect(() => {
    list.current?.querySelector(".stop[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, []);
  const ageOf = ({ card }: Placed): string => panel.age(daysBetween(card.date, choice.today));
  return (
    <div ref={list} className="resume">
      {first.length > 0 && <Priorities threads={first} {...choice} />}
      {proposals.length > 0 && (
        <Reviews {...{ proposals, reviewed, review }} today={choice.today} />
      )}
      {groups.map((group) => (
        <Titled key={keyOf(group)} project={group.project}>
          <Threads threads={group.threads} {...choice} />
        </Titled>
      ))}
      {hasThreads && !first.length && !groups.length && !proposals.length && (
        <p>{panel.waiting(0)}</p>
      )}
      <Folded
        groups={dormant}
        name={(all) => web.dormant(all.length, all.filter(({ card }) => card.asks).length)}
        saidOf={(thread) => (thread.card.asks ? web.askedOn(ageOf(thread)) : ageOf(thread))}
        {...choice}
      />
      <Folded
        groups={left}
        name={(all) => web.doneWithLeft(all.length)}
        saidOf={({ card }) => panel.left(...countLeft(leftIn(card, ways.get(card.id) ?? null)))}
        {...choice}
      />
    </div>
  );
}
