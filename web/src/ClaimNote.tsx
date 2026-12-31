// What a model says of a step or of a task, under it: that it looks done, with the words that show it, or that it may no
// longer matter. The person says whether it is so.
import type { MouseEvent } from "react";
import type { KeptClaim } from "../../src/card.ts";
import { unmarked } from "./blocks.ts";
import { isAlone } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { useWords } from "./words.ts";

type Shown = { claim: KeptClaim | null } & Pick<Claims, "accept" | "refuse">;
export function ClaimNote({ claim, accept, refuse }: Shown) {
  const { web } = useWords();
  if (!claim) return null;
  const { what, is, quote, isSure, missing } = claim,
    name = unmarked("step" in what ? what.step : what.task),
    isGivenUp = is === "aside",
    yes = isGivenUp ? web.putAside : web.isRight,
    no = isGivenUp ? web.stillMatters : web.notYet;
  // The buttons leave with the note: the keyboard goes on from what it is about.
  function sayNo({ currentTarget }: MouseEvent<HTMLElement>): void {
    const row = currentTarget.closest<HTMLElement>("[role=row]"),
      box = currentTarget.closest("li")?.querySelector("button");
    (row ?? box)?.focus({ preventScroll: true });
    if (claim) refuse(claim);
  }
  return (
    <div className={isAlone(claim) ? "claim alone" : `claim ${is}`}>
      <b>{isAlone(claim) ? web.tickedAlone : isGivenUp ? web.looksAside : web.looksDone(isSure)}</b>
      {quote && <q>{quote}</q>}
      {missing && <span>{web.toCheck(missing)}</span>}
      <span>
        {!isAlone(claim) && (
          <button className="link" aria-label={`${yes}, ${name}`} onClick={() => accept(claim)}>
            {yes}
          </button>
        )}
        <button className="link" aria-label={`${no}, ${name}`} onClick={sayNo}>
          {no}
        </button>
      </span>
    </div>
  );
}
