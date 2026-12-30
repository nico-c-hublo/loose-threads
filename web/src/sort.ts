// Putting the tasks of a card in order, and elsewhere than where they are.
import type { TaskAt, TaskDestination } from "../../src/card.ts";

export type Sort = {
  dragged: TaskAt | null; // the one that is on its way
  drag: (task: TaskAt | null) => void;
  put: (task: TaskAt, to: TaskDestination) => void;
  ask: (task: TaskAt) => void; // where to put one, when it is too far to be dragged there
  makeThread: (step: string) => void;
};
