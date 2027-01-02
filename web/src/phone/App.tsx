// The page of the phone: what is at the top, one list or one card, and the menu, which never leaves.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  Check,
  ChevronLeft,
  Clock,
  CloudOff,
  Ellipsis,
  Folder,
  List,
  LogIn,
  Pause,
  PenLine,
  RefreshCw,
  Search,
  TriangleAlert,
} from "lucide-react";
import type { Card, Decision } from "../../../src/card.ts";
import { isJustNoted } from "../../../src/noted.ts";
import { stringsFor } from "../../../src/strings/index.ts";
import { spotOf } from "../../../src/tree.ts";
import { unmarked } from "../blocks.ts";
import { decisionsFor, movesOf } from "../moves.ts";
import { Words, langOfReader, useWords } from "../words.ts";
import { CardPage } from "./CardPage.tsx";
import { doingIn } from "./doing.ts";
import type { Doing } from "./doing.ts";
import { ProjectList, ResumeList, SearchList, ThreadList } from "./Lists.tsx";
import { seenIn } from "./lists.ts";
import type { Seen } from "./lists.ts";
import { keepDraft, useLink } from "./link.ts";
import type { Reach } from "./reach.ts";
import { NoteSheet } from "./NoteSheet.tsx";
import type { Changing } from "./NoteSheet.tsx";
import { NoteView } from "./NoteView.tsx";
import { useNewer } from "./newer.ts";
import { goBack, goTo, keepTop, topHere, usePlace } from "./going.ts";
import { writePlace } from "./place.ts";
import type { Place } from "./place.ts";
import { startOf } from "./sessions.ts";
import type { Start } from "./sessions.ts";
import { PlaceSheet, Sheet } from "./Sheet.tsx";
import { StartSheet } from "./StartSheet.tsx";
import { say, useSaid } from "./toast.ts";
import type { Sign } from "./toast.ts";
import { NOWHERE } from "./unsent.ts";
import type { Draft, Unsent } from "./unsent.ts";

// An icon and a word. Going to that address has whoever is in front of the server ask who is there.
const SIGN_IN = "/phone/sign-in";
function Notice({ reach, count }: { reach: Reach; count: number }) {
  const { phone } = useWords(),
    isOut = reach === "expired",
    hasNewer = useNewer();
  const waiting = count > 0 && (
    <>
      <span aria-hidden="true">
        <Clock />
        {count}
      </span>
      <span className="unseen">{phone.countUnsent(count)}</span>
    </>
  );
  return (
    <div role="status">
      {reach === "offline" && (
        <p className="notice lost">
          <CloudOff aria-hidden="true" />
          {phone.offline}
          {waiting}
        </p>
      )}
      {isOut && (
        <a className="notice lost" href={SIGN_IN} title={phone.expired}>
          <LogIn aria-hidden="true" />
          {phone.reconnect}
          {waiting}
        </a>
      )}
      {/* It comes by itself as soon as they leave the page: this is for who stays on it. */}
      {hasNewer && reach === "online" && (
        <button className="notice" title={phone.takeNewer} onClick={() => location.reload()}>
          <RefreshCw aria-hidden="true" />
          {phone.newer}
        </button>
      )}
    </div>
  );
}

const SIGNS = {
  done: Check,
  unsent: Clock,
  paused: Pause,
  folder: Folder,
  card: List,
  newer: RefreshCw,
  offline: CloudOff,
  expired: LogIn,
  bad: TriangleAlert,
} satisfies Record<Sign, unknown>;
function Toast() {
  const { web } = useWords(),
    said = useSaid(),
    Icon = said && SIGNS[said.sign];
  return (
    <div role="status">
      {said && Icon && (
        <div className="toast">
          <Icon aria-hidden="true" />
          <span>{unmarked(said.text)}</span>
          {said.undo && (
            <button
              className="link"
              onClick={() => {
                say(null);
                said.undo?.();
              }}
            >
              {web.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const MENU = [
  ["resume", List],
  ["note", PenLine],
  ["projects", Folder],
] as const;
type Tab = (typeof MENU)[number][0];
function Menu({ place, yours, open }: { place: Place; yours: number; open: (tab: Tab) => void }) {
  const { web, phone } = useWords(),
    names = { resume: web.resume, note: phone.note, projects: web.projects };
  return (
    <nav className="tabs" aria-label={phone.menu}>
      {MENU.map(([tab, Icon]) => (
        <button
          key={tab}
          aria-current={
            place.at === tab || (tab === "projects" && place.at === "project") ? "page" : undefined
          }
          onClick={() => open(tab)}
        >
          <span className="sign">
            <Icon aria-hidden="true" />
            {tab === "resume" && yours > 0 && <em aria-hidden="true">{yours}</em>}
          </span>
          <span>{names[tab]}</span>
          {tab === "resume" && yours > 0 && <span className="unseen">, {web.toYou(yours)}</span>}
        </button>
      ))}
    </nav>
  );
}

function Top({
  place,
  seen,
  card,
  more,
}: {
  place: Place;
  seen: Seen | null;
  card: Card | undefined;
  more: () => void;
}) {
  const { web, panel, phone, cli } = useWords();
  if (place.at === "card")
    return (
      <header className="top">
        <button className="back" onClick={goBack}>
          <ChevronLeft aria-hidden="true" />
          {panel.back}
        </button>
        {card && (
          <button
            className="icon"
            aria-haspopup="dialog"
            aria-label={phone.changeThread}
            onClick={more}
          >
            <Ellipsis />
          </button>
        )}
      </header>
    );
  const names = {
    resume: web.resume,
    note: phone.note,
    projects: web.projects,
    search: web.search,
  };
  return (
    <header className="top">
      {(place.at === "project" || place.at === "search") && (
        <button className="icon" aria-label={panel.back} onClick={goBack}>
          <ChevronLeft />
        </button>
      )}
      <h1>
        {place.at === "project"
          ? (seen?.now.projects.find(({ id }) => id === place.project)?.title ??
            place.project ??
            cli.noProject)
          : names[place.at]}
      </h1>
      {place.at !== "search" && (
        <button className="icon" aria-label={web.search} onClick={() => openSearch()}>
          <Search />
        </button>
      )}
    </header>
  );
}
// In the gesture itself, or else the phone doesn't open its keyboard.
function openSearch(): void {
  flushSync(() => goTo({ at: "search" }));
  document.querySelector<HTMLInputElement>(".view .find")?.focus();
}

// What the person can decide of a thread, and where else it can go. A session starts from here when the card has something
// else to offer first.
type Chosen = {
  card: Card;
  seen: Seen;
  doing: Doing;
  start: Start | null;
  begin: () => void;
  move: () => void;
  close: () => void;
};
function MoreSheet({ card, seen, doing, start, begin, move, close }: Chosen) {
  const { web, phone } = useWords(),
    { kinds, ways, trees, now } = seen,
    kind = kinds.get(card.id) ?? card.status,
    under = spotOf(trees, card.id)?.under ?? [],
    // It goes to no session from here: none is the one to go to.
    moves = movesOf(card, kind, ways, { main: {}, sessions: now.sessions }),
    decisions = decisionsFor(card, under, moves);
  const names = {
    active: card.status === "idea" ? web.begin : web.goOn,
    paused: web.pause,
    done: web.end,
    aside: web.setAside,
  } satisfies Record<Decision, string>;
  return (
    <Sheet title={unmarked(card.title)} from="below" close={close}>
      <ul>
        {start && !start.isFirst && (
          <li>
            <button className="choice" aria-haspopup="dialog" onClick={begin}>
              <span>{phone.startOn(start.on)}</span>
            </button>
          </li>
        )}
        {decisions.map((status) => (
          <li key={status}>
            <button
              className="choice"
              onClick={() => {
                close();
                doing.decide(card, status, ways.get(card.id) ?? null);
              }}
            >
              <span>{names[status]}</span>
            </button>
          </li>
        ))}
        <li className="apart">
          <button className="choice" aria-haspopup="dialog" onClick={move}>
            <span>{web.move}</span>
          </button>
        </li>
      </ul>
    </Sheet>
  );
}

// A note goes where the person is, unless they have begun one that goes elsewhere.
function draftFrom(draft: Draft, place: Place, card: Card | undefined): Draft {
  if (draft.text.trim()) return draft;
  if (card && card.status !== "idea") return { text: "", to: { card: card.id } };
  return { text: "", to: place.at === "project" ? { project: place.project } : NOWHERE };
}

export function App() {
  const { news, reach, unsent, draft } = useLink(),
    place = usePlace(),
    lang = news?.ok ? news.snapshot.lang : langOfReader(navigator.languages),
    strings = stringsFor(lang),
    doing = useMemo(() => doingIn(strings), [strings]),
    seen = useMemo(() => (news?.ok ? seenIn(news.snapshot) : null), [news]),
    [sheet, openSheet] = useState<"more" | "move" | "start" | Changing | null>(null),
    view = useRef<HTMLElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    at = writePlace(place);
  const card =
      place.at === "card" ? seen?.now.cards.find(({ id }) => id === place.card) : undefined,
    start = card && seen ? startOf(card, seen) : null;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // What was over the last place has nothing to say of this one.
  const [last, setLast] = useState(at);
  if (last !== at) {
    setLast(at);
    openSheet(null);
  }
  useLayoutEffect(() => {
    view.current?.scrollTo(0, topHere());
  }, [at]);

  function open(tab: Tab): void {
    if (tab !== "note") return goTo({ at: tab });
    if (place.at !== "note") keepDraft(draftFrom(draft, place, card));
    flushSync(() => goTo({ at: "note" }));
    field.current?.focus();
  }
  const close = (): void => openSheet(null);
  const begin = (): void => openSheet(doing.isReached() ? "start" : null);
  // One that is on a card can only be changed there: without the network, there is no use in writing it again.
  const change = (changing: Changing): void =>
    openSheet(changing.is === "unsent" || doing.isReached() ? changing : null);
  const changeUnsent = (was: Unsent): void => change({ is: "unsent", was });
  function shown(): ReactNode {
    if (place.at === "note")
      return <NoteView {...{ seen, draft, unsent, doing, field }} change={changeUnsent} />;
    if (!seen) {
      if (news && !news.ok) return <p className="hint">{news.why}</p>;
      return reach === "online" ? null : <p className="hint">{strings.phone.nothingYet}</p>;
    }
    switch (place.at) {
      case "resume":
        return <ResumeList {...{ seen, unsent }} change={changeUnsent} />;
      case "projects":
        return <ProjectList seen={seen} />;
      case "project":
        return (
          <ThreadList
            key={at}
            {...{ seen, unsent }}
            project={place.project}
            change={changeUnsent}
          />
        );
      case "search":
        return <SearchList seen={seen} />;
      case "card":
        return card ? (
          <CardPage
            key={at}
            {...{ card, seen, unsent, doing, start, begin, change }}
            move={() => openSheet("move")}
          />
        ) : (
          <p className="hint">{strings.web.noCard}</p>
        );
    }
  }
  return (
    <Words value={strings}>
      <Top {...{ place, seen, card }} more={() => openSheet("more")} />
      <Notice reach={reach} count={unsent.length} />
      <main
        ref={view}
        className="view"
        onScroll={({ currentTarget }) => keepTop(currentTarget.scrollTop)}
      >
        {shown()}
      </main>
      <Toast />
      <Menu place={place} yours={seen?.yours ?? 0} open={open} />
      {seen && card && sheet === "more" && (
        <MoreSheet {...{ card, seen, doing, start, begin, close }} move={() => openSheet("move")} />
      )}
      {start && sheet === "start" && (
        <StartSheet
          {...{ start, doing, close }}
          done={() => {
            close();
            goTo({ at: "card", card: start.card.id });
          }}
        />
      )}
      {typeof sheet === "object" && sheet && <NoteSheet changing={sheet} {...{ doing, close }} />}
      {seen && card && sheet === "move" && (
        <PlaceSheet
          {...{ seen, close }}
          moved={card}
          choose={(to, name) => {
            close();
            if (!("card" in to)) doing.move(card, to, name);
            else if (isJustNoted(card)) doing.attach(card, to.card, name);
            else doing.move(card, { parent: to.card }, name);
          }}
        />
      )}
    </Words>
  );
}
