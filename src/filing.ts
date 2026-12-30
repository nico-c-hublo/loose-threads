// Putting a session on a card, whoever decides on it: the person, with /thread or from the page, or a model. And what
// that model is told of the notebook: not all of it, as it is sent for each new session.
import { sep } from "node:path";
import { isClosed, latestFirst } from "./card.ts";
import type { AbsolutePath, Card, Filing, NewSession, Start } from "./card.ts";
import { worktrees } from "./git.ts";
import type { Notebook } from "./notebook.ts";
import { expand } from "./paths.ts";
import type { Candidate, Unfiled } from "./protocol.ts";
import type { Store, Written } from "./store.ts";
import { spotOf, treeOf } from "./tree.ts";
import { workOf } from "./worktree.ts";
import type { Work } from "./worktree.ts";

const LATEST = 10; // cards that are told whatever their folder

// Where the session stands, when it isn't where it started, and what was said in it, which may name its branch.
type Hints = { at?: AbsolutePath; said?: string; since?: number };
type NewThread = Start & Pick<Filing, "title"> & Partial<Pick<Filing, "to">>;

export type Filer = ReturnType<typeof createFiler>;
export function createFiler({ root, owns }: Notebook, store: Store) {
  // Such a folder says nothing of a thread: all of them are in it.
  const holdsAll = (dir: AbsolutePath): boolean => dir === expand("~") || dir === root;

  // The branch that the session works on, for the card it is on or is about to be.
  const workFor = (at: AbsolutePath, card: Card | null, hints: Hints): Work | null =>
    workOf(at, { dir: card?.dir ?? null, owns, ...hints });

  function join(card: Card, session: NewSession, { at = session.cwd, ...hints }: Hints = {}) {
    const work = card.branch ? null : workFor(at, card, hints);
    return store.join(card.id, session, work);
  }
  function start(
    thread: NewThread,
    session: NewSession,
    { at = session.cwd, ...hints }: Hints = {},
  ): Written {
    const { cwd } = session,
      work = workFor(at, null, hints) ?? { dir: holdsAll(cwd) ? null : cwd, branch: null };
    return store.addCard({ ...thread, ...work, session });
  }

  // The cards that the session may be about, latest first: those of its folder, or of another worktree of the same
  // repository, and the latest of the others. One that is closed isn't: nothing is left to do about it.
  function candidatesFor(cwd: AbsolutePath, cards: Card[]): Card[] {
    const folders = holdsAll(cwd) ? [] : [cwd, ...worktrees(cwd).map(({ dir }) => dir)];
    const isNear = (dir: AbsolutePath): boolean =>
      dir === cwd || folders.some((one) => dir === one || dir.startsWith(one + sep));
    return cards
      .filter((card) => !isClosed(card))
      .toSorted(latestFirst)
      .filter(
        ({ dir, sessions }, n) =>
          n < LATEST ||
          (dir && isNear(expand(dir))) ||
          sessions.some((session) => session.cwd && isNear(session.cwd)),
      );
  }
  function toldOf(cwd: AbsolutePath): Pick<Unfiled, "projects" | "cards"> {
    const projects = store.loadProjects(),
      cards = store.load(),
      trees = treeOf(cards, projects);
    return {
      projects: projects.map(({ id, title, description }) => ({ id, title, description })),
      cards: candidatesFor(cwd, cards).map(({ id, title, question, where }): Candidate => ({
        id,
        title,
        question: question || where,
        project: spotOf(trees, id)?.project?.title ?? null,
      })),
    };
  }
  return { workFor, join, start, toldOf };
}
