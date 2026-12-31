// What stays at the top of a card once its button is out of sight: the title, and that same button. There is one yellow button
// at a time.
import { useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

type Shown = {
  box: RefObject<HTMLElement | null>; // what scrolls
  go: RefObject<HTMLElement | null>; // what holds the button
  title: string;
  children: ReactNode;
};
export function CardBar({ box, go, title, children }: Shown) {
  const [isPast, say] = useState(false),
    bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = box.current,
      buttons = go.current;
    if (!root || !buttons) return;
    const sight = new IntersectionObserver(
      (all) => {
        const seen = all.at(-1);
        if (!seen) return;
        const isOver =
          !seen.isIntersecting && seen.boundingClientRect.top < (seen.rootBounds?.top ?? 0);
        // It is the same button: the keyboard goes on from the one that takes its place.
        if (!isOver && bar.current?.contains(document.activeElement))
          buttons.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
        say(isOver);
      },
      { root },
    );
    sight.observe(buttons);
    return () => sight.disconnect();
  }, [box, go]);
  return (
    <div ref={bar} className="bar">
      {isPast && (
        <div>
          <b aria-hidden="true">{title}</b>
          {children}
        </div>
      )}
    </div>
  );
}
