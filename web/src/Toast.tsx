// What became of what was asked, and how to go back on it. A failure stays until it is closed.
import { useEffect, useEffectEvent, useState } from "react";
import { X } from "lucide-react";
import type { Reply } from "../../src/snapshot.ts";
import { unmarked } from "./blocks.ts";
import { useWords } from "./words.ts";

const SHOWN = 6000; // ms

export type Outcome = Omit<Reply, "undo"> & { undo?: () => void };
type Shown = { reply: Outcome; close: () => void };
function Message({ reply, close }: Shown) {
  const { web, panel } = useWords(),
    [isPointed, point] = useState(false),
    [isReached, reach] = useState(false), // by the keyboard
    // The person may be about to take it back: once they leave it, it has its whole time again.
    isHeld = reply.undo !== undefined && (isPointed || isReached);
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (!reply.ok || isHeld) return;
    const timer = setTimeout(() => leave(), SHOWN);
    return () => clearTimeout(timer);
  }, [reply, isHeld]);
  return (
    <div
      className={reply.ok ? "toast" : "toast failed"}
      onPointerEnter={() => point(true)}
      onPointerLeave={() => point(false)}
      onFocus={() => reach(true)}
      onBlur={() => reach(false)}
    >
      {unmarked(reply.said)}
      {reply.undo && (
        <button className="undo" onClick={reply.undo}>
          {web.undo}
        </button>
      )}
      <button className="dismiss" aria-label={panel.close} onClick={close}>
        <X />
      </button>
    </div>
  );
}
export const Toast = ({ reply, close }: Omit<Shown, "reply"> & { reply: Outcome | null }) => (
  <div role="status">{reply && <Message reply={reply} close={close} />}</div>
);
