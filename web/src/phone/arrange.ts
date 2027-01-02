// How a thread is put elsewhere in its project with a finger: held for a moment, it can be moved, and it goes where it is let go. Let go
// where it was, its menu opens, as anywhere else. Only the browser's own events can keep the page from scrolling under the finger.
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Gap } from "../gaps.ts";
import { LONG, NEAR } from "./menus.ts";

// Where the finger is: on a thread, or between two of them, `top` from the top of the list. `at` is the line that follows.
export type Target = { is: "on"; id: string } | { is: "gap"; gap: Gap; top: number };
export type Carried = {
  id: string;
  isMoving: boolean; // it has left its place
  target: Target | null;
};
type Arranged = {
  open: (id: string) => void; // its menu
  onto: (id: string, other: string) => boolean; // whether it can be dropped there
  gap: (id: string, at: string | null, wanted: number) => Gap | null; // before the line of a thread, or at the end
  depthOf: (id: string) => number;
  isWith: (id: string, other: string) => boolean; // whether the other one goes where it goes
  step: () => number; // px, from a depth to the next
  drop: (id: string, target: Target) => Promise<unknown>;
};

const EDGE = 64, // px, from the top or the bottom of the list: nearer, it scrolls
  FASTEST = 14; // px for each image
const lineOf = (target: EventTarget | null): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>("li[data-card]") : null;

// What is under the finger, as it goes: the sign of the thread and its title.
function pictureOf(line: HTMLElement): HTMLElement {
  const picture = document.createElement("div");
  picture.className = "carried";
  picture.inert = true;
  for (const part of [".signed .knot", ".stop b"])
    picture.append(line.querySelector(part)?.cloneNode(true) ?? "");
  document.body.append(picture);
  return picture;
}

type Finger = { x: number; y: number };
export function useArrange(
  list: RefObject<HTMLElement | null>,
  arranged: Arranged,
): Carried | null {
  const [carried, carry] = useState<Carried | null>(null),
    latest = useRef(arranged);
  useEffect(() => {
    latest.current = arranged;
  });
  useEffect(() => {
    const box = list.current,
      view = box?.closest<HTMLElement>(".view");
    if (!box || !view) return;
    let held: { id: string; line: HTMLElement; from: Finger; isLifted: boolean } | null = null,
      picture: HTMLElement | null = null,
      finger: Finger = { x: 0, y: 0 },
      target: Target | null = null,
      timer: ReturnType<typeof setTimeout> | undefined,
      frame = 0;

    const targetNow = (id: string): Target | null => {
      const { onto, gap, depthOf, isWith, step } = latest.current,
        lines = [...box.querySelectorAll<HTMLElement>(":scope > li[data-card]")]
          .map((line) => ({ id: line.dataset["card"] ?? "", place: line.getBoundingClientRect() }))
          .filter((line) => !isWith(id, line.id)),
        over = lines.find(({ place }) => finger.y >= place.top && finger.y < place.bottom);
      const part = over ? (finger.y - over.place.top) / over.place.height : 0;
      if (over && onto(id, over.id) && part > 0.28 && part < 0.72) return { is: "on", id: over.id };
      const at = over
        ? lines.indexOf(over) + (part < 0.5 ? 0 : 1)
        : lines.filter(({ place }) => place.top < finger.y).length;
      const wanted = depthOf(id) + Math.round((finger.x - (held?.from.x ?? finger.x)) / step()),
        found = gap(id, lines[at]?.id ?? null, wanted);
      if (!found) return null;
      const edge = lines[at]?.place.top ?? lines[at - 1]?.place.bottom ?? 0;
      return { is: "gap", gap: found, top: edge - box.getBoundingClientRect().top };
    };
    // The list scrolls under a finger that stays near its edge.
    function follow(): void {
      if (!held || !picture || !box || !view) return;
      const { top, bottom } = view.getBoundingClientRect(),
        over =
          finger.y < top + EDGE ? finger.y - top - EDGE : Math.max(0, finger.y - bottom + EDGE);
      if (over) view.scrollTop += Math.max(-1, Math.min(1, over / EDGE)) * FASTEST;
      picture.style.translate = `${Math.max(12, finger.x - 40)}px ${finger.y - 72}px`;
      const now = targetNow(held.id);
      if (JSON.stringify(now) !== JSON.stringify(target)) {
        target = now;
        carry({ id: held.id, isMoving: true, target });
      }
      frame = requestAnimationFrame(follow);
    }
    function forget(): void {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      held = null;
      target = null;
    }
    function leave(): void {
      const left = picture;
      picture = null;
      left?.classList.add("gone");
      setTimeout(() => left?.remove(), 200);
      carry(null);
    }
    function start(event: TouchEvent): void {
      const line = lineOf(event.target),
        [touch] = event.touches,
        id = line?.dataset["card"];
      if (event.touches.length > 1 || picture) return;
      forget();
      if (!line || !touch || id === undefined) return;
      finger = { x: touch.clientX, y: touch.clientY };
      held = { id, line, from: finger, isLifted: false };
      timer = setTimeout(() => {
        if (!held) return;
        held.isLifted = true;
        carry({ id, isMoving: false, target: null });
      }, LONG);
    }
    function move(event: TouchEvent): void {
      const [touch] = event.touches;
      if (!held || !touch) return;
      finger = { x: touch.clientX, y: touch.clientY };
      const isFar = Math.hypot(finger.x - held.from.x, finger.y - held.from.y) > NEAR;
      if (!held.isLifted) {
        if (isFar) forget();
        return;
      }
      event.preventDefault();
      if (!isFar || picture) return;
      picture = pictureOf(held.line);
      carry({ id: held.id, isMoving: true, target: null });
      follow();
    }
    function end(event: TouchEvent): void {
      const was = held,
        to = target;
      forget();
      if (!was?.isLifted) return;
      event.preventDefault(); // it isn't pressed
      if (!picture) {
        carry(null);
        latest.current.open(was.id);
      } else if (to) void latest.current.drop(was.id, to).finally(leave);
      else leave();
    }
    function cancel(): void {
      const isCarrying = held?.isLifted;
      forget();
      if (isCarrying) leave();
    }
    // That of the browser: a mouse asks for it, and Android opens it while the finger is there.
    function menu(event: MouseEvent): void {
      const id = lineOf(event.target)?.dataset["card"];
      event.preventDefault();
      if (!held && !picture && id !== undefined) latest.current.open(id);
    }
    const calm = { passive: false };
    box.addEventListener("touchstart", start, { passive: true });
    box.addEventListener("touchmove", move, calm);
    box.addEventListener("touchend", end, calm);
    box.addEventListener("touchcancel", cancel);
    box.addEventListener("contextmenu", menu);
    return () => {
      forget();
      picture?.remove();
      box.removeEventListener("touchstart", start);
      box.removeEventListener("touchmove", move);
      box.removeEventListener("touchend", end);
      box.removeEventListener("touchcancel", cancel);
      box.removeEventListener("contextmenu", menu);
    };
  }, [list]);
  return carried;
}
