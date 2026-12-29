// A window over the page. Escape, its cross or a click beside it closes it, and the keyboard goes back to where
// it was.
import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { X } from "lucide-react";
import { useWords } from "./words.ts";

type Shown = {
  label: string;
  name: string; // of its styles
  close: () => void;
  children: ReactNode;
  box?: RefObject<HTMLDialogElement | null>; // for the one that changes its size
};
export function Window({ label, name, close, children, box }: Shown) {
  const { panel } = useWords(),
    own = useRef<HTMLDialogElement>(null),
    held = box ?? own;
  // Before what it holds takes the keyboard.
  useLayoutEffect(() => {
    if (!held.current?.open) held.current?.showModal();
  }, [held]);
  return (
    <dialog
      ref={held}
      className={`window ${name}`}
      aria-label={label}
      onClose={close}
      onClick={(event) => {
        if (event.target === held.current) held.current.close();
      }}
    >
      {children}
      <button
        className="cross"
        aria-label={panel.close}
        title={panel.close}
        onClick={() => held.current?.close()}
      >
        <X />
      </button>
    </dialog>
  );
}
