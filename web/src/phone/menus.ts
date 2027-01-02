// How the menu of a thread is opened on the phone: by its sign, or by holding its line for a moment. A phone says nothing when
// a finger stays, or opens a menu of its own, so that it has to be timed here.
import { createContext, useContext, useEffect, useRef } from "react";
import type { MouseEvent, TouchEvent } from "react";

// `of` is the card whose menu is open, null for none.
export type Menus = { of: string | null; open: (card: string) => void };
export const MenuOf = createContext<Menus>({ of: null, open: () => {} });
export const useMenus = (): Menus => useContext(MenuOf);

export const LONG = 400; // ms
export const NEAR = 9; // px: beyond, the finger scrolls
export function useHold(onHold: () => void) {
  const held = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null),
    isDone = useRef(false);
  const drop = (): void => {
    clearTimeout(held.current?.timer);
    held.current = null;
  };
  useEffect(() => drop, []);
  return {
    onTouchStart({ touches }: TouchEvent): void {
      drop();
      isDone.current = false;
      const finger = touches[0];
      if (!finger || touches.length > 1) return;
      const timer = setTimeout(() => {
        held.current = null;
        isDone.current = true;
        onHold();
      }, LONG);
      held.current = { x: finger.clientX, y: finger.clientY, timer };
    },
    onTouchMove({ touches }: TouchEvent): void {
      const finger = touches[0];
      if (!held.current || !finger) return;
      const { x, y } = held.current;
      if (Math.hypot(finger.clientX - x, finger.clientY - y) > NEAR) drop();
    },
    // The finger leaves what it held: that isn't pressing it.
    onTouchEnd(event: TouchEvent): void {
      drop();
      if (isDone.current) event.preventDefault();
    },
    onTouchCancel: drop,
    // That of the browser, which Android opens by itself and a mouse asks for.
    onContextMenu(event: MouseEvent): void {
      event.preventDefault();
      if (isDone.current) return;
      drop();
      isDone.current = true;
      onHold();
    },
  };
}
