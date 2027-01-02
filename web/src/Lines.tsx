// The lines of a tree, drawn on each of its rows: those that pass on their way down, then that of the thread itself, from the one
// before it on the same line, or from its parent when it is the first, and down to the next.
import type { Row } from "./rows.ts";

export function Lines({ row: { first, goesOn }, holds }: { row: Row; holds: boolean }) {
  const depth = goesOn.length - 1;
  return (
    <>
      {goesOn.map((passes, n) => {
        const kind = n < depth ? " past" : first ? " down" : passes ? "" : " up";
        return (
          (passes || (n === depth && !first)) && (
            <i key={n} className={`rail${kind}`} style={{ "--n": n }} />
          )
        );
      })}
      {first && depth > 0 && <i className="branch" style={{ "--n": depth - 1 }} />}
      {holds && <i className="rail stem" style={{ "--n": depth }} />}
    </>
  );
}
