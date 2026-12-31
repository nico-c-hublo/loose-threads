// The box of a step or of a task. Only the box ticks it: a line has links in it, and is read more than it is
// ticked.
import type { ReactNode } from "react";
import type { Tickable } from "../../src/card.ts";
import { unmarked } from "./blocks.ts";

export type Tick = (what: Tickable, done: boolean) => void;

type Shown = {
  className: string;
  what: Tickable;
  done: boolean;
  tick: Tick;
  children?: ReactNode;
};
export function TickBox({ className, what, done, tick, children }: Shown) {
  return (
    <button
      className={className}
      role="checkbox"
      aria-checked={done}
      aria-label={unmarked("step" in what ? what.step : what.task)}
      onClick={() => tick(what, !done)}
    >
      {children}
    </button>
  );
}
