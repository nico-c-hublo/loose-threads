// The way of a thread in the tree, under its title: a stop for each step, a marker on the one it is at, and the name
// of that one.
import { useRef } from "react";
import type { Way } from "../../src/steps.ts";
import { useNewStep } from "./motion.ts";
import { useWayName } from "./way.ts";

export function MiniWay({ way }: { way: Way }) {
  const { steps, at } = way,
    name = useWayName()(way),
    said = useRef<HTMLSpanElement>(null);
  useNewStep(said, at);
  return (
    <span className="way">
      <span
        className="mini"
        style={{ "--count": steps.length, "--at": Math.min(at, steps.length - 1) }}
        aria-hidden="true"
      >
        {steps.map(({ done }, n) => (
          <i key={n} className={done ? "past" : ""} style={{ "--n": n }} />
        ))}
        <i className="marker" />
      </span>
      <span ref={said} className="name" title={name}>
        {name}
      </span>
    </span>
  );
}
