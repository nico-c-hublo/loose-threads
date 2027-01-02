// What the person can say of a thread without opening it: where it stands, what it is for, and which of the three places it has.
// What is chosen shows at once, then the window leaves.
import { useState } from "react";
import type { ComponentType, ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  FilePen,
  FolderInput,
  List,
  PenLine,
  Play,
  SquareTerminal,
} from "lucide-react";
import { PRIORITIES, TYPES, canSketch, isClosed } from "../../../src/card.ts";
import type { Card, Decision } from "../../../src/card.ts";
import { placeOf, spotOf } from "../../../src/tree.ts";
import { unmarked } from "../blocks.ts";
import { ICONS, Knot, TYPE_ICONS } from "../Knot.tsx";
import { canHaveType, decisionsFor } from "../moves.ts";
import { useStand } from "../Stop.tsx";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import type { Seen } from "./lists.ts";
import type { Start } from "./sessions.ts";
import { Sheet } from "./Sheet.tsx";

type Icon = ComponentType<{ "aria-hidden": "true" }>;
export type Option<Key> = { key: Key; name: string; Icon?: Icon };
type Choosing<Key> = {
  title: string;
  options: Option<Key>[];
  now: Key | null; // null when it is none of them
  choose: (key: Key) => void;
};
// A few choices beside one another, one of which is the one that is so.
export function Choices<Key extends string | number>({
  title,
  options,
  now,
  choose,
}: Choosing<Key>) {
  return (
    <div className="choices" role="group" aria-label={title}>
      {options.map(({ key, name, Icon }) => (
        <button key={key} aria-pressed={key === now} onClick={() => choose(key)}>
          {Icon && <Icon aria-hidden="true" />}
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 aria-hidden="true">{title}</h3>
    {children}
  </section>
);

const DECISIONS: readonly Decision[] = ["active", "paused", "done", "aside"];
// Long enough to see what was chosen.
const SEEN = 140; // ms
type Shown = {
  card: Card;
  seen: Seen;
  doing: Doing;
  open: (() => void) | null; // null when its card shows already
  start: Start | null;
  begin: () => void;
  note: () => void;
  move: () => void;
  // One place up or down among those that are beside it, null where they aren't seen in their order.
  nudge: Record<"up" | "down", (() => void) | undefined> | null;
  close: () => void;
};
export function MenuSheet({
  card,
  seen,
  doing,
  open,
  start,
  begin,
  note,
  move,
  nudge,
  close,
}: Shown) {
  const { web, phone, panel, cli } = useWords(),
    standOf = useStand(),
    { kinds, ways, trees, now } = seen,
    [chosen, choose] = useState<string | number | null>(null),
    spot = spotOf(trees, card.id),
    under = spot?.under ?? [],
    project = spot?.project ?? null,
    kind = kinds.get(card.id) ?? card.status,
    place = placeOf(now.cards, card);
  // Once only: a second one would be about a thread that has just changed.
  function then(key: string | number, act: () => void): void {
    if (chosen !== null) return;
    choose(key);
    setTimeout(() => {
      close();
      act();
    }, SEEN);
  }
  const decisions = decisionsFor(card, under, []);
  const statuses = DECISIONS.filter((one) => one === card.status || decisions.includes(one)).map(
    (key) => ({ key, name: panel.standing[key], Icon: key === "active" ? Play : ICONS[key] }),
  );
  const types = (["exploration", ...TYPES] as const).map((key) => ({
    ...{ key, name: web.types[key], Icon: TYPE_ICONS[key] },
  }));
  const places = [
    ...PRIORITIES.map((key): Option<number> => ({ key, name: String(key) })),
    { key: 0, name: web.noPlace },
  ];
  const of = <Key extends string | number>(options: Option<Key>[], now: Key | null): Key | null =>
    options.find(({ key }) => key === chosen)?.key ?? now;
  return (
    <Sheet
      title={unmarked(card.title)}
      sign={<Knot kind={kind} card={card} />}
      said={[standOf({ card, project, kind }, now.today), project?.title ?? cli.noProject].join(
        " · ",
      )}
      from="below"
      close={close}
    >
      <Part title={panel.status}>
        <Choices
          title={panel.status}
          options={statuses}
          now={of(statuses, card.status === "idea" ? null : card.status)}
          choose={(status) =>
            status === card.status
              ? close()
              : then(status, () => doing.decide(card, status, ways.get(card.id) ?? null))
          }
        />
      </Part>
      {canHaveType(card, under) && (
        <Part title={web.type}>
          <Choices
            title={web.type}
            options={types}
            now={of(types, card.type ?? "exploration")}
            choose={(type) =>
              type === (card.type ?? "exploration")
                ? close()
                : then(type, () => doing.setType(card, type === "exploration" ? null : type))
            }
          />
        </Part>
      )}
      {!isClosed(card) && (
        <Part title={web.priority}>
          <Choices
            title={web.priority}
            options={places}
            now={of(places, place ?? 0)}
            choose={(key) =>
              key === (place ?? 0)
                ? close()
                : then(key, () =>
                    doing.prioritize(card, PRIORITIES.find((one) => one === key) ?? null),
                  )
            }
          />
        </Part>
      )}
      <ul className="apart">
        {open && (
          <li>
            <button className="choice" onClick={open}>
              <List aria-hidden="true" />
              <span>{phone.openCard}</span>
            </button>
          </li>
        )}
        {start && (
          <li>
            <button className="choice" aria-haspopup="dialog" onClick={begin}>
              <SquareTerminal aria-hidden="true" />
              <span>{phone.startOn(start.on)}</span>
            </button>
          </li>
        )}
        {now.startsOn && canSketch(card) && !now.sketches?.[card.id] && (
          <li>
            <button
              className="choice"
              onClick={() => {
                close();
                void doing.sketch(card, "", open === null);
              }}
            >
              <FilePen aria-hidden="true" />
              <span>{web.sketch}</span>
            </button>
          </li>
        )}
        {/* An idea that is only a note is written again instead, on its card. */}
        {!isClosed(card) && card.status !== "idea" && (
          <li>
            <button className="choice" onClick={note}>
              <PenLine aria-hidden="true" />
              <span>{phone.noteHere}</span>
            </button>
          </li>
        )}
        <li>
          <button className="choice" aria-haspopup="dialog" onClick={move}>
            <FolderInput aria-hidden="true" />
            <span>{web.move}</span>
          </button>
        </li>
        {(
          [
            ["up", ArrowUp],
            ["down", ArrowDown],
          ] as const
        ).map(
          ([by, Icon]) =>
            nudge?.[by] && (
              <li key={by}>
                <button className="choice" onClick={nudge[by]}>
                  <Icon aria-hidden="true" />
                  <span>{phone.nudge[by]}</span>
                </button>
              </li>
            ),
        )}
      </ul>
    </Sheet>
  );
}
