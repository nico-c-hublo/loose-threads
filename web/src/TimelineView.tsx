// The timeline: one line for each project, which chooses it. Folded, the projects only.
import type { CSSProperties } from "react";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import type { Timeline } from "./timeline.ts";
import { useDay, useWords } from "./words.ts";

type Shown = {
  timeline: Timeline;
  project: string | null; // the id of the one chosen, null for the threads that are in none
  colorOf: (project: string | null) => CSSProperties;
  choose: (project: string | null) => void;
  folded: boolean;
  fold: (folded: boolean) => void;
};
export function TimelineView({ timeline: { from, strands, weeks }, project, ...rest }: Shown) {
  const { web, cli } = useWords(),
    day = useDay();
  if (rest.folded)
    return (
      <section>
        <div className="top">
          <h2>{web.projects}</h2>
          <button className="button" aria-expanded={false} onClick={() => rest.fold(false)}>
            <ChevronsUpDown aria-hidden="true" />
            {web.unfoldTimeline}
          </button>
        </div>
        <div className="projects">
          {strands.map(({ project: one, count }) => {
            const id = one?.id ?? null;
            return (
              <button
                key={id}
                className="button"
                style={rest.colorOf(id)}
                aria-pressed={id === project}
                onClick={() => rest.choose(id)}
              >
                <i aria-hidden="true" />
                {one?.title ?? cli.noProject}
                <span className="count" title={web.sessions(count)}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <section>
      <div className="top">
        <h2>{web.since(day(from))}</h2>
        <button
          className="button"
          aria-expanded
          aria-label={`${web.foldSide}, ${web.since(day(from))}`}
          onClick={() => rest.fold(true)}
        >
          <ChevronsDownUp aria-hidden="true" />
          {web.foldSide}
        </button>
      </div>
      <p className="small">{web.marks}</p>
      <div className="timeline">
        {strands.map(({ project: one, marks, count }) => {
          const id = one?.id ?? null,
            [first, last] = [marks[0], marks.at(-1)];
          return (
            <button
              key={id}
              className="strand"
              style={rest.colorOf(id)}
              aria-pressed={id === project}
              onClick={() => rest.choose(id)}
            >
              <span>{one?.title ?? cli.noProject}</span>
              <span className="run" aria-hidden="true">
                {first && last && (
                  <i
                    className="thread"
                    style={{ left: `${first.at}%`, right: `${100 - last.at}%` }}
                  />
                )}
                {marks.map((mark) => (
                  <i
                    key={mark.day}
                    className="mark"
                    style={{
                      left: `${mark.at}%`,
                      height: `${Math.min(100, 23 + mark.count * 11.5)}%`,
                    }}
                    title={web.onDay(day(mark.day), web.sessions(mark.count))}
                  />
                ))}
              </span>
              <span className="count" title={web.sessions(count)}>
                {count}
              </span>
            </button>
          );
        })}
        <div className="weeks" aria-hidden="true">
          <span />
          <span>
            {weeks.map((week) => (
              <em key={week.day} style={{ left: `${week.at}%` }}>
                {day(week.day)}
              </em>
            ))}
          </span>
        </div>
      </div>
    </section>
  );
}
