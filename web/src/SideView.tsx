// The column on the left: what deserves attention. Folded, only how much of it there is.
import { useRef, useState } from "react";
import type { CSSProperties, ReactNode, RefObject } from "react";
import {
  MessageCircleQuestionMark,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Target,
} from "lucide-react";
import { flushSync } from "react-dom";
import { daysBetween } from "../../src/dates.ts";
import type { Placed, Side } from "./side.ts";
import { useWords } from "./words.ts";

type Shown = {
  side: Side;
  today: string;
  folded: boolean;
  fold: (folded: boolean) => void;
  select: (card: string) => void;
  colorOf: (project: string | null) => CSSProperties;
};

// The first few of a long list, then the rest when it is asked for.
function List({
  all,
  some,
  draw,
}: {
  all: Placed[];
  some: number;
  draw: (one: Placed) => ReactNode;
}) {
  const { web } = useWords(),
    [whole, setWhole] = useState(false);
  return (
    <>
      <ul>
        {(whole ? all : all.slice(0, some)).map((one) => (
          <li key={one.card.id}>{draw(one)}</li>
        ))}
      </ul>
      {all.length > some && (
        <button className="button" aria-expanded={whole} onClick={() => setWhole(!whole)}>
          {whole ? web.fewer : web.more(all.length - some)}
        </button>
      )}
    </>
  );
}

export function SideView({ side, today, folded, fold, select, colorOf }: Shown) {
  const { web, panel, cli } = useWords();
  const [first, waiting, dormant] = [
    useRef<HTMLElement>(null),
    useRef<HTMLElement>(null),
    useRef<HTMLElement>(null),
  ];
  const parts = [
    { box: first, Icon: Target, title: web.now, count: side.first.filter(Boolean).length },
    {
      box: waiting,
      Icon: MessageCircleQuestionMark,
      title: panel.standing.waiting,
      count: side.waiting.length,
    },
    { box: dormant, Icon: Moon, title: web.dormant, count: side.dormant.length },
  ] as const;
  function unfold(box?: RefObject<HTMLElement | null>): void {
    flushSync(() => fold(false));
    box?.current?.scrollIntoView({ block: "start" });
  }

  if (folded)
    return (
      <aside className="side rail-only">
        <button aria-label={web.unfoldSide} title={web.unfoldSide} onClick={() => unfold()}>
          <PanelLeftOpen size={20} />
        </button>
        {parts.map(({ box, Icon, title, count }) => (
          <button
            key={title}
            className={box === waiting && count ? "hot" : ""}
            aria-label={`${title}, ${count}`}
            title={title}
            onClick={() => unfold(box)}
          >
            <Icon size={20} />
            <b>{count}</b>
          </button>
        ))}
      </aside>
    );

  const heading = ({ Icon, title, count }: (typeof parts)[number], counted = true) => (
    <h2>
      <Icon size={18} aria-hidden="true" />
      {title}
      {counted && <span className="count">{count}</span>}
    </h2>
  );
  const row = ({ card, project }: Placed, said: string) => (
    <button className="entry" style={colorOf(project?.id ?? null)} onClick={() => select(card.id)}>
      <b>{card.title}</b>
      <small>{said}</small>
    </button>
  );
  const nameOf = ({ project }: Placed): string => project?.title ?? cli.noProject;
  return (
    <aside className="side">
      <button className="button fold" aria-expanded onClick={() => fold(true)}>
        <PanelLeftClose size={18} aria-hidden="true" />
        {web.foldSide}
      </button>
      <section ref={first}>
        {heading(parts[0], false)}
        <ol className="places">
          {side.first.map((one, n) => (
            <li key={n}>
              {one ? row(one, one.card.todo[0] ?? nameOf(one)) : <p>{web.freePlace(n + 1)}</p>}
            </li>
          ))}
        </ol>
      </section>
      <section ref={waiting}>
        {heading(parts[1])}
        <List all={side.waiting} some={6} draw={(one) => row(one, one.card.asks)} />
        {!side.waiting.length && <p className="small">{panel.waiting(0)}</p>}
      </section>
      <section ref={dormant}>
        {heading(parts[2])}
        <p className="small">{side.dormant.length ? web.dormantAre : web.noDormant}</p>
        <List
          all={side.dormant}
          some={4}
          draw={(one) =>
            row(one, `${nameOf(one)}, ${panel.age(daysBetween(one.card.date, today))}`)
          }
        />
      </section>
    </aside>
  );
}
