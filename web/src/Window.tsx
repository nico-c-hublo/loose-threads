// A window over the page. Escape, its cross or a click beside it closes it, and the keyboard goes back to where
// it was.
import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { UNSAFE_PortalProvider } from "react-aria";
import { X } from "lucide-react";
import { useWords } from "./words.ts";

type Shown = {
  label: string;
  name: string; // of its styles
  close: () => void;
  children: ReactNode;
  back?: () => void; // for the one opened from a menu: what had the keyboard is gone once it is closed
  box?: RefObject<HTMLDialogElement | null>; // for the one that changes its size
};
export function Window({ label, name, close, children, back, box }: Shown) {
  const { panel } = useWords(),
    own = useRef<HTMLDialogElement>(null),
    held = box ?? own,
    isBeside = useRef(false); // where the pointer was pressed
  // Before what it holds takes the keyboard.
  const giveBack = useRef(back);
  useLayoutEffect(() => {
    const had = document.activeElement;
    giveBack.current ??= () => had instanceof HTMLElement && had.focus();
    if (!held.current?.open) held.current?.showModal();
  }, [held]);
  // Once it has left the page: under it, nothing takes the keyboard. Closed by the browser, it has given it back.
  useEffect(
    () => () => {
      if (document.activeElement === document.body) giveBack.current?.();
    },
    [],
  );
  return (
    <dialog
      ref={held}
      className={`window ${name}`}
      aria-label={label}
      onClose={close}
      // Pressed on something that opens a menu over itself, or at the start of a selection, and released elsewhere, it
      // clicks on the window too.
      onPointerDown={(event) => {
        isBeside.current = event.target === held.current;
      }}
      onClick={(event) => {
        if (isBeside.current && event.target === held.current) held.current.close();
      }}
    >
      {/* A menu goes in the window too: under it, it couldn't be seen nor reached. */}
      <UNSAFE_PortalProvider getContainer={() => held.current}>{children}</UNSAFE_PortalProvider>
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
