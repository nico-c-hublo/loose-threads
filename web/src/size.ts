// The size of the window that shows a card in large, which the person sets by its edges.
export type Size = { width: number; height: number };
type Point = { x: number; y: number };

export const FIRST: Size = { width: 1100, height: 820 },
  LEAST: Size = { width: 420, height: 320 };

export const writeSize = ({ width, height }: Size): string => `${width}x${height}`;
export function readSize(kept: string | null): Size {
  const [, width, height] = /^(\d{1,5})x(\d{1,5})$/.exec(kept ?? "") ?? [];
  return width && height ? atLeast({ width: Number(width), height: Number(height) }) : FIRST;
}
export const atLeast = ({ width, height }: Size): Size => ({
  width: Math.max(LEAST.width, Math.round(width)),
  height: Math.max(LEAST.height, Math.round(height)),
});

// The window stays in the middle of the page: for its edge to follow the pointer, it grows on both sides.
// An edge changes one of the two, a corner both.
export type Edge = "x" | "y" | "xy";
export const sizeAt = (pointer: Point, page: Size, edge: Edge, size: Size): Size =>
  atLeast({
    width: edge === "y" ? size.width : 2 * Math.abs(pointer.x - page.width / 2),
    height: edge === "x" ? size.height : 2 * Math.abs(pointer.y - page.height / 2),
  });
