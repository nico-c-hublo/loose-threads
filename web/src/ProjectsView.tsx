// Every project: its name and what is to be done there on the left, its days on the right, on the same rows.
import type { Resume } from "./resume.ts";
import type { Timeline } from "./timeline.ts";
import { useDay, useWords } from "./words.ts";

type Choose = (project: string | null) => void;
type Shown = { timeline: Timeline; resume: Resume; choose: Choose };
export function ProjectsView({ timeline: { strands }, resume, choose }: Shown) {
  const { web, cli } = useWords();
  return (
    <ul className="projects">
      {strands.map(({ project, count }) => {
        const id = project?.id ?? null,
          here = (one: Resume["yours"][number]): boolean => (one.project?.id ?? null) === id,
          yours = resume.yours.filter(here).length;
        return (
          <li key={id}>
            <button onClick={() => choose(id)}>
              <span>{project?.title ?? cli.noProject}</span>
              {yours > 0 ? (
                <small className="yours">{web.toYou(yours)}</small>
              ) : (
                resume.busy.some(here) && <small>{web.kinds.busy}</small>
              )}
              <span className="unseen">{web.sessions(count)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const SCALE = 6; // sessions in a day, at least, for the tallest mark: one or two must not look like many

// The names on the left say the rest to those who don't see it.
export function DaysView({ timeline: { strands, weeks }, choose }: Omit<Shown, "resume">) {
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
