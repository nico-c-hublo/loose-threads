// The page of the phone: what is at the top, one list or one card, and the menu, which never leaves.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  Clock,
  CloudOff,
  Ellipsis,
  FilePen,
  Flag,
  Folder,
  List,
  LogIn,
  Pause,
  PenLine,
  RefreshCw,
  Search,
  SquareTerminal,
  TriangleAlert,
} from "lucide-react";
import type { Card, NoteDestination } from "../../../src/card.ts";
import { spotOf } from "../../../src/tree.ts";
import { stringsFor } from "../../../src/strings/index.ts";
import { unmarked } from "../blocks.ts";
import { TYPE_ICONS } from "../Knot.tsx";
import { nudged } from "../gaps.ts";
import { Words, langOfReader, useWords } from "../words.ts";
import { CardPage } from "./CardPage.tsx";
import { doingIn } from "./doing.ts";
import { ProjectList, ResumeList, SearchList, ThreadList } from "./Lists.tsx";
import { seenIn } from "./lists.ts";
import type { Seen } from "./lists.ts";
import { keepDraft, useLink } from "./link.ts";
import type { Reach } from "./reach.ts";
import { NoteSheet } from "./NoteSheet.tsx";
import type { Changing } from "./NoteSheet.tsx";
import { NoteView } from "./NoteView.tsx";
import { MenuOf } from "./menus.ts";
import type { Menus } from "./menus.ts";
import { MenuSheet } from "./MenuSheet.tsx";
import { useNewer } from "./newer.ts";
import { goBack, goTo, keepTop, topHere, usePlace } from "./going.ts";
import { writePlace } from "./place.ts";
import type { Place } from "./place.ts";
import { SessionList } from "./SessionList.tsx";
import { liveIn, startOf } from "./sessions.ts";
import type { Start } from "./sessions.ts";
import { LinkSheet, PlaceSheet } from "./Sheet.tsx";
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
  moved: ArrowUpDown,
  priority: Flag,
  sketch: FilePen,
  ...TYPE_ICONS,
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
  ["sessions", SquareTerminal],
  ["note", PenLine],
  ["projects", Folder],
] as const;
type Tab = (typeof MENU)[number][0];
// How many there are of something, whose move it is, and how it is said to those who listen to the page.
type Count = { is: "yours" | "busy"; count: number; said: string };
type Tabs = { place: Place; counts: Partial<Record<Tab, Count>>; open: (tab: Tab) => void };
function Menu({ place, counts, open }: Tabs) {
  const { web, phone } = useWords(),
    names = {
      ...{ resume: web.resume, sessions: phone.sessions },
      ...{ note: phone.note, projects: web.projects },
    };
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
            <Counted {...counts[tab]} />
          </span>
          <span>{names[tab]}</span>
          {counts[tab] && <span className="unseen">, {counts[tab].said}</span>}
        </button>
      ))}
    </nav>
  );
}

const Counted = ({ is, count = 0 }: Partial<Count>) =>
  count > 0 && (
    <em key={is} className={is} aria-hidden="true">
      {count}
    </em>
  );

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
    sessions: phone.sessions,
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

// A note goes where the person is, unless they have begun one that goes elsewhere.
function draftFrom(draft: Draft, place: Place, card: Card | undefined): Draft {
  const { text, isSketched } = draft;
  if (text.trim()) return draft;
  if (card && card.status !== "idea")
    return { kind: "note", text: "", to: { card: card.id }, isSketched };
  // An epic that is only an idea has no card to add to yet, and threads to come under it.
  const to: NoteDestination =
    card?.type === "epic"
      ? { parent: card.id }
      : place.at === "project"
        ? { project: place.project }
        : NOWHERE;
  return { kind: "idea", text: "", to, isSketched };
}

// What is over the page: the menu of a thread, where it goes, a session to start from it, or a note to write again.
// Or what a thread is to another.
type Opened =
  | { is: "menu" | "move" | "start"; card: string }
  | { is: "link"; card: string; to: string }
  | Changing;

export function App() {
  const { news, reach, unsent, draft } = useLink(),
    place = usePlace(),
    lang = news?.ok ? news.snapshot.lang : langOfReader(navigator.languages),
    strings = stringsFor(lang),
    doing = useMemo(() => doingIn(strings), [strings]),
    seen = useMemo(() => (news?.ok ? seenIn(news.snapshot) : null), [news]),
    [sheet, openSheet] = useState<Opened | null>(null),
    view = useRef<HTMLElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    at = writePlace(place);
  const named = (id: string | null): Card | undefined =>
      seen?.now.cards.find((one) => one.id === id),
    card = place.at === "card" ? named(place.card) : undefined,
    // The one that the window is about, which can be opened from a list.
    about = sheet && sheet.is !== "unsent" ? named(sheet.card) : undefined,
    startFrom = (from: Card | undefined): Start | null =>
      from && seen ? startOf(from, seen) : null,
    menus: Menus = {
      of: sheet?.is === "menu" ? sheet.card : null,
      open: (id) => openSheet({ is: "menu", card: id }),
    };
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

  function write(what: Draft): void {
    keepDraft(what);
    flushSync(() => {
      close();
      goTo({ at: "note" });
    });
    field.current?.focus();
  }
  function open(tab: Tab): void {
    if (tab !== "note") return goTo({ at: tab });
    write(place.at === "note" ? draft : draftFrom(draft, place, card));
  }
  const close = (): void => openSheet(null);
  const begin = (from: Card): void =>
    openSheet(doing.isReached() ? { is: "start", card: from.id } : null);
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
      case "sessions":
        return <SessionList {...{ seen, doing }} />;
      case "projects":
        return <ProjectList seen={seen} />;
      case "project":
        return (
          <ThreadList
            key={at}
            {...{ seen, unsent, doing }}
            link={(card, to) => openSheet({ is: "link", card, to })}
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
            {...{ card, seen, unsent, doing, change }}
            start={startFrom(card)}
            begin={() => begin(card)}
            move={() => openSheet({ is: "move", card: card.id })}
          />
        ) : (
          <p className="hint">{strings.web.noCard}</p>
        );
    }
  }
  const other = sheet?.is === "link" ? named(sheet.to) : undefined;
  // One place up or down, for those who would rather not drag it there.
  function nudgesOf(one: Card): Record<"up" | "down", (() => void) | undefined> {
    const spot = seen && spotOf(seen.trees, one.id),
      parent = spot?.above.at(-1),
      to = parent ? { parent: parent.id } : { project: spot?.project?.id ?? null };
    const by = (way: "up" | "down"): (() => void) | undefined => {
      const before = nudged(spot?.beside ?? [], one.id, way);
      if (before === undefined) return undefined;
      return () => {
        close();
        void doing.place(one, to, before);
      };
    };
    return { up: by("up"), down: by("down") };
  }
  const start = startFrom(about),
    yours = seen?.yours ?? 0,
    live = useMemo(() => (seen ? liveIn(seen) : null), [seen]),
    // One that can't go on without the person comes before those that do.
    asking = live?.yours.filter(({ session }) => session.is === "asks").length ?? 0,
    busy = live?.busy.length ?? 0;
  const counts: Tabs["counts"] = {
    ...(yours > 0 && { resume: { is: "yours", count: yours, said: strings.web.toYou(yours) } }),
    ...(busy > 0 && { sessions: { is: "busy", count: busy, said: strings.phone.countBusy(busy) } }),
    ...(asking > 0 && {
      sessions: { is: "yours", count: asking, said: strings.web.toYou(asking) },
    }),
  };
  return (
    <Words value={strings}>
      <Top {...{ place, seen, card }} more={() => card && menus.open(card.id)} />
      <Notice reach={reach} count={unsent.length} />
      <main
        ref={view}
        className="view"
        onScroll={({ currentTarget }) => keepTop(currentTarget.scrollTop)}
      >
        <MenuOf value={menus}>{shown()}</MenuOf>
      </main>
      <Toast />
      <Menu {...{ place, counts, open }} />
      {seen && about && sheet?.is === "menu" && (
        <MenuSheet
          key={about.id}
          {...{ seen, doing, close }}
          card={about}
          open={about === card ? null : () => goTo({ at: "card", card: about.id })}
          start={startFrom(about)}
          begin={() => begin(about)}
          note={() => write({ ...draft, kind: "note", to: { card: about.id } })}
          move={() => openSheet({ is: "move", card: about.id })}
          nudge={place.at === "project" ? nudgesOf(about) : null}
        />
      )}
      {seen && about && other && sheet?.is === "link" && (
        <LinkSheet
          {...{ seen, close, other }}
          card={about}
          choose={(link) => {
            close();
            doing.link(about, other, link, seen.ways.get(about.id) ?? null);
          }}
        />
      )}
      {start && sheet?.is === "start" && (
        <StartSheet
          {...{ start, doing, close }}
          done={() => {
            close();
            goTo({ at: "card", card: start.card.id });
          }}
        />
      )}
      {(sheet?.is === "unsent" || sheet?.is === "written") && (
        <NoteSheet changing={sheet} {...{ doing, close }} />
      )}
      {seen && about && sheet?.is === "move" && (
        <PlaceSheet
          {...{ seen, close }}
          moved={about}
          choose={(to, name) => {
            if ("card" in to) return openSheet({ is: "link", card: about.id, to: to.card });
            close();
            doing.move(about, to, name);
          }}
        />
      )}
    </Words>
  );
}
