// All that a card holds. What it takes to go back to the thread comes first: what Claude asks, the session and where the person
// was. What is to do is beside it, and what is only to be read comes after.
import { useLayoutEffect, useRef } from "react";
import { TriangleAlert, X } from "lucide-react";
import type { Snapshot } from "../../src/snapshot.ts";
import { driftText } from "../../src/strings/index.ts";
import { isClosed } from "../../src/card.ts";
import { daysBetween } from "../../src/dates.ts";
import { asideOf, countLeft } from "../../src/steps.ts";
import type { Way } from "../../src/steps.ts";
import type { Spot } from "../../src/tree.ts";
import { CardBar } from "./CardBar.tsx";
import { Kept, Links, Sessions } from "./CardParts.tsx";
import { countClaims, isToConfirm, saidBy } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { isClosedKind, useKindName } from "./kind.ts";
import type { Kind, Kinds } from "./kind.ts";
import { AskSign } from "./Knot.tsx";
import { useComeIn, useLight } from "./motion.ts";
import { Tasks } from "./Tasks.tsx";
import type { PutBack } from "./Tasks.tsx";
import { Facts, Lines, Said } from "./Said.tsx";
import { MoveButton, SessionButton } from "./SessionButton.tsx";
import type { Going } from "./SessionButton.tsx";
import { SketchPart } from "./Sketch.tsx";
import type { Sketching } from "./Sketch.tsx";
import type { Sort } from "./sort.ts";
import { DropInto, StepCount, Steps, StepsAside } from "./Steps.tsx";
import type { Tick } from "./TickBox.tsx";
import { saidOf } from "./way.ts";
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

// A thread that is done with something left over: written by hand, by Claude since, or before that was refused.
type Remaining = Pick<Going, "card" | "left" | "settle">;
export function DoneButLeft({ card, left, settle }: Remaining) {
  const { web, panel } = useWords();
  return (
    card.status === "done" &&
    left.length > 0 && (
      <p className="but-left">
        {web.doneButLeft(panel.left(...countLeft(left)))}{" "}
        <button className="link" aria-haspopup="dialog" onClick={settle}>
          {web.settleLeft}
        </button>
      </p>
    )
  );
}
// The same, for the end of the steps of a thread that isn't done.
export function useRest({ card, left, settle }: Remaining) {
  const { panel } = useWords();
  return left.length > 0 && !isClosed(card)
    ? { said: panel.left(...countLeft(left)), settle }
    : null;
}

// A task that is dragged out of its step has no list to go to when there is no other one.
export function NoStep({ sort: { dragged, put } }: { sort: Sort }) {
  const { web } = useWords();
  return (
    dragged && (
      <div className="next">
        <DropInto label={web.noStep} drop={() => put(dragged, { of: null, before: null })}>
          {web.noStep}
        </DropInto>
      </div>
    )
  );
}

type Shown = Going & {
  kind: Kind;
  kinds: Kinds;
  spot: Spot;
  way: Way | null;
  select: (card: string) => void;
  tick: Tick;
  claims: Claims;
  sort: Sort;
  putBack: PutBack;
  choose: (project: string | null) => void;
  sketching: Sketching;
  close: () => void; // on a narrow screen, where the card is over the list
};
export function CardView({ kind, kinds, spot, way, choose, close, sketching, ...going }: Shown) {
  const { web, panel, cli } = useWords(),
    nameOf = useKindName(),
    { card, now, select, tick, claims, sort, putBack, moves, act } = going,
    rest = useRest(going),
    box = useRef<HTMLElement>(null),
    go = useRef<HTMLDivElement>(null),
    sketch = isClosedKind(kind) ? undefined : now.sketches[card.id],
    // Nothing is left to do about it: no move is likelier than another. Nor is one before what Claude proposes.
    look = isClosedKind(kind) || sketch ? "link" : "main",
    [first] = moves;
  // Another card is read from its start. The buttons stay the same ones, so that the keyboard keeps its place.
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0); // returns a promise in Chrome, which React would call to clean up
  }, [card.id]);
  useComeIn(box, card.id);
  const lead = card.asks || card.question,
    title = useLight<HTMLHeadingElement>(card.id, card.title),
    asked = useLight<HTMLParagraphElement>(card.id, lead),
    doneIn = now.cards.find(({ id }) => id === card.doneIn),
    of = { card },
    links = { kinds, select },
    stepsAside = asideOf(card, now.cards),
    looksDone = claims.all.filter(isToConfirm),
    toCheck = web.lookDone(...countClaims(looksDone));
  return (
    <article ref={box} className="card">
      <CardBar {...{ box, go }} title={card.title}>
        {first && <MoveButton move={first} className={look} {...going} />}
      </CardBar>
      <button className="cross" aria-label={panel.close} title={panel.close} onClick={close}>
        <X />
      </button>
      <div className="parts">
        <div>
          <nav className="above" aria-label={web.above}>
            <button className="plain" onClick={() => choose(spot.project?.id ?? null)}>
              {spot.project?.title ?? cli.noProject}
            </button>
            {spot.above.map((one) => (
              <span key={one.id}>
                {" › "}
                <button className="plain" onClick={() => select(one.id)}>
                  {one.title}
                </button>
              </span>
            ))}
          </nav>
          <h2 ref={title}>{card.title}</h2>
          <p className="standing">
            {nameOf(kind, card)}, {panel.age(daysBetween(card.date, now.today))}
            {looksDone.length > 0 && (
              <>
                {" · "}
                {/* The yellow button leads there, unless there is more pressing. */}
                {first?.is === "check" ? (
                  toCheck
                ) : (
                  <button className="link" onClick={() => act({ is: "check", card: card.id })}>
                    {toCheck}
                  </button>
                )}
              </>
            )}
          </p>
          {doneIn && (
            <p className="done-in">
              {cli.doneIn}{" "}
              <button className="link" onClick={() => select(doneIn.id)}>
                {doneIn.title}
              </button>
            </p>
          )}
          {lead && (
            <>
              <h3 className="unseen">{card.asks ? panel.asks : panel.question}</h3>
              <div className="asking" title={card.asks ? panel.asks : undefined}>
                {card.asks && <AskSign kind={kind} />}
                <p ref={asked} className="lead">
                  <Said text={lead} />
                </p>
              </div>
            </>
          )}
          {sketch && <SketchPart key={card.id} kept={sketch} {...sketching} />}
          <SessionButton {...{ box: go, way, look }} {...going} />
          <DoneButLeft {...going} />
          <Drift {...{ card, now }} />
          <Kept {...of} name="where" title={panel.where} said={card.where} />
          <Kept {...of} name="blocked" title={panel.blocked} said={card.blocked} />
          <Kept {...of} name="known" title={panel.known} said={card.known.join("\n")}>
            <Facts facts={card.known} />
          </Kept>
          {card.notes.map(({ title: name, lines }, n) => (
            <section key={n} className="notes">
              <h3>{name}</h3>
              <Lines lines={lines} />
            </section>
          ))}
          {/* What started the thread is said above, unless Claude asks something. */}
          {card.asks && <Kept {...of} name="origin" title={panel.question} said={card.question} />}
        </div>
        <div className="side">
          <Kept
            {...of}
            name="plan"
            title={panel.steps}
            count={way && <StepCount way={way} />}
            said={[saidOf(way), ...stepsAside.map(({ name }) => name), saidBy(claims, true)]
              .join("\n")
              .trim()}
          >
            {way && (
              <Steps
                key={card.id}
                isOver={first?.is === "end"}
                {...{ way, rest, select, tick, claims, sort, putBack }}
              />
            )}
            <StepsAside steps={stepsAside} {...{ putBack, select }} />
          </Kept>
          {card.todo.length === 0 && <NoStep sort={sort} />}
          <Kept
            {...of}
            name="next"
            title={panel.todo}
            said={[...card.todo, "", ...card.done, "", ...card.aside, saidBy(claims, false)]
              .join("\n")
              .trim()}
          >
            <Tasks
              key={card.id}
              {...{ todo: card.todo, done: card.done, aside: card.aside }}
              label={panel.todo}
              of={null}
              {...{ tick, claims, sort, putBack }}
            />
          </Kept>
          <Sessions {...going} />
          <Links
            title={cli.needs}
            cards={now.cards.filter(({ id }) => card.needs.includes(id))}
            {...links}
          />
          <Links
            title={cli.neededBy}
            cards={now.cards.filter((other) => other.needs.includes(card.id))}
            {...links}
          />
          <Links
            title={cli.doneHere}
            cards={now.cards.filter((other) => other.doneIn === card.id)}
            {...links}
          />
          <Links title={web.under} cards={spot.under} {...links} />
          {(card.dir || card.branch) && (
            <section className="folder">
              <h3>{web.folder}</h3>
              <p>{card.dir}</p>
              {card.branch && <p className="small">{card.branch}</p>}
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
