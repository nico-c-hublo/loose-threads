// What to go back to, as the stops of a line: the person's threads first, then those that Claude works on, on
// a branch of their own.
import { daysBetween } from "../../src/dates.ts";
import type { Placed, Resume } from "./resume.ts";
import { useUnfold } from "./unfold.ts";
import { useWords } from "./words.ts";

const SOME = 6; // of the person's threads, before the rest is asked for

type Shown = {
  resume: Resume;
  today: string;
  selected: string | null;
  select: (card: string) => void;
};
export function ResumeView({ resume: { yours, busy, dormant }, today, selected, select }: Shown) {
  const { web, panel, cli } = useWords(),
    isIn = (placed: Placed[]) => placed.some(({ card }) => card.id === selected),
    [whole, setWhole] = useUnfold(selected, isIn(yours.slice(SOME))),
    [awake, wake] = useUnfold(selected, isIn(dormant));
  const stop = ({ card }: Placed, said: string) => (
    <li key={card.id}>
      <button
        className="stop"
        aria-current={card.id === selected || undefined}
        onClick={() => select(card.id)}
      >
        <i className="dot" aria-hidden="true" />
        <b>{card.title}</b>
        <small>{said}</small>
      </button>
    </li>
  );
  const nameOf = ({ project }: Placed): string => project?.title ?? cli.noProject;
  return (
    <>
      {yours.length ? (
        <ul className="route yours" aria-label={web.yours}>
          {yours.slice(0, whole ? undefined : SOME).map((one) => stop(one, nameOf(one)))}
          {yours.length > SOME && (
            <li>
              <button className="stop more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
                {whole ? web.fewer : web.more(yours.length - SOME)}
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p>{panel.waiting(0)}</p>
      )}
      {busy.length > 0 && (
        <>
          {yours.length > 0 && (
            <svg className="turn" viewBox="0 0 44 90" aria-hidden="true">
              <path d="M0 0L44 44V90" />
            </svg>
          )}
          <ul className="route busy" aria-label={web.working}>
            {busy.map((one) => stop(one, web.working))}
          </ul>
        </>
      )}
      {dormant.length > 0 && (
        <div className="asleep">
          <button className="link" aria-expanded={awake} onClick={() => wake(!awake)}>
            {web.dormant(dormant.length)}
          </button>
          {awake && (
            <ul>
              {dormant.map((one) =>
                stop(one, `${nameOf(one)}, ${panel.age(daysBetween(one.card.date, today))}`),
              )}
            </ul>
          )}
        </div>
      )}
    </>
  );
}
