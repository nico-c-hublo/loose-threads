// The sessions of Claude Code that are open now, wherever they are, whether they are on a card or not: what each is about, how long
// it has been so, and the way to it in the app of Claude.
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ExternalLink, SquareTerminal } from "lucide-react";
import { addressInApp } from "../../../src/snapshot.ts";
import type { OpenNow } from "../../../src/snapshot.ts";
import { unmarked } from "../blocks.ts";
import { useKindName } from "../kind.ts";
import { Knot } from "../Knot.tsx";
import { useGlide } from "../motion.ts";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import { goTo } from "./going.ts";
import type { Seen } from "./lists.ts";
import { useHold, useMenus } from "./menus.ts";
import { GROUPS, liveIn, resumedOf } from "./sessions.ts";
import type { Group, Live } from "./sessions.ts";
import { SignButton } from "./Stop.tsx";

const MINUTE = 60_000; // ms
function useNow(): number {
  const [now, set] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), MINUTE / 2);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// That of a session which is on no card.
const LooseSign = ({ is }: Pick<OpenNow, "is">) =>
  is === "asks" ? (
    <Knot kind="waiting" />
  ) : is === "rests" ? (
    <span className="knot asked" aria-hidden="true">
      <SquareTerminal strokeWidth={2.5} />
    </span>
  ) : (
    <Knot kind="busy" />
  );

// The line leads to the session in the app of Claude or, when it isn't there, to the card, which says what can be done about it.
type Shown = Live & { group: Group; now: number; seen: Seen; doing: Doing };
function LiveStop({ session, thread, group, now, seen, doing }: Shown) {
  const { phone, cli } = useWords(),
    nameOf = useKindName(),
    { of, open } = useMenus(),
    { id, name, folder, on, since, inApp, is } = session,
    card = thread?.card,
    hold = useHold(() => card && open(card.id)),
    canResume = card !== undefined && !inApp && resumedOf(card, seen)?.session === id,
    minutes = since === null ? null : Math.max(0, Math.floor((now - since) / MINUTE));
  const face = (
    <span>
      {thread && <span className="unseen">{nameOf(thread.kind, thread.card)}, </span>}
      <b>{unmarked(card?.title ?? "") || name || folder || phone.unnamed}</b>
      <small>
        {[
          is === "starting" ? phone.starting(on) : minutes !== null && phone.forSome(minutes),
          thread ? (thread.project?.title ?? cli.noProject) : phone.onNoCard,
          is !== "starting" && on,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {!inApp && is !== "starting" && <small>{phone.withoutApp}</small>}
    </span>
  );
  return (
    <li
      className={[group !== "rests" && group, card && of === card.id && "held"]
        .filter(Boolean)
        .join(" ")}
      {...(card && hold)}
    >
      {inApp ? (
        <a className="stop" href={addressInApp(inApp)} target="_blank" rel="noreferrer">
          {face}
          <span className="unseen">, {phone.openInApp}</span>
          <ExternalLink aria-hidden="true" />
        </a>
      ) : card ? (
        <button className="stop" onClick={() => goTo({ at: "card", card: card.id })}>
          {face}
        </button>
      ) : (
        <div className="stop">{face}</div>
      )}
      {thread ? (
        <SignButton card={thread.card} kind={thread.kind} />
      ) : (
        <span className="signed">
          <LooseSign is={is} />
        </span>
      )}
      {canResume && (
        <button className="link" onClick={() => void doing.resume(card, id)}>
          {phone.resumeInApp}
        </button>
      )}
    </li>
  );
}

export function SessionList({ seen, doing }: { seen: Seen; doing: Doing }) {
  const { phone } = useWords(),
    list = useRef<HTMLUListElement>(null),
    now = useNow(),
    groups = liveIn(seen);
  // All in one list: a session that goes from one group to another is seen to go there.
  useGlide(list, ":scope > li", { opens: 300, closes: 300 });
  const lines = GROUPS.flatMap((group): ReactNode[] => {
    const all = groups[group];
    if (!all.length) return [];
    return [
      <li key={group} className="group">
        <h2>{phone.groups[group]}</h2>
      </li>,
      ...all.map((live) => (
        <LiveStop key={live.session.id} {...live} {...{ group, now, seen, doing }} />
      )),
    ];
  });
  if (!lines.length) return <p className="hint">{phone.noSession}</p>;
  return (
    <ul ref={list} className="stops loose">
      {lines}
    </ul>
  );
}
