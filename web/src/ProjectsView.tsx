// Every project: its name and what is to be done there on the left, its days on the right, on the same rows. The
// person drags a project to its place.
import { GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import { useCalls } from "./calls.ts";
import { beforeWhich } from "./drop.ts";
import { Grip } from "./Grip.tsx";
import { toGoBackTo, yoursIn } from "./resume.ts";
import type { Resume } from "./resume.ts";
import type { Strand, Timeline } from "../../src/timeline.ts";
import { useDay, useWords } from "./words.ts";

type Choose = (project: string | null) => void;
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

type Shown = {
  timeline: Timeline;
  resume: Resume;
  choose: Choose;
  put: (project: string, before: string | null) => void;
};
export function ProjectsView({ timeline: { strands, from }, resume, choose, put }: Shown) {
  const { web } = useWords(),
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
        dependencies={[resume]}
        dragAndDropHooks={dragAndDropHooks}
        onAction={(id) => choose(String(id))}
      >
        {({ id, title, strand }) => (
          <GridListItem id={id} textValue={title} className="one">
            <Grip />
            <Row {...{ strand, from, resume }} />
          </GridListItem>
        )}
      </GridList>
      {loose && (
        <button className="one" onClick={() => choose(null)}>
          <Row strand={loose} {...{ from, resume }} />
        </button>
      )}
    </div>
  );
}

const SCALE = 6; // sessions in a day, at least, for the tallest mark: one or two must not look like many

// The names on the left say the rest to those who don't see it.
export function DaysView({
  timeline: { strands, weeks },
  choose,
}: Pick<Shown, "timeline" | "choose">) {
  const { web } = useWords(),
    day = useDay(),
    counts = strands.flatMap(({ marks }) => marks.map(({ count }) => count)),
    most = Math.max(SCALE, ...counts);
  return (
    <div className="days" aria-hidden="true">
      <div className="dates">
        <span>
          {weeks.map((week, n) => (
            <em key={week.day} style={{ left: `${week.at}%` }}>
              {n === weeks.length - 1 ? web.today : day(week.day)}
            </em>
          ))}
        </span>
        <small>{web.total}</small>
      </div>
      {strands.map(({ project, marks, count }) => (
        <div
          key={project?.id ?? null}
          className="strand"
          onClick={() => choose(project?.id ?? null)}
        >
          <span>
            {weeks.map((week) => (
              <i key={week.day} className="week" style={{ left: `${week.at}%` }} />
            ))}
            {marks.map((mark) => (
              <i
                key={mark.day}
                className="mark"
                style={{ left: `${mark.at}%`, height: `${15 + (67 * mark.count) / most}%` }}
                title={web.onDay(day(mark.day), web.sessions(mark.count))}
              />
            ))}
          </span>
          <small>{count}</small>
        </div>
      ))}
      <p className="small">{web.marks}</p>
    </div>
  );
}
