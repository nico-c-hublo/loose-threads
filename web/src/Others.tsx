// What else can be done with a thread, behind three dots: open it elsewhere, or say where it stands.
import { useRef } from "react";
import type { ReactNode } from "react";
import {
  Button,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
  SubmenuTrigger,
} from "react-aria-components";
import { Check, CheckCheck, ChevronRight, Ellipsis, Play } from "lucide-react";
import { PRIORITIES, TYPES, isClosed, isPriority, isType } from "../../src/card.ts";
import type { Card, Decision, Priority, Type } from "../../src/card.ts";
import { placeOf, prioritiesOf } from "../../src/tree.ts";
import { ICONS, TYPE_ICONS } from "./Knot.tsx";
import { useWords } from "./words.ts";

// The three places, each with the thread that has it: choosing one that is taken puts this thread there instead.
type Places = { card: Card; cards: Card[]; prioritize: (place: Priority | null) => void };
function PriorityMenu({ card, cards, prioritize }: Places) {
  const { web } = useWords(),
    held = prioritiesOf(cards),
    mine = placeOf(cards, card);
  return (
    <SubmenuTrigger>
      <MenuItem textValue={[web.priority, mine].filter(Boolean).join(" ")}>
        {web.priority}
        <small>{mine}</small>
        <ChevronRight aria-hidden="true" />
      </MenuItem>
      <Popover className="menu under places" offset={2} crossOffset={-6}>
        <Menu
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[mine ?? 0]}
          onSelectionChange={(keys) => {
            const [place] = keys === "all" ? [] : keys;
            if (place !== (mine ?? 0)) prioritize(isPriority(place) ? place : null);
          }}
        >
          <MenuSection aria-label={web.priority}>
            {PRIORITIES.map((place) => {
              const title = held[place - 1]?.title;
              return (
                <MenuItem key={place} id={place} textValue={`${place}, ${title ?? web.free}`}>
                  <strong>{place}</strong>
                  <span className={title === undefined ? "free" : ""}>{title ?? web.free}</span>
                  {place === mine && <Check aria-hidden="true" />}
                </MenuItem>
              );
            })}
          </MenuSection>
          {mine !== null && (
            <>
              <Separator />
              <MenuItem id={0}>{web.noPlace}</MenuItem>
            </>
          )}
        </Menu>
      </Popover>
    </SubmenuTrigger>
  );
}

// What the thread is for, each with the icon of its sign.
export const EXPLORATION = "exploration"; // which a card says by having no type
type Typed = { card: Card; setType: (type: Type | null) => void };
function TypeMenu({ card, setType }: Typed) {
  const { web } = useWords(),
    now = card.type ?? EXPLORATION;
  return (
    <SubmenuTrigger>
      <MenuItem textValue={`${web.type}, ${web.types[now]}`}>
        {web.type}
        <small>{web.types[now]}</small>
        <ChevronRight aria-hidden="true" />
      </MenuItem>
      <Popover className="menu under" offset={2} crossOffset={-6}>
        <Menu
          aria-label={web.type}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[now]}
          onSelectionChange={(keys) => {
            const [type] = keys === "all" ? [] : keys;
            if (type !== undefined && type !== now) setType(isType(type) ? type : null);
          }}
        >
          {([EXPLORATION, ...TYPES] as const).map((type) => {
            const Icon = TYPE_ICONS[type];
            return (
              <MenuItem key={type} id={type} textValue={web.types[type]}>
                <Icon aria-hidden="true" />
                <span>{web.types[type]}</span>
                {type === now && <Check aria-hidden="true" />}
              </MenuItem>
            );
          })}
        </Menu>
      </Popover>
    </SubmenuTrigger>
  );
}

// What the person can say of where the thread stands. Two lines or fewer aren't worth a menu of their own.
function StatusMenu({ card, children }: { card: Card; children: ReactNode[] }) {
  const { panel } = useWords(),
    now = panel.standing[card.status];
  if (children.length < 3) return children;
  return (
    <SubmenuTrigger>
      <MenuItem textValue={`${panel.status}, ${now}`}>
        {panel.status}
        <small>{now}</small>
        <ChevronRight aria-hidden="true" />
      </MenuItem>
      <Popover className="menu under" offset={2} crossOffset={-6}>
        <Menu aria-label={panel.status}>{children}</Menu>
      </Popover>
    </SubmenuTrigger>
  );
}

// Opens a window, which gives the keyboard back once it is closed.
export type Asking = (back: () => void) => void;
type Shown = Places &
  Typed & {
    start: (() => void) | null; // null when it is beside the menu already
    edit: () => void;
    decisions: Decision[];
    decide: (status: Decision, back: () => void) => void; // it may ask about what is left first
    canHaveType: boolean;
    sayDoneIn: Asking;
    moveElsewhere: Asking;
    noteUnder: Asking;
    sketch: (() => void) | null; // null when there is nothing to put in order
  };
export function Others({
  start,
  edit,
  decisions,
  decide,
  canHaveType,
  setType,
  sayDoneIn,
  moveElsewhere,
  noteUnder,
  sketch,
  ...places
}: Shown) {
  const { web, panel } = useWords(),
    dots = useRef<HTMLButtonElement>(null),
    back = (): void => dots.current?.focus();
  const names: Record<Decision, string> = {
    active: places.card.status === "idea" ? web.begin : web.goOn,
    paused: web.pause,
    done: web.end,
    aside: web.setAside,
  };
  const item = (one: Decision) => {
    const Icon = one === "active" ? Play : ICONS[one];
    return (
      <MenuItem key={one} textValue={names[one]} onAction={() => decide(one, back)}>
        <Icon aria-hidden="true" />
        {names[one]}
      </MenuItem>
    );
  };
  const standings = [
    ...decisions.filter((one) => one !== "aside").map(item),
    // One that is done already may have been done elsewhere: the person can say so later.
    ...(places.card.status === "aside"
      ? []
      : [
          <MenuItem key="elsewhere" textValue={web.doneElsewhere} onAction={() => sayDoneIn(back)}>
            <CheckCheck aria-hidden="true" />
            {web.doneElsewhere}
          </MenuItem>,
        ]),
    ...(decisions.includes("aside") ? [item("aside")] : []),
  ];
  return (
    <MenuTrigger>
      <Button ref={dots} className="others" aria-label={web.others}>
        <Ellipsis />
      </Button>
      <Popover className="menu" placement="bottom start" offset={6}>
        <Menu>
          <MenuSection aria-label={panel.open}>
            {start && <MenuItem onAction={start}>{web.newSession}</MenuItem>}
            <MenuItem onAction={edit}>{web.edit}</MenuItem>
            {sketch && (
              <MenuItem textValue={web.sketch} onAction={sketch}>
                {web.sketch}
              </MenuItem>
            )}
          </MenuSection>
          <Separator />
          <MenuSection aria-label={panel.status}>
            <StatusMenu card={places.card}>{standings}</StatusMenu>
            {canHaveType && <TypeMenu card={places.card} setType={setType} />}
            {!isClosed(places.card) && <PriorityMenu {...places} />}
          </MenuSection>
          <Separator />
          <MenuItem onAction={() => moveElsewhere(back)}>{web.move}</MenuItem>
          <MenuItem onAction={() => noteUnder(back)}>{web.noteUnder}</MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
