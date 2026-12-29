// How much the page shows at once: more threads in less room, or larger text to read from a distance. The
// styles say what each changes.
export const DENSITIES = ["compact", "normal", "large"] as const;
export type Density = (typeof DENSITIES)[number];

export const readDensity = (kept: string | null): Density =>
  DENSITIES.find((one) => one === kept) ?? "normal";
