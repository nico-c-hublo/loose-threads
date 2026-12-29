// What to go back to, as the stops of a line for each project: yellow where it is the person's to move, blue
// where Claude is working.
import { useRef } from "react";
import type { ReactNode } from "react";
import { daysBetween } from "../../src/dates.ts";
import { Ring } from "./Knot.tsx";
import { useGlide } from "./motion.ts";
import { writePlace } from "./place.ts";
import type { Group, Placed, Resume } from "./resume.ts";
import { startOf } from "./start.ts";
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
          {isBusy ? web.working : (said ?? (kind === "complete" ? web.kinds.complete : age))}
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

function Threads({ threads, ...choice }: Pick<Group, "threads"> & Choice) {
  const { web } = useWords(),
    start = startOf(threads, SOME),
    // What Claude is working on is never left out.
    brief = threads.filter((one) => one.kind === "busy" || start.includes(one)),
    rest = threads.filter((one) => !brief.includes(one)),
    [whole, setWhole] = useUnfold(
      choice.selected,
      rest.some(({ card }) => card.id === choice.selected),
    );
  return (
    <ul className="route">
      {(whole ? threads : brief).map((thread) => (
        <Stop key={thread.card.id} thread={thread} {...choice} />
      ))}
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

const keyOf = ({ project }: Group): string => project?.id ?? "";
export function ResumeView({
  resume: { first, groups, dormant },
  ...choice
}: Choice & { resume: Resume }) {
  const { web, panel, cli } = useWords(),
    list = useRef<HTMLDivElement>(null),
    asleep = dormant.flatMap(({ threads }) => threads),
    [awake, wake] = useUnfold(
      choice.selected,
      asleep.some(({ card }) => card.id === choice.selected),
    );
  useGlide(list, "h2, li, .asleep > .link", { opens: 400, closes: 400 });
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
      {groups.map((group) => (
        <Titled key={keyOf(group)} project={group.project}>
          <Threads threads={group.threads} {...choice} />
        </Titled>
      ))}
      {!first.length && !groups.length && <p>{panel.waiting(0)}</p>}
      {asleep.length > 0 && (
        <div className="asleep">
          <button className="link" aria-expanded={awake} onClick={() => wake(!awake)}>
            {web.dormant(asleep.length)}
          </button>
          {awake &&
            dormant.map((group) => (
              <Titled key={keyOf(group)} project={group.project}>
                <ul>
                  {group.threads.map((thread) => (
                    <Stop key={thread.card.id} thread={thread} {...choice} />
                  ))}
                </ul>
              </Titled>
            ))}
        </div>
      )}
    </div>
  );
}
