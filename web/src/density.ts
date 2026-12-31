// How close to one another things are on the page: the room around them, never their size. The styles say how much.
export const DENSITIES = ["normal", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

// A browser may still have "large", which made everything bigger, as its own zoom does.
export const readDensity = (kept: string | null): Density =>
  DENSITIES.find((one) => one === kept) ?? "normal";
