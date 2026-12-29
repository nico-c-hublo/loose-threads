// A window over the page, to read a long card. Its size is the person's.
import { useEffect, useRef } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { MoveDiagonal2 } from "lucide-react";
import { useKept } from "./kept.ts";
import { atLeast, readSize, sizeAt, writeSize } from "./size.ts";
import type { Edge, Size } from "./size.ts";
import { useWords } from "./words.ts";

const EDGES: [side: string, edge: Edge][] = [
  ["left", "x"],
  ["right", "x"],
  ["top", "y"],
  ["bottom", "y"],
];
const STEP = 40, // px, for each press of an arrow
  ARROWS: Record<string, Size> = {
    ArrowLeft: { width: -STEP, height: 0 },
    ArrowRight: { width: STEP, height: 0 },
    ArrowUp: { width: 0, height: -STEP },
    ArrowDown: { width: 0, height: STEP },
  };

type Shown = { label: string; style: CSSProperties; close: () => void; children: ReactNode };
export function LargeCard({ label, style, close, children }: Shown) {
  const { web } = useWords(),
    [kept, keep] = useKept("card-size", (text) => writeSize(readSize(text))),
    box = useRef<HTMLDialogElement>(null),
    card = useRef<HTMLDivElement>(null),
    size = useRef(readSize(kept));
  // While an edge is dragged, only the window is drawn again, not the card in it.
  function resize(next: Size): void {
    size.current = next;
    box.current?.style.setProperty("width", `${next.width}px`);
    box.current?.style.setProperty("height", `${next.height}px`);
  }
  useEffect(() => {
    resize(size.current);
    if (!box.current?.open) box.current?.showModal();
    card.current?.focus(); // the arrows scroll it, and Enter opens nothing by surprise
  }, []);

  const drag = (edge: Edge) => ({
    onPointerDown: ({ button, pointerId, currentTarget }: PointerEvent) => {
      if (button === 0) currentTarget.setPointerCapture(pointerId);
    },
    onPointerMove: ({ clientX: x, clientY: y, currentTarget, pointerId }: PointerEvent) => {
      if (!currentTarget.hasPointerCapture(pointerId)) return;
      resize(sizeAt({ x, y }, { width: innerWidth, height: innerHeight }, edge, size.current));
    },
    onLostPointerCapture: () => keep(writeSize(size.current)),
  });
  function onKeyDown(event: KeyboardEvent): void {
    const by = ARROWS[event.key];
    if (!by || !box.current) return;
    event.preventDefault();
    // From the size it has: the one that was kept may be larger than the page.
    const { offsetWidth, offsetHeight } = box.current;
    resize(atLeast({ width: offsetWidth + by.width, height: offsetHeight + by.height }));
    keep(writeSize(size.current));
  }
  return (
    <dialog
      ref={box}
      className="large"
      aria-label={label}
      style={style}
      onClose={close}
      onClick={(event) => {
        if (event.target === box.current) box.current.close(); // beside the window
      }}
    >
      <div ref={card} className="card" tabIndex={-1}>
        {children}
      </div>
      {EDGES.map(([side, edge]) => (
        <i key={side} className={`edge ${side}`} {...drag(edge)} />
      ))}
      <button
        className="corner"
        aria-label={web.resize}
        title={web.resize}
        onKeyDown={onKeyDown}
        {...drag("xy")}
      >
        <MoveDiagonal2 aria-hidden="true" />
      </button>
    </dialog>
  );
}
