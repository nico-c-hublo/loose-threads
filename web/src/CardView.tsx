// What it takes to go back to a thread: what Claude asks, the session, where the person was and what comes next.
// The rest of the card is one click away.
import { useLayoutEffect, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import type { Snapshot } from "../../src/snapshot.ts";
import { driftText } from "../../src/strings/index.ts";
import type { Project } from "../../src/card.ts";
import type { Kind } from "./kind.ts";
import { useFadeIn, useLight } from "./motion.ts";
import { Said } from "./Said.tsx";
import { SessionButton } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
import { startOf } from "./start.ts";
import { Tasks } from "./Tasks.tsx";
import { useWords } from "./words.ts";

export function Drift({ card, now }: Pick<Going, "card"> & { now: Snapshot }) {
  const { panel } = useWords(),
    drift = now.drifts[card.id];
  return (
    drift && (
      <p className="drift">
        <TriangleAlert aria-hidden="true" />
        {driftText(panel, card.branch ?? "", drift)}
      </p>
    )
  );
}

// Where the whole card opens.
export type Part = "start" | "sessions" | "tasks";

const SOME = 5; // of what is to be done

type Shown = Going & {
  project: Project | null;
  kind: Kind;
  choose: (project: string | null) => void;
  see: (part: Part) => void;
  close: () => void; // on a narrow screen, where the card is over the list
};
export function CardView({ project, kind, choose, see, close, ...going }: Shown) {
  const { web, panel, cli } = useWords(),
    { card } = going,
    box = useRef<HTMLElement>(null);
  // Another card is read from its start. The buttons stay the same ones, so that the keyboard keeps its place.
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0); // returns a promise in Chrome, which React would call to clean up
  }, [card.id]);
  useFadeIn(box, card.id);
  const lead = card.asks || card.question,
    sessions = card.sessions.length,
    next = startOf(card.todo, SOME),
    left = card.todo.length - next.length;
  const lights = {
    title: useLight<HTMLHeadingElement>(card.id, card.title),
    lead: useLight<HTMLParagraphElement>(card.id, lead),
    where: useLight<HTMLElement>(card.id, card.where),
    todo: useLight<HTMLElement>(card.id, card.todo.join("\n")),
  };
  return (
    <article ref={box} className="card">
      <button className="cross" aria-label={panel.close} title={panel.close} onClick={close}>
        <X />
      </button>
      <div className={next.length ? "short beside" : "short"}>
        <div>
          <button className="plain" onClick={() => choose(project?.id ?? null)}>
            {project?.title ?? cli.noProject}
          </button>
          <h2 ref={lights.title}>{card.title}</h2>
          {lead && (
            <>
              <h3 className="unseen">{card.asks ? panel.asks : panel.question}</h3>
              <p ref={lights.lead} className="lead">
                <Said text={lead} />
              </p>
            </>
          )}
          {kind !== "umbrella" && <SessionButton {...going} />}
          <Drift card={card} now={going.now} />
          {card.where && (
            <section ref={lights.where}>
              <h3>{panel.where}</h3>
              <p>
                <Said text={card.where} />
              </p>
            </section>
          )}
        </div>
        {next.length > 0 && (
          <section ref={lights.todo} className="next">
            <h3>{panel.todo}</h3>
            <Tasks todo={next} />
            {left > 0 && (
              <button className="link" aria-haspopup="dialog" onClick={() => see("tasks")}>
                {web.more(left)}
              </button>
            )}
          </section>
        )}
        <p className="further">
          {sessions > 0 && (
            <button className="link" aria-haspopup="dialog" onClick={() => see("sessions")}>
              {web.sessions(sessions)}
            </button>
          )}
          <button className="link" aria-haspopup="dialog" onClick={() => see("start")}>
            {web.seeAll}
          </button>
        </p>
      </div>
    </article>
  );
}
