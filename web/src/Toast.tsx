// What became of what was asked, and how to go back on it. A failure stays until it is closed.
import { useEffect, useEffectEvent } from "react";
import { X } from "lucide-react";
import type { Reply } from "../../src/snapshot.ts";
import { unmarked } from "./blocks.ts";
import { useWords } from "./words.ts";

const SHOWN = 6000; // ms

export type Outcome = Omit<Reply, "undo"> & { undo?: () => void };
export function Toast({ reply, close }: { reply: Outcome | null; close: () => void }) {
  const { web, panel } = useWords();
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (!reply?.ok) return;
    const timer = setTimeout(() => leave(), SHOWN);
    return () => clearTimeout(timer);
  }, [reply]);
  return (
    <div role="status">
      {reply && (
        <div className={reply.ok ? "toast" : "toast failed"}>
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
      )}
    </div>
  );
}
