// What became of what was asked. A failure stays until it is closed.
import { useEffect, useEffectEvent } from "react";
import { X } from "lucide-react";
import type { Reply } from "../../src/snapshot.ts";
import { useWords } from "./words.ts";

const SHOWN = 6000; // ms

export function Toast({ reply, close }: { reply: Reply | null; close: () => void }) {
  const { panel } = useWords();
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
          {reply.said}
          <button className="dismiss" aria-label={panel.close} onClick={close}>
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
