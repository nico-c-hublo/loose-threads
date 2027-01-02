// The page: a list of threads on the left, the one that is chosen on the right. Or why there is nothing to show.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components";
import { SlidersHorizontal } from "lucide-react";
import { inOrder, putBefore } from "../../src/order.ts";
import { search } from "../../src/search.ts";
import { leftIn, stepOf, waysOf } from "../../src/steps.ts";
import { timelineOf } from "../../src/timeline.ts";
import { spotOf, treeOf } from "../../src/tree.ts";
import { canSketch, keyOf } from "../../src/card.ts";
import type {
  Decision,
  Destination,
  Priority,
  Proposal,
  TaskAt,
  Tickable,
  Type,
} from "../../src/card.ts";
import type { Settings } from "../../src/settings.ts";
import type { News, Reply, Snapshot } from "../../src/snapshot.ts";
import { stringsFor } from "../../src/strings/index.ts";
import type { Lang } from "../../src/strings/index.ts";
import { goTo, usePlace } from "./address.ts";
import { Calls, useCallsOf } from "./calls.ts";
import { CardView } from "./CardView.tsx";
import { isAlone } from "./claims.ts";
import type { Claims } from "./claims.ts";
import {
  askSketch,
  editCard,
  fileSession,
  finishIn,
  keepSketch,
  leaveOut,
  leaveSketch,
  makeThread,
  attachNote,
  linkThread,
  moveThread,
  noteIdea,
  placeProject,
  putBack,
  putTask,
  refuse,
  saveSettings,
  setAside,
  setType,
  setPriority,
  setStatus,
  showSession,
  startSession,
  tick,
  undo,
  useConnection,
} from "./connection.ts";
import { askedIn, nextIn } from "./found.ts";
import { kindsOf } from "./kind.ts";
import { LeftWindow } from "./LeftWindow.tsx";
import { noteOwnChange } from "./motion.ts";
import { canHaveType, decisionsFor, movesOf } from "./moves.ts";
import type { Move } from "./moves.ts";
import { besideOf } from "./beside.ts";
import { DaysView, ProjectsView } from "./ProjectsView.tsx";
import { resumeOf, toGoBackTo, waitingIn } from "./resume.ts";
import { ResumeView } from "./ResumeView.tsx";
import { DoneInWindow } from "./DoneInWindow.tsx";
import { EmptyView } from "./EmptyView.tsx";
import { IdeaWindow } from "./IdeaWindow.tsx";
import { JoinWindow } from "./JoinWindow.tsx";
import type { Link } from "./links.ts";
import { LinkWindow } from "./LinkWindow.tsx";
import { MoveWindow } from "./MoveWindow.tsx";
import { ProposalView } from "./ProposalView.tsx";
import { ProjectView } from "./ProjectView.tsx";
import { SearchField } from "./SearchField.tsx";
import { SearchView } from "./SearchView.tsx";
import { SettingsWindow, SetupWindow, useDensity } from "./Settings.tsx";
import type { Folds } from "./ThreadTree.tsx";
import { writePlace } from "./place.ts";
import type { Place } from "./place.ts";
import type { Tick } from "./TickBox.tsx";
import type { Sort } from "./sort.ts";
import { TaskWindow } from "./TaskWindow.tsx";
import { APP, iconOf, titleOf } from "./title.ts";
import { Toast } from "./Toast.tsx";
import type { Outcome } from "./Toast.tsx";
import { Words, langOfReader, useWords } from "./words.ts";

// A thread that the person wants to be done, or the step of it that `step` names. `doneIn` is the other thread in which it
// was, if it was.
type Ending = { card: string; step: string | null; doneIn: string | null; back?: () => void };

// Another list is read from its start, wherever the page was in the one before. It goes before the list: a tree then brings
// the thread that is chosen in it into sight.
function FromTheTop({ list }: { list: string }) {
  const last = useRef(list);
  useLayoutEffect(() => {
    if (last.current !== list) scrollTo(0, 0);
    last.current = list;
  }, [list]);
  return null;
}

type Shown = { now: Snapshot; lang: Lang; propose: (lang: Lang) => void };
function Notebook({ now, lang, propose }: Shown) {
  const { web } = useWords(),
    [folds, fold] = useState<Folds>(new Map()),
    [reached, reach] = useState<string | null>(null), // the last thread that was chosen
    [opening, setOpening] = useState<string | null>(null), // a session, a card to start one from, or the editor
    [reply, setReply] = useState<Outcome | null>(null),
    [query, look] = useState(""),
    [isPicked, pick] = useState(false), // whether a thread was chosen since that was typed
    [density, keepDensity] = useDensity(),
    // The first time, that comes first. The window stays the one that it was once the settings are there.
    [setting, set] = useState<"first" | "any" | null>(now.isSetUp ? null : "first"),
    [linking, askLink] = useState<{ card: string; other: string; back?: () => void } | null>(null),
    [moving, askWhere] = useState<{ card: string; back: () => void } | null>(null), // the thread to put elsewhere
    [finishing, askDoneIn] = useState<{ card: string; back: () => void } | null>(null), // the one done in another
    [dragged, drag] = useState<TaskAt | null>(null), // the task of the card on show that is on its way elsewhere
    // The one to put elsewhere, in another thread when its own is to be done.
    [sorting, askTask] = useState<{ card: string; what: TaskAt; isLeaving: boolean } | null>(null),
    [ending, askLeft] = useState<Ending | null>(null), // what is to be done, and has something left over
    [joining, askThread] = useState<string | null>(null), // the session to put on a thread that is to be chosen
    [noting, askIdea] = useState<{ to: Destination; back?: () => void } | null>(null), // where the next idea goes
    // What was noted from the search, until the server tells what the notebook holds from then on.
    [searched, setSearched] = useState<{ after: Snapshot; query: string } | null>(null),
    // The order just chosen, until the server tells what the notebook holds from then on.
    [placed, setPlaced] = useState<{ after: Snapshot; order: string[] } | null>(null),
    order = placed?.after === now ? placed.order : now.order;
  const trees = useMemo(
      () => inOrder(treeOf(now.cards, now.projects, now.threadOrder), order, now.today),
      [now, order],
    ),
    timeline = useMemo(() => timelineOf(trees, now.today), [trees, now.today]),
    ways = useMemo(() => waysOf(now.cards), [now.cards]),
    kinds = useMemo(() => kindsOf(trees, now, ways), [trees, now, ways]),
    resume = useMemo(() => resumeOf(trees, kinds, ways), [trees, kinds, ways]),
    calls = useCallsOf(kinds),
    found = useMemo(() => (query.trim() ? search(now.cards, query) : null), [now.cards, query]);

  const waiting = useMemo(() => waitingIn(now), [now]),
    place = usePlace(),
    project = place.view === "project" ? place.project : null,
    tree = place.view === "project" && trees.find((one) => (one.project?.id ?? null) === project),
    isResume = place.view === "resume" || place.view === "review",
    proposalOf = (session: string | null) =>
      now.proposals.find((one) => one.session.id === session) ?? null,
    // null once it is settled, here or by the session itself: what comes first is shown then.
    reviewed = found || place.view !== "review" ? null : proposalOf(place.session),
    joined = proposalOf(joining);
  // Until one is chosen, what comes first is shown: of what is found, or, in a project, of what is to go back to
  // there.
  const chosen = place.view === "projects" || place.view === "review" ? null : place.card,
    asked = found ? askedIn(found, chosen, isPicked) : chosen,
    next = toGoBackTo(resume, isResume ? undefined : project),
    [first] = (found ?? [...next, ...(tree ? tree.roots : [])]).map((one) => one.card),
    byItself = found || (place.view !== "projects" && !reviewed) ? (first?.id ?? null) : null,
    card = asked ?? byItself,
    spot = card === null ? null : spotOf(trees, card),
    shown = now.cards.find(({ id }) => id === card),
    moved = now.cards.find(({ id }) => id === moving?.card),
    linked = now.cards.find(({ id }) => id === linking?.card),
    linkedTo = now.cards.find(({ id }) => id === linking?.other),
    finished = now.cards.find(({ id }) => id === finishing?.card),
    ended = now.cards.find(({ id }) => id === ending?.card);

  // A thread that is chosen, here, from elsewhere or by the address, shows in its tree: those above it unfold, and
  // stay so once another is chosen.
  if (chosen !== reached) {
    reach(chosen);
    const above = chosen === null ? [] : (spotOf(trees, chosen)?.above ?? []);
    if (above.length) fold(new Map([...folds, ...above.map(({ id }) => [id, false] as const)]));
  }
  function lookFor(typed: string): void {
    look(typed);
    pick(false);
  }
  function select(id: string): void {
    pick(true);
    goTo({ view: "project", project: spotOf(trees, id)?.project?.id ?? null, card: id });
  }
  // It says how to take most changes back, and `back` does it for the others.
  function tell({ ok, said, undo: made }: Reply, back?: () => void): void {
    const takeBack = made === undefined ? back : () => void change(undo(made));
    setReply({ ok, said, ...(takeBack && { undo: takeBack }) });
  }
  const noAnswer: Reply = { ok: false, said: web.noAnswer };
  async function open(what: string, ask: () => Promise<Reply | null>): Promise<void> {
    if (opening !== null) return;
    setOpening(what);
    setReply(null);
    tell((await ask()) ?? noAnswer);
    setOpening(null);
  }
  const show = (id: string, session: string): void =>
    void open(session, () => showSession(id, session));
  async function put(id: string, before: string | null): Promise<void> {
    const ids = trees.flatMap((one) => one.project?.id ?? []),
      next = putBefore(ids, id, before);
    if (next.every((one, n) => one === ids[n])) return;
    setPlaced({ after: now, order: next });
    setReply(null);
    const answer = (await placeProject(id, before)) ?? noAnswer;
    if (answer.ok) return;
    setPlaced(null);
    tell(answer);
  }
  // What changes on a card shows once the server has told it.
  async function change(asked: Promise<Reply | null>, back?: () => void): Promise<void> {
    noteOwnChange();
    setReply(null);
    const answer = (await asked) ?? noAnswer;
    if (!answer.ok || answer.said) tell(answer, answer.ok ? back : undefined);
  }
  const wayOn = (id: string) => ways.get(id) ?? null;
  // A step that has tasks left is asked about first, as a thread is.
  const tickOn =
    (id: string): Tick =>
    (what, done) => {
      const step =
        done &&
        "step" in what &&
        wayOn(id)?.steps.find((one) => !one.done && one.name === what.step);
      if (step && step.tasks.todo.length)
        return askLeft({ card: id, step: keyOf(step), doneIn: null });
      void change(tick(id, what, done), () => tickOn(id)(what, !done));
    };
  const claimsOn = (id: string): Claims => ({
    all: now.claims[id] ?? [],
    accept: ({ what, is }) =>
      is === "done" ? tickOn(id)(what, true) : void change(setAside(id, what)),
    refuse: ({ what }) => void change(refuse(id, what)),
  });
  function split(id: string, step: string, isApart: boolean): void {
    uncover({ parent: id });
    void change(makeThread(id, step, isApart));
  }
  const sortOn = (id: string): Sort => ({
    ...{ dragged, drag },
    put: (what, to) => void change(putTask(id, what, to)),
    ask: (what) => askTask({ card: id, what, isLeaving: false }),
    makeThread: (step) => split(id, step, false),
  });
  // The thread that shows by itself, because it comes first, stays when one is changed: another may come first then.
  function stay(): void {
    if (asked !== null || card === null) return;
    if (found) return select(card);
    if (place.view === "projects") return;
    goTo(place.view === "project" ? { ...place, card } : { view: "resume", card });
  }
  // The keyboard goes to the yellow button of the thread that shows, or to what takes its place. On a narrow screen, a card that
  // shows by itself is out of sight until it is chosen.
  const beside = useRef<HTMLElement>(null),
    isOnItsWay = useRef(false);
  const isBeside = useCallback(
    () => beside.current?.querySelector(".card")?.checkVisibility() ?? false,
    [],
  );
  function reachButton(): boolean {
    const button = beside.current?.querySelector<HTMLElement>(".go button");
    button?.focus();
    return button === document.activeElement;
  }
  // The first answer to what looks done takes the keyboard, which brings it into sight. A task is a row of a list, which gives
  // its first row the keyboard when it comes from elsewhere, unless it comes to a row.
  function reachClaim(): void {
    const answer = beside.current?.querySelector<HTMLElement>(".claim.done button");
    answer?.closest<HTMLElement>("[role=row]")?.focus();
    answer?.focus();
  }
  useEffect(() => {
    if (!isOnItsWay.current) return;
    isOnItsWay.current = false;
    reachButton();
  });
  function goOn(): void {
    stay();
    isOnItsWay.current = !reachButton();
  }
  function end(id: string, doneIn: string | null): void {
    stay();
    void change(doneIn === null ? setStatus(id, "done") : finishIn(id, doneIn));
  }
  // Nothing is done with something left over: each is settled first, in a window. What was ticked without the person is
  // shown to them there too.
  function sayDone(id: string, doneIn: string | null = null, back?: () => void): void {
    const card = now.cards.find((one) => one.id === id);
    if (card && (leftIn(card, wayOn(id)).length || claimsOn(id).all.some(isAlone)))
      return askLeft({ card: id, step: null, doneIn, ...(back && { back }) });
    end(id, doneIn);
  }
  function decide(id: string, status: Decision, back?: () => void): void {
    if (status === "done") return sayDone(id, null, back);
    stay();
    void change(setStatus(id, status));
  }
  // Where a thread arrives, it shows: its new parent unfolds, and those above it. The page stays where it is.
  function uncover(to: Destination): void {
    stay();
    if (!("parent" in to)) return;
    const above = spotOf(trees, to.parent)?.above ?? [],
      open = [to.parent, ...above.map((one) => one.id)];
    fold((before) => new Map([...before, ...open.map((one) => [one, false] as const)]));
  }
  function move(id: string, to: Destination, before?: string | null): void {
    uncover(to);
    void change(moveThread(id, to, before));
  }
  // What a thread is to another, as the person has just said.
  function link(id: string, other: string, as: Link, back?: () => void): void {
    if (as === "part") return move(id, { parent: other });
    if (as === "same") return sayDone(id, other, back);
    const parent = spotOf(trees, other)?.above.at(-1)?.id;
    uncover(parent === undefined ? { project: null } : { parent });
    if (as !== "note") return void change(linkThread(id, other, as));
    if (card === id) select(other); // its own card leaves
    void change(attachNote(id, other));
  }
  async function note(title: string, to: Destination, type: Type | null = null): Promise<Reply> {
    const answer = (await noteIdea(title, to, type)) ?? noAnswer;
    if (!answer.ok) return answer;
    uncover(to);
    // The first thread of a notebook shows at once: there was none to stay on.
    if (!now.cards.length && "project" in to) choose(to.project);
    tell(answer);
    return answer;
  }
  // What nothing was found for, as an idea in the project that shows, or in none.
  const here: Destination = { project: tree ? project : null };
  // The thread that a search shows stays once it is left, whether the arrows chose it or it came first.
  function leaveSearch(): void {
    if (found) stay();
    lookFor("");
  }
  function enterSearch(): void {
    if (!found?.length) return void noteSearched();
    goOn();
    lookFor("");
  }
  async function noteSearched(): Promise<void> {
    const isNoted = searched?.after === now && searched.query === query;
    if (!query.trim() || found?.length || isNoted) return;
    setSearched({ after: now, query });
    const answer = await note(query, here);
    if (answer.ok) return;
    setSearched(null);
    tell(answer);
  }
  // The next one to review comes in its place.
  function settle(session: string, asked: Promise<Reply | null>): void {
    const next = now.proposals.find((one) => one.session.id !== session);
    goTo(next ? { view: "review", session: next.session.id } : { view: "resume", card: null });
    void change(asked);
  }
  const file = (session: string, to: string | null): void =>
    settle(session, fileSession(session, to));
  const projectOf = ({ to }: Proposal): string | null =>
    "parent" in to ? (spotOf(trees, to.parent)?.project?.id ?? null) : to.project;
  const placeName = (to: Destination): string =>
    "parent" in to
      ? web.goesTo(true, now.cards.find(({ id }) => id === to.parent)?.title ?? to.parent)
      : web.goesTo(
          false,
          trees.find((one) => one.project?.id === to.project)?.project?.title ?? to.project,
        );
  function act(move: Move): void {
    if (move.is === "check") return reachClaim();
    if (move.is === "end") return decide(move.card, "done");
    if (move.is === "go" || move.is === "resume") return show(move.card, move.session);
    const there = move.is === "next" ? move.session : null;
    void open(there ?? move.card, () => startSession(move.card, there));
  }
  function moveInFound(by: number): void {
    const next = found && nextIn(found, card, by);
    if (next) select(next);
  }
  const choose = (id: string | null): void => goTo({ view: "project", project: id, card: null });
  const kind = shown && (kinds.get(shown.id) ?? shown.status),
    way = (shown && ways.get(shown.id)) ?? null,
    moves = shown && kind ? movesOf(shown, kind, ways, now) : [];
  const at = shown &&
    kind &&
    spot && {
      kind,
      spot,
      going: {
        ...{ card: shown, now, opening, way },
        moves,
        act,
        edit: () => void open("editor", () => editCard(shown.id)),
        decisions: decisionsFor(shown, spot.under, moves),
        decide: (status: Decision, back?: () => void) => decide(shown.id, status, back),
        left: leftIn(shown, way),
        settle: () => askLeft({ card: shown.id, step: null, doneIn: null }),
        prioritize: (to: Priority | null) => {
          stay();
          void change(setPriority(shown.id, to));
        },
        canHaveType: canHaveType(shown, spot.under),
        setType: (type: Type | null) => {
          stay();
          void change(setType(shown.id, type));
        },
        sayDoneIn: (back: () => void) => askDoneIn({ card: shown.id, back }),
        moveElsewhere: (back: () => void) => askWhere({ card: shown.id, back }),
        noteUnder: (back: () => void) => askIdea({ to: { parent: shown.id }, back }),
        sketch:
          canSketch(shown) && !now.sketches[shown.id]
            ? () => {
                stay();
                void change(askSketch(shown.id, ""));
              }
            : null,
        sketching: {
          keep: (at: string, dropped: number[]) => {
            stay();
            return change(keepSketch(shown.id, at, dropped));
          },
          ask: (wish: string) => change(askSketch(shown.id, wish)),
          leave: () => {
            stay();
            return change(leaveSketch(shown.id));
          },
        },
        show: (session: string) => show(shown.id, session),
        tick: tickOn(shown.id),
        putBack: (what: Tickable) => void change(putBack(shown.id, what)),
        claims: claimsOn(shown.id),
        sort: sortOn(shown.id),
      },
    };
  const ofSettings = {
    now,
    save: async (changes: Partial<Settings>) => (await saveSettings(changes)) ?? noAnswer,
    close: () => set(null),
  };
  // A step may be gone from the card since: there is nothing to ask about it any more.
  const endedStep = ending && ended ? stepOf(wayOn(ended.id), ending.step) : null,
    isEnding = ending !== null && (ending.step === null || endedStep !== null),
    leftThere = !ended
      ? []
      : endedStep
        ? [{ step: endedStep, tasks: endedStep.tasks.todo }].filter((one) => one.tasks.length)
        : leftIn(ended, wayOn(ended.id));
  // In the window while there is one: what is under it can't be reached.
  const toast = <Toast reply={reply} close={() => setReply(null)} />;
  const inProject = tree && (
    <ProjectView
      key={project}
      selected={card}
      isAsked={asked !== null}
      isBeside={isBeside}
      {...{ tree, kinds, ways, select, goOn, folds, fold, move }}
      link={(id, other) => askLink({ card: id, other })}
      all={now.cards}
      isGiving={dragged !== null}
      give={(to) => {
        if (card !== null && dragged) sortOn(card).put(dragged, { card: to });
      }}
      today={now.today}
      note={() => askIdea({ to: here })}
    />
  );
  const hasThreads = now.cards.length > 0,
    shows = besideOf({
      ...{ view: place.view, hasThreads },
      isSearching: found !== null,
      isReviewing: reviewed !== null,
      isInProject: Boolean(tree),
    });
  const list = isResume ? (
    <ResumeView
      hasThreads={hasThreads}
      today={now.today}
      selected={card}
      select={(id) => goTo({ view: "resume", card: id })}
      goOn={goOn}
      proposals={now.proposals}
      reviewed={reviewed?.session.id ?? null}
      review={(session) => goTo({ view: "review", session })}
      {...{ resume, ways }}
    />
  ) : (
    inProject || (
      <ProjectsView
        {...{ timeline, resume, choose, select }}
        today={now.today}
        put={(id, to) => void put(id, to)}
      />
    )
  );
  // Going elsewhere leaves the search.
  const tab = (to: Place, name: string, count = 0) => (
    <a
      href={writePlace(to)}
      aria-current={!found && isResume === (to.view === "resume") ? "page" : undefined}
      onClick={() => lookFor("")}
    >
      {name}
      {count > 0 && (
        <small className="yours" title={web.toYou(count)}>
          <span aria-hidden="true">{count}</span>
          <span className="unseen">, {web.toYou(count)}</span>
        </small>
      )}
    </a>
  );
  return (
    <Calls value={calls}>
      <div className={shows === "days" ? "page every" : "page"}>
        <section className="threads" aria-label={web.list}>
          <h1 className="unseen">{now.settings.name ?? APP}</h1>
          <nav className="tabs" aria-label={web.views}>
            {tab({ view: "projects" }, web.projects)}
            {tab({ view: "resume", card: null }, web.resume, waiting)}
          </nav>
          <FromTheTop
            list={found ? `search ${query}` : tree ? `project ${project ?? ""}` : place.view}
          />
          {found ? (
            <SearchView
              selected={card}
              projectOf={(id) => spotOf(trees, id)?.project ?? null}
              {...{ found, kinds, select, query }}
              note={() => void noteSearched()}
              place={placeName(here)}
            />
          ) : (
            list
          )}
        </section>
        <main
          ref={beside}
          className={asked === null && !reviewed && shows !== "empty" ? "unasked" : ""}
        >
          <div className="tools">
            <SearchField
              query={query}
              look={lookFor}
              move={moveInFound}
              enter={enterSearch}
              leave={leaveSearch}
            />
            {(now.settings.name !== null || now.icon !== null) && (
              <p className="whose" aria-hidden="true" title={now.settings.name ?? undefined}>
                <img src={iconOf(now.icon)} alt="" />
                {now.settings.name !== null && <span>{now.settings.name}</span>}
              </p>
            )}
            <button
              aria-label={web.settings}
              title={web.settings}
              aria-haspopup="dialog"
              onClick={() => set(now.isSetUp ? "any" : "first")}
            >
              <SlidersHorizontal />
            </button>
          </div>
          {shows === "empty" ? (
            <EmptyView filing={now.settings.filing} note={() => askIdea({ to: here })} />
          ) : shows === "days" ? (
            <DaysView {...{ timeline, resume, choose, select }} today={now.today} />
          ) : reviewed ? (
            <ProposalView
              proposal={reviewed}
              folder={now.folders[reviewed.session.id] ?? ""}
              card={now.cards.find(({ id }) => id === reviewed.card) ?? null}
              place={placeName(reviewed.to)}
              select={select}
              file={(to) => file(reviewed.session.id, to)}
              askThread={() => askThread(reviewed.session.id)}
              leaveOut={() => settle(reviewed.session.id, leaveOut(reviewed.session.id))}
              close={() => goTo({ view: "resume", card: null })}
            />
          ) : at ? (
            <CardView
              {...at.going}
              kind={at.kind}
              spot={at.spot}
              {...{ kinds, select, choose }}
              close={() =>
                goTo(
                  place.view === "project"
                    ? { ...place, card: null }
                    : { view: "resume", card: null },
                )
              }
            />
          ) : (
            !found && <p className="card">{web.chooseThread}</p>
          )}
        </main>
      </div>
      {setting === "any" && <SettingsWindow {...ofSettings} density={density} keep={keepDensity} />}
      {setting === "first" && <SetupWindow {...ofSettings} {...{ lang, propose }} />}
      {!(ended && isEnding) && toast}
      {ending && ended && isEnding && (
        <LeftWindow
          card={ended}
          step={endedStep}
          left={leftThere}
          isDone={ending.step === null && ending.doneIn === null && ended.status === "done"}
          tick={tickOn(ended.id)}
          claims={claimsOn(ended.id)}
          setAside={(what) => void change(setAside(ended.id, what))}
          ask={(what) => askTask({ card: ended.id, what, isLeaving: ending.step === null })}
          makeThread={(step) => split(ended.id, step, true)}
          select={(id) => {
            askLeft(null);
            select(id);
          }}
          finish={() => {
            askLeft(null);
            if (endedStep) tickOn(ended.id)({ step: endedStep.name }, true);
            else end(ended.id, ending.doneIn);
          }}
          close={() => askLeft(null)}
          {...(ending.back && { back: ending.back })}
        >
          {toast}
        </LeftWindow>
      )}
      {noting && (
        <IdeaWindow
          place={placeName(noting.to)}
          note={(title, type) => note(title, noting.to, type)}
          close={() => askIdea(null)}
          back={noting.back}
        />
      )}
      {joined && (
        <JoinWindow
          title={joined.title}
          project={projectOf(joined)}
          {...{ trees, kinds }}
          join={(id) => file(joined.session.id, id)}
          close={() => askThread(null)}
        />
      )}
      {sorting && (
        <TaskWindow
          {...sorting}
          way={ways.get(sorting.card) ?? null}
          {...{ trees, kinds }}
          put={(to) => sortOn(sorting.card).put(sorting.what, to)}
          close={() => askTask(null)}
        />
      )}
      {moving && moved && (
        <MoveWindow
          card={moved}
          cards={now.cards}
          {...{ trees, kinds }}
          move={(to) => move(moved.id, to)}
          link={(other) => askLink({ card: moved.id, other, back: moving.back })}
          close={() => askWhere(null)}
          back={moving.back}
        />
      )}
      {linking && linked && linkedTo && (
        <LinkWindow
          card={linked}
          other={linkedTo}
          cards={now.cards}
          choose={(as) => link(linked.id, linkedTo.id, as, linking.back)}
          close={() => askLink(null)}
          {...(linking.back && { back: linking.back })}
        />
      )}
      {finishing && finished && (
        <DoneInWindow
          card={finished}
          cards={now.cards}
          {...{ trees, kinds }}
          finish={(other) => sayDone(finished.id, other, finishing.back)}
          close={() => askDoneIn(null)}
          back={finishing.back}
        />
      )}
    </Calls>
  );
}

// What is said over the page, one line or more: what sticks to the top of the page goes under it, and needs its height.
function Notices({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style } = document.documentElement,
      sizes = new ResizeObserver(([one]) => {
        style.setProperty("--told", `${one?.borderBoxSize[0]?.blockSize ?? 0}px`);
      });
    if (box.current) sizes.observe(box.current);
    return () => {
      sizes.disconnect();
      style.removeProperty("--told");
    };
  }, []);
  return (
    <div ref={box} className="notices">
      {children}
    </div>
  );
}
const Lost = ({ said }: { said: string }) => (
  <p className="notice lost" role="alert">
    {said}
  </p>
);

function Frame({ now, lost }: { now: Snapshot; lost: boolean }) {
  // As long as the notebook has no settings, the page is in the language of who reads it, until they choose one.
  const [proposed, propose] = useState(() => langOfReader(navigator.languages)),
    lang = now.isSetUp ? now.settings.lang : proposed,
    words = stringsFor(lang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <I18nProvider locale={words.panel.locale}>
      <Words value={words}>
        {(lost || now.trouble) && (
          <Notices>
            {lost && <Lost said={words.web.lost} />}
            {now.trouble && <p className="notice">{now.trouble}</p>}
          </Notices>
        )}
        <Notebook {...{ now, lang, propose }} />
      </Words>
    </I18nProvider>
  );
}

// Which notebook it is, and how many wait for the person, on the tab of the browser too: it is what it is read for when the page is out of sight.
function useTitle(latest: News | null): void {
  const title = useMemo(
    () => (latest?.ok ? titleOf(latest.snapshot.settings.name, waitingIn(latest.snapshot)) : null),
    [latest],
  );
  useEffect(() => {
    if (title !== null) document.title = title;
  }, [title]);
  const icon = latest?.ok ? iconOf(latest.snapshot.icon) : null;
  useEffect(() => {
    if (icon !== null) document.querySelector("link[rel=icon]")?.setAttribute("href", icon);
  }, [icon]);
}
export function App() {
  const { news, unseen, lost } = useConnection();
  useTitle(unseen ?? news);
  // It may stop before it has told anything: the page would stay empty.
  if (!news)
    return lost ? <Lost said={stringsFor(langOfReader(navigator.languages)).web.lost} /> : null;
  if (!news.ok)
    return (
      <p className="notice" role="alert">
        {news.why}
      </p>
    );
  return <Frame now={news.snapshot} lost={lost} />;
}
