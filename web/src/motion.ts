// How the page moves: only to show what has changed, once, and without keeping anyone waiting. Nothing moves when it
// opens, but the arc around the signs of what Claude works on. It is in the styles, as are the colors of a sign, its ring
// and the messages, and what `--shown` hides in a row.
import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";

// It starts at once, and is halfway after a quarter of its time: faster, the eye only sees that it is done.
const EASE = "cubic-bezier(0.3, 0.3, 0.1, 1)";
const isStill = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Where each item is in its list, from the top. The transforms of those that are moving don't count.
type Tops = Map<HTMLElement, number>;
const topsIn = (list: HTMLElement, items: string): Tops =>
  new Map([...list.querySelectorAll<HTMLElement>(items)].map((item) => [item, item.offsetTop]));
// How far an item is from its place, while it moves.
const shiftOf = (item: HTMLElement): number =>
  new DOMMatrixReadOnly(getComputedStyle(item).transform).m42;

// How long it takes, in ms, for others to come, and for some to leave.
type Pace = { opens: number; closes: number };
function glide(before: Tops, now: Tops, { opens, closes }: Pace): void {
  let above = 0; // where the last one that was there already comes from
  const moves = [...now].flatMap(([item, top]) => {
    const was = before.get(item);
    // A new one unfolds from the one above it.
    if (was === undefined) return [{ item, from: above - top, isNew: true }];
    const from = was - top + (was === top ? 0 : shiftOf(item));
    above = top + from;
    return from ? [{ item, from, isNew: false }] : [];
  });
  const isClosing = [...before.keys()].some((item) => !now.has(item)),
    duration = isClosing && !moves.some(({ isNew }) => isNew) ? closes : opens;
  for (const { item, from, isNew } of moves) {
    for (const running of item.getAnimations()) running.cancel();
    item.animate(
      {
        transform: [`translateY(${from}px)`, "none"],
        // It passes over the arrow that was just pressed, which may be pressed again.
        ...(isNew && { "--shown": [0, 1], pointerEvents: ["none", "none"] }),
      },
      { duration, easing: EASE },
    );
  }
}

// What leaves a tree folds back into the one above it, so that the lines aren't cut. It is no longer on the page: a
// picture of it does.
function foldBack(list: HTMLElement, before: Tops, now: Tops, duration: number): void {
  let above = 0;
  for (const [item, top] of before) {
    const stays = now.get(item);
    if (stays !== undefined) {
      above = stays;
      continue;
    }
    const picture = document.createElement("div");
    picture.className = "leaving";
    picture.inert = true;
    picture.style.top = `${top}px`;
    picture.append(item.cloneNode(true));
    list.append(picture);
    const leaves = picture.animate(
      { transform: ["none", `translateY(${above - top}px)`], "--shown": [1, 0] },
      { duration, easing: EASE },
    );
    leaves.addEventListener("finish", () => picture.remove());
  }
}

// In a list, what comes, leaves or changes place takes the others along: they slide to where they are now. It looks
// at the page rather than at what React draws, since React Aria draws its rows later than the list they are in. The
// list must have a position, for the places to be counted from its top. One that shows another card must be another
// list, with a key: what it held wouldn't be compared.
export function useGlide(
  list: RefObject<HTMLElement | null>,
  items: string,
  { opens, closes, isTree = false }: Pace & { isTree?: boolean },
): void {
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    let tops: Tops = new Map();
    const look = (): void => {
      tops = topsIn(box, items);
    };
    const changes = new MutationObserver(() => {
      const before = tops;
      look();
      if (!before.size || isStill()) return;
      glide(before, tops, { opens, closes });
      if (isTree) foldBack(box, before, tops, closes);
    });
    // Another density, or a narrower page: the places change, and nothing is to be shown.
    const sizes = new ResizeObserver(look);
    // Not before the page is drawn: until then the rows come one after the other, and would push those below.
    const opening = requestAnimationFrame(() => {
      look();
      changes.observe(box, { childList: true, subtree: true });
      sizes.observe(box);
    });
    return () => {
      cancelAnimationFrame(opening);
      changes.disconnect();
      sizes.disconnect();
    };
  }, [list, items, opens, closes, isTree]);
}

const PASSING = 400; // ms
// Another card takes the place of the one before: it comes in from the side of the list. Going from one to the next with the arrows, none does: the
// page would flicker.
export function useComeIn(box: RefObject<HTMLElement | null>, card: string): void {
  const last = useRef({ card, at: 0 });
  useLayoutEffect(() => {
    if (last.current.card === card) return;
    const at = performance.now(),
      isPassing = at - last.current.at < PASSING;
    last.current = { card, at };
    if (!isPassing && !isStill())
      box.current?.animate(
        { opacity: [0, 1], transform: ["translateX(-1.5rem)", "none"] },
        { duration: 300, easing: EASE },
      );
  }, [box, card]);
}

// The arcs start when Claude does, each at its own time. They go around together all the same: six sessions make one
// movement, and not six.
export function keepLapsTogether(): void {
  document.addEventListener("animationstart", ({ animationName, target }) => {
    if (animationName !== "lap" || !(target instanceof Element)) return;
    for (const running of target.getAnimations({ subtree: true }))
      if (running instanceof CSSAnimation && running.animationName === "lap") running.startTime = 0;
  });
}

// What the person has just changed doesn't light up: they know. The server tells it a moment later.
const OWN = 1000; // ms
let changed = -OWN;
export function noteOwnChange(): void {
  changed = performance.now();
}

// A part of a card lights up when what it says has changed, but not when it is another card's.
export function useLight<Part extends HTMLElement>(
  card: string,
  said: string,
): RefObject<Part | null> {
  const part = useRef<Part>(null),
    last = useRef({ card, said });
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { card, said };
    if (before.card !== card || before.said === said) return;
    if (performance.now() - changed < OWN) return;
    const around = "0 0 0 0.625rem",
      lit = {
        background: "var(--lit)",
        boxShadow: `${around} var(--lit)`,
        borderRadius: "var(--box)",
      };
    part.current?.animate(
      [
        lit,
        { ...lit, offset: 0.4 },
        { ...lit, background: "transparent", boxShadow: `${around} transparent` },
      ],
      { duration: 2000 },
    );
  }, [card, said]);
  return part;
}

// Once the marker of a way has gone to another step, the name of that step comes in.
export function useNewStep(name: RefObject<HTMLElement | null>, at: number): void {
  const last = useRef(at);
  useLayoutEffect(() => {
    if (last.current === at) return;
    last.current = at;
    if (!isStill())
      name.current?.animate(
        { opacity: [0, 1] },
        { duration: 500, delay: 350, easing: "ease-out", fill: "backwards" },
      );
  }, [name, at]);
}
