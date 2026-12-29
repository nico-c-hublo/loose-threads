// What it takes to go back to a thread: what Claude asks, the session, and where the person was. The rest of the
// card is one click away.
import { useLayoutEffect, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import type { Snapshot } from "../../src/snapshot.ts";
import { driftText } from "../../src/strings/index.ts";
import type { Project } from "../../src/card.ts";
import type { Kind } from "./kind.ts";
import { Said } from "./Said.tsx";
import { SessionButton } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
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
export type Part = "start" | "sessions";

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
  const lead = card.asks || card.question,
    sessions = card.sessions.length;
  return (
    <article ref={box} className="card">
      <button className="cross" aria-label={panel.close} title={panel.close} onClick={close}>
        <X />
      </button>
      <button className="plain" onClick={() => choose(project?.id ?? null)}>
        {project?.title ?? cli.noProject}
      </button>
      <h2>{card.title}</h2>
      {lead && (
        <>
          <h3 className="unseen">{card.asks ? panel.asks : panel.question}</h3>
          <p className="lead">
            <Said text={lead} />
          </p>
        </>
      )}
      {kind !== "umbrella" && <SessionButton {...going} />}
      <Drift card={card} now={going.now} />
      {card.where && (
        <section>
          <h3>{panel.where}</h3>
          <p>
            <Said text={card.where} />
          </p>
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
    </article>
  );
}
