// What Claude would write on a card that was only noted, from the moment it is asked until the person says what becomes of it.
// Nothing of it is on the card before that. It is the same on both pages.
import { useRef, useState } from "react";
import { FilePen, TriangleAlert, Undo2, X } from "lucide-react";
import type { KeptSketch, Sketch } from "../../src/card.ts";
import { LONGEST_NOTE, noteIn } from "../../src/noted.ts";
import { unmarked } from "./blocks.ts";
import { Knot, TYPE_ICONS } from "./Knot.tsx";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import { useWords } from "./words.ts";

// What the person makes of it. `keep` is given the steps that they don't want or, for an epic, the threads, by their place.
// `ask` is null where Claude can't be asked.
export type Sketching = {
  keep: (at: string, dropped: number[]) => Promise<unknown>;
  ask: ((wish: string) => Promise<unknown>) | null;
  leave: () => Promise<unknown>;
};

const PACE = { opens: 300, closes: 300 };
// A step or a thread, which can be left out, and taken back.
type Offered = { name: string; detail: string; tasks: string[]; isThread: boolean };
type One = Offered & { isOut: boolean; turn: () => void };
function Part({ name, detail, tasks, isThread, isOut, turn }: One) {
  const { web } = useWords(),
    does = isOut ? web.takeOne(unmarked(name)) : web.dropOne(unmarked(name));
  return (
    <li className={isOut ? "out" : undefined}>
      {isThread ? <Knot kind="idea" /> : <i className="tick" />}
      <b>
        <Said text={name} />
      </b>
      {!isOut && detail && (
        <p>
          <Said text={detail} />
        </p>
      )}
      {!isOut && <Lines tasks={tasks} />}
      <button className="drop" aria-label={does} title={does} onClick={turn}>
        {isOut ? <Undo2 aria-hidden="true" /> : <X aria-hidden="true" />}
      </button>
    </li>
  );
}
const Lines = ({ tasks }: { tasks: string[] }) =>
  tasks.length > 0 && (
    <ul>
      {tasks.map((task) => (
        <li key={task}>
          <Said text={task} />
        </li>
      ))}
    </ul>
  );

// Where the person says what has to change. What was proposed stays above, for them to look at.
type Wishing = { ask: (wish: string) => void; isAsking: boolean; cancel: () => void };
function Wish({ ask, isAsking, cancel }: Wishing) {
  const { web, panel } = useWords(),
    [text, setText] = useState(""),
    wish = noteIn(text);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (wish && !isAsking) ask(wish);
      }}
    >
      <textarea
        autoFocus
        aria-label={web.wish}
        placeholder={web.wish}
        maxLength={LONGEST_NOTE}
        value={text}
        onChange={({ target }) => setText(target.value)}
      />
      <div className="go">
        <button className="main wide" aria-disabled={!wish || isAsking}>
          {web.askAgain}
        </button>
        <button type="button" className="link" onClick={cancel}>
          {panel.cancel}
        </button>
      </div>
    </form>
  );
}

type Ready = Sketching & { at: string; sketch: Sketch };
function Proposed({ at, sketch, keep, ask, leave }: Ready) {
  const { web, panel } = useWords(),
    list = useRef<HTMLOListElement>(null),
    [out, setOut] = useState<readonly number[]>([]),
    [isWishing, setWishing] = useState(false),
    [isSending, setSending] = useState(false),
    { question, type, steps, todo, threads } = sketch,
    isEpic = threads.length > 0,
    Icon = type && TYPE_ICONS[type];
  useGlide(list, ":scope > li", PACE);
  const parts: Offered[] = isEpic
      ? threads.map((one) => ({ name: one.title, detail: one.question, tasks: [], isThread: true }))
      : steps.map((step) => ({ ...step, isThread: false })),
    isEmpty = out.length === parts.length && !todo.length;
  // One answer at a time: it shows that it was heard until the card has changed.
  function send(act: () => Promise<unknown>): void {
    if (isSending) return;
    setSending(true);
    void act().finally(() => setSending(false));
  }
  return (
    <section className="sketch">
      <h3>
        <FilePen aria-hidden="true" />
        {web.sketched}
      </h3>
      <p className="soft">{web.notOnCard}</p>
      {type && Icon && (
        <p className="typed">
          <Icon aria-hidden="true" />
          {web.types[type]}
        </p>
      )}
      {question && (
        <>
          <h4>{panel.question}</h4>
          <p>
            <Said text={question} />
          </p>
        </>
      )}
      {parts.length > 0 && (
        <>
          <h4>{isEpic ? web.threadsUnder : panel.steps}</h4>
          <ol ref={list} className={isEpic ? "steps ideas" : "steps"}>
            {parts.map((part, n) => (
              <Part
                key={part.name}
                {...part}
                isOut={out.includes(n)}
                turn={() => setOut(out.includes(n) ? out.filter((one) => one !== n) : [...out, n])}
              />
            ))}
          </ol>
        </>
      )}
      {todo.length > 0 && (
        <>
          <h4>{panel.todo}</h4>
          <Lines tasks={todo} />
        </>
      )}
      {isWishing && ask ? (
        <Wish
          ask={(wish) => send(() => ask(wish))}
          isAsking={isSending}
          cancel={() => setWishing(false)}
        />
      ) : (
        <div className="go">
          <button
            className="main wide"
            aria-disabled={isSending || isEmpty}
            onClick={() => {
              if (!isEmpty) send(() => keep(at, [...out]));
            }}
          >
            {web.keepSketch}
          </button>
          <span className="rest">
            {ask && (
              <button className="link" onClick={() => setWishing(true)}>
                {web.otherwise}
              </button>
            )}
            <button className="link" aria-disabled={isSending} onClick={() => send(leave)}>
              {web.leaveSketch}
            </button>
          </span>
        </div>
      )}
    </section>
  );
}

export function SketchPart({ kept, ...acts }: Sketching & { kept: KeptSketch }) {
  const { web } = useWords(),
    { ask, leave } = acts;
  if (kept.is === "ready")
    return <Proposed key={kept.at} at={kept.at} sketch={kept.sketch} {...acts} />;
  const isAsked = kept.is === "asked";
  return (
    <section className={isAsked ? "sketch asked" : "sketch"} role="status">
      <h3>
        {isAsked ? <FilePen aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
        {isAsked ? web.sketching : web.sketchFailed}
      </h3>
      {!isAsked && kept.why && <p className="soft">{kept.why}</p>}
      <div className="go">
        {!isAsked && ask && (
          <button className="main wide" onClick={() => void ask(kept.wish)}>
            {web.tryAgain}
          </button>
        )}
        <button className="link" onClick={() => void leave()}>
          {isAsked ? web.stopSketch : web.leaveSketch}
        </button>
      </div>
    </section>
  );
}
