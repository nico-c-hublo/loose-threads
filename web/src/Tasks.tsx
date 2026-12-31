// The tasks of a card or of a step: those to do, which can be dragged, then those that are done and those that were set
// aside, each in the order in which they are written.
import { useEffect, useRef } from "react";
import type { KeyboardEvent } from "react";
import { Button, GridList, GridListItem, useDragAndDrop } from "react-aria-components";
import type { DropTarget, GridListItemProps } from "react-aria-components";
import { Check, CornerUpRight, GripVertical, Undo2 } from "lucide-react";
import type { TaskAt, Tasks as All, Tickable } from "../../src/card.ts";
import { unmarked } from "./blocks.ts";
import { ClaimNote } from "./ClaimNote.tsx";
import { claimOf } from "./claims.ts";
import type { Claims } from "./claims.ts";
import { beforeWhich, rowsFor } from "./drop.ts";
import { useGlide } from "./motion.ts";
import { Said } from "./Said.tsx";
import type { Sort } from "./sort.ts";
import { TickBox } from "./TickBox.tsx";
import type { Tick } from "./TickBox.tsx";
import { useWords } from "./words.ts";

// The row, which react-aria makes the one to drag. Nobody can select the text of what can be dragged: only the handle can
// be, and the row hears it from there.
const still: NonNullable<GridListItemProps["render"]> = (row) => <div {...row} draggable={false} />;

// `of` is what their step goes by, null when in none.
type Acting = { of: string | null; tick: Tick; claims: Claims; sort: Sort };
type ToDo = Acting & { todo: string[]; label: string };
function OpenTasks({ todo, label, of, tick, claims, sort }: ToDo) {
  const { web } = useWords(),
    list = useRef<HTMLDivElement>(null),
    rows = rowsFor(todo),
    taskOf = (id: string): TaskAt => ({ task: rows.find((one) => one.id === id)?.said ?? "", of });
  useGlide(list, ".task", { opens: 400, closes: 400 });
  // One that is ticked or dropped elsewhere with the keyboard leaves its place: the keyboard goes on from the one that
  // takes it.
  const leaving = useRef<number | null>(null),
    said = todo.join("\n");
  useEffect(() => {
    const at = leaving.current;
    leaving.current = null;
    if (at === null || document.activeElement !== document.body) return;
    const left = list.current?.querySelectorAll<HTMLElement>("[role=row]") ?? [];
    left[Math.min(at, left.length - 1)]?.focus({ preventScroll: true });
  }, [said]);
  const placeOf = (id: string): number => rows.findIndex((row) => row.id === id);
  function leave(id: string, act: () => void): void {
    leaving.current = placeOf(id);
    act();
  }
  const finish = (id: string): void => leave(id, () => tick(taskOf(id), true));
  // The space bar ticks the one that the keyboard is on: its box is a few arrows further.
  function onKeyDown(event: KeyboardEvent): void {
    const { target, key } = event;
    if (key !== " " || !(target instanceof HTMLElement) || target.role !== "row") return;
    const id = target.dataset["key"];
    if (id === undefined) return;
    event.preventDefault();
    finish(id);
  }
  function land(target: DropTarget, moved = ""): void {
    if (target.type !== "item" || !sort.dragged) return;
    const ids = rows.map(({ id }) => id),
      before = beforeWhich(ids, moved, String(target.key), target.dropPosition === "after");
    if (before === undefined) return;
    sort.put(sort.dragged, { of, before: before === null ? null : taskOf(before).task });
  }
  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ "text/plain": taskOf(String(key)).task })),
    onDragStart: ({ keys: [key] }) => sort.drag(taskOf(String(key))),
    onDragEnd({ keys: [key], dropOperation }) {
      if (dropOperation !== "cancel") leaving.current = placeOf(String(key));
      sort.drag(null);
    },
    getDropOperation: (target) =>
      sort.dragged && target.type === "item" && target.dropPosition !== "on" ? "move" : "cancel",
    onReorder: ({ keys: [key], target }) => land(target, String(key)),
    onInsert: ({ target }) => land(target),
    renderDragPreview: ([item]) => (
      <div className="held">
        <b>{unmarked(item?.["text/plain"] ?? "")}</b>
      </div>
    ),
  });
  return (
    <div onKeyDown={onKeyDown}>
      <GridList
        ref={list}
        aria-label={label}
        className="tasks"
        items={rows}
        dependencies={[tick, claims, sort]}
        dragAndDropHooks={dragAndDropHooks}
      >
        {({ id, said }) => (
          <GridListItem id={id} textValue={unmarked(said)} className="task" render={still}>
            {/* The button is for the keyboard: react-aria lets the pointer go through it. */}
            <span className="handle" draggable>
              <Button slot="drag" className="grip">
                <GripVertical aria-hidden="true" />
              </Button>
            </span>
            <TickBox
              className="box"
              what={{ task: said, of }}
              done={false}
              tick={() => finish(id)}
            />
            <Said text={said} />
            <button
              className="beyond"
              aria-label={web.moveOne(unmarked(said))}
              title={web.move}
              aria-haspopup="dialog"
              onClick={() => sort.ask({ task: said, of })}
            >
              <CornerUpRight aria-hidden="true" />
            </button>
            <ClaimNote
              claim={claimOf(claims, { task: said, of })}
              accept={(claim) => leave(id, () => claims.accept(claim))}
              refuse={claims.refuse}
            />
          </GridListItem>
        )}
      </GridList>
    </div>
  );
}

// Puts back a step or a task that was set aside.
export type PutBack = (what: Tickable) => void;
export function BackButton({ name, back }: { name: string; back: () => void }) {
  const { web } = useWords();
  return (
    <button
      className="beyond"
      aria-label={`${web.putBack}, ${unmarked(name)}`}
      title={web.putBack}
      onClick={back}
    >
      <Undo2 aria-hidden="true" />
    </button>
  );
}

// `label` names the list for those who don't see where it is.
type Shown = Pick<All, "todo"> & Partial<All> & Acting & { label: string; putBack: PutBack };
export function Tasks({ todo, done = [], aside = [], label, putBack, ...acting }: Shown) {
  const { web } = useWords(),
    { of, tick, claims } = acting;
  return (
    <>
      {todo.length > 0 && <OpenTasks {...{ todo, label }} {...acting} />}
      {done.length + aside.length > 0 && (
        <ul className="tasks">
          {rowsFor(done).map(({ id, said }) => (
            <li key={`done ${id}`} className="done">
              <TickBox className="box" what={{ task: said, of }} done tick={tick}>
                <Check strokeWidth={4} aria-hidden="true" />
              </TickBox>
              <Said text={said} />
              <ClaimNote claim={claimOf(claims, { task: said, of }, true)} {...claims} />
            </li>
          ))}
          {rowsFor(aside).map(({ id, said }) => (
            <li key={`aside ${id}`} className="aside">
              <i className="box" />
              <span className="unseen">{web.aside}, </span>
              <Said text={said} />
              <BackButton name={said} back={() => putBack({ task: said, of })} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
