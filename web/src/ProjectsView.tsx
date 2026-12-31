// Every project: its name and whose move it is there on the left, its days and the thread to go back to on the right, on the
// same rows. The person drags a project to its place.
import { Button, GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import { useCalls } from "./calls.ts";
import { beforeWhich } from "./drop.ts";
import { Grip } from "./Grip.tsx";
import { turnOf } from "./kind.ts";
import { toGoBackTo, yoursIn } from "./resume.ts";
import type { Resume } from "./resume.ts";
import { StopButton, StopFace, useStand } from "./Stop.tsx";
import type { Strand, Timeline } from "../../src/timeline.ts";
import { useDay, useWords } from "./words.ts";

type Choose = (project: string | null) => void;
type Select = (card: string) => void;
type RowShown = { strand: Strand; from: string; resume: Resume };
function Row({ strand: { project, marks, count }, from, resume }: RowShown) {
  const { web, cli } = useWords(),
    calls = useCalls(),
    day = useDay(),
    here = toGoBackTo(resume, project?.id ?? null),
    yours = yoursIn(here),
    last = marks.at(-1),
    name = project?.title ?? cli.noProject,
    isCalling = yours.some(({ card }) => calls.has(card.id));
  return (
    <>
      <span className="name" title={name}>
        {name}
      </span>
      <span className="turns">
        {here.some(({ kind }) => kind === "busy") && (
          <small className="busy">{web.kinds.busy}</small>
        )}
        {yours.length > 0 && (
          <small className={isCalling ? "yours calls" : "yours"}>{web.toYou(yours.length)}</small>
        )}
      </span>
      <span className="unseen">
        {web.sessionsSince(count, day(from), last ? day(last.day) : null)}
      </span>
    </>
  );
}

// On a narrow screen, the thread to go back to is under the name of its project: there is no room for what is beside it. This
// button keeps the click from the row, which opens the project.
type NextShown = { project: string | null; resume: Resume; today: string; select: Select };
function Next({ project, resume, today, select }: NextShown) {
  const standOf = useStand(),
    [next] = toGoBackTo(resume, project);
  return (
    next && (
      <div className={["next-stop", turnOf(next.kind)].filter(Boolean).join(" ")}>
        <Button className="stop" onPress={() => select(next.card.id)}>
          <StopFace card={next.card} said={standOf(next, today)} />
        </Button>
      </div>
    )
  );
}

type Shown = {
  timeline: Timeline;
  resume: Resume;
  today: string;
  choose: Choose;
  select: Select;
  put: (project: string, before: string | null) => void;
};
export function ProjectsView({ timeline, choose, put, ...going }: Shown) {
  const { web } = useWords(),
    { strands, from } = timeline,
    { resume, today } = going,
    rows = strands.flatMap((strand) =>
      strand.project ? [{ id: strand.project.id, title: strand.project.title, strand }] : [],
    ),
    loose = strands.find(({ project }) => !project); // it stays last
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": String(key) })),
    getDropOperation: () => "move",
    onReorder({ keys: [moved], target: { key, dropPosition } }) {
      const to = beforeWhich(
        rows.map(({ id }) => id),
        String(moved),
        String(key),
        dropPosition === "after",
      );
      if (to !== undefined) put(String(moved), to);
    },
  });
  return (
    <div className="projects">
      <GridList
        aria-label={web.projects}
        items={rows}
        dependencies={[resume, today]}
        dragAndDropHooks={dragAndDropHooks}
        onAction={(id) => choose(String(id))}
      >
        {({ id, title, strand }) => (
          <GridListItem id={id} textValue={title} className="one">
            <Grip />
            <Row {...{ strand, from, resume }} />
            <Next project={id} {...going} />
          </GridListItem>
        )}
      </GridList>
      {loose && (
        <>
          <button className="one" onClick={() => choose(null)}>
            <Row strand={loose} {...{ from, resume }} />
          </button>
          <Next project={null} {...going} />
        </>
      )}
    </div>
  );
}

const SCALE = 6; // sessions in a day, at least, for the tallest mark: one or two must not look like many

// Beside each project: its days, up to today, then the thread to go back to there, the one that opening the project shows.
type DaysShown = Omit<Shown, "put">;
export function DaysView({
  timeline: { strands, from, days },
  resume,
  today,
  choose,
  select,
}: DaysShown) {
  const { web, cli } = useWords(),
    day = useDay(),
    standOf = useStand(),
    counts = strands.flatMap(({ marks }) => marks.map(({ count }) => count)),
    most = Math.max(SCALE, ...counts),
    rows = strands.map((strand) => ({
      ...strand,
      next: toGoBackTo(resume, strand.project?.id ?? null)[0],
    }));
  return (
    <div className="days" style={{ "--days": days }}>
      <div className="dates" aria-hidden="true">
        <span>
          <small>{day(from)}</small>
          <small>{web.today}</small>
        </span>
        {rows.some(({ next }) => next) && <small>{web.resume}</small>}
      </div>
      <ul aria-label={web.resume}>
        {rows.map(({ project, marks, next }) => (
          <li
            key={project?.id ?? null}
            className={["strand", next && turnOf(next.kind)].filter(Boolean).join(" ")}
            aria-hidden={!next}
          >
            {/* The names on the left say it to those who don't see it. */}
            <span className="lately" aria-hidden="true" onClick={() => choose(project?.id ?? null)}>
              {marks.map((mark) => (
                <i
                  key={mark.day}
                  className="mark"
                  style={{ left: `${mark.at}%`, height: `${15 + (67 * mark.count) / most}%` }}
                  title={web.onDay(day(mark.day), web.sessions(mark.count))}
                />
              ))}
            </span>
            {next && (
              <StopButton
                card={next.card}
                said={standOf(next, today)}
                of={project?.title ?? cli.noProject}
                onClick={() => select(next.card.id)}
              />
            )}
          </li>
        ))}
      </ul>
      <p className="small" aria-hidden="true">
        {web.marks}
      </p>
    </div>
  );
}
