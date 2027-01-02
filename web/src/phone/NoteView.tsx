// Where the person writes what comes to their mind, with or without a network: a note, or a thread to come, which Claude can put in
// order. Then the last ones that they wrote.
import { useState } from "react";
import type { RefObject } from "react";
import { FilePen, Folder, List, PenLine } from "lucide-react";
import { isClosed } from "../../../src/card.ts";
import { LONGEST_NOTE, noteIn } from "../../../src/noted.ts";
import { ICONS, TYPE_ICONS } from "../Knot.tsx";
import { turnOf } from "../kind.ts";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import { keepDraft } from "./link.ts";
import { latestNotes, nameOf } from "./lists.ts";
import type { Seen } from "./lists.ts";
import { Choices } from "./MenuSheet.tsx";
import { PlaceSheet } from "./Sheet.tsx";
import { NoteStop, Stop, Stops, UnsentStop } from "./Stop.tsx";
import { NOTED, asKind } from "./unsent.ts";
import type { Draft, NotedKind, Unsent } from "./unsent.ts";

const KIND_ICONS = {
  idea: ICONS.idea,
  bug: TYPE_ICONS.bug,
  epic: TYPE_ICONS.epic,
  note: PenLine,
} satisfies Record<NotedKind, unknown>;

type Shown = {
  seen: Seen | null;
  draft: Draft;
  unsent: Unsent[];
  doing: Doing;
  change: (note: Unsent) => void;
  field: RefObject<HTMLTextAreaElement | null>;
};
export function NoteView({ seen, draft, unsent, doing, change, field }: Shown) {
  const { phone, cli } = useWords(),
    [isChoosing, choose] = useState(false),
    latest = seen ? latestNotes(seen.now.cards) : [],
    isEmpty = !noteIn(draft.text),
    { to, kind, isSketched } = draft,
    isOnThread = "card" in to || "parent" in to,
    canSketch = kind !== "note" && Boolean(seen?.now.startsOn);
  // As where a note can go: on a card that is there already.
  const canAdd = (id: string): boolean =>
    Boolean(
      seen?.now.cards.some((one) => one.id === id && !isClosed(one) && one.status !== "idea"),
    );
  return (
    <>
      <div className="write">
        <Choices
          title={phone.whatItIs}
          options={NOTED.map((key) => ({ key, name: phone.kinds[key], Icon: KIND_ICONS[key] }))}
          now={kind}
          choose={(next) => keepDraft(asKind(draft, next, canAdd))}
        />
        <textarea
          ref={field}
          aria-label={phone.yourNote}
          placeholder={phone.placeholders[kind]}
          maxLength={LONGEST_NOTE}
          value={draft.text}
          onChange={({ target }) => keepDraft({ ...draft, text: target.value })}
        />
        {canSketch && (
          <button
            className="switch"
            role="switch"
            aria-checked={isSketched}
            onClick={() => keepDraft({ ...draft, isSketched: !isSketched })}
          >
            <FilePen aria-hidden="true" />
            <span>{phone.putsInOrder}</span>
            <i />
          </button>
        )}
        <div className="send">
          <button className="chip" aria-haspopup="dialog" onClick={() => choose(true)}>
            {isOnThread ? <List aria-hidden="true" /> : <Folder aria-hidden="true" />}
            <span className="unseen">{phone.whereTo} </span>
            <span>{seen ? nameOf(seen, to, cli.noProject) : cli.noProject}</span>
          </button>
          <button
            className="main"
            aria-disabled={isEmpty}
            onClick={() => {
              if (!isEmpty) void doing.note({ ...draft, isSketched: isSketched && canSketch });
            }}
          >
            {phone.note}
          </button>
        </div>
      </div>
      {unsent.length + latest.length > 0 && <h2>{phone.latest}</h2>}
      <Stops isLoose>
        {unsent.toReversed().map((note) => (
          <UnsentStop key={note.at} {...{ note, change }} />
        ))}
        {latest.map(({ card, text, isIdea }, n) => {
          const project = seen?.rows.find(({ open }) => open.some((one) => one.card === card)),
            stands = seen?.kinds.get(card.id) ?? card.status;
          return isIdea ? (
            <Stop
              key={card.id}
              thread={{ card, project: null, kind: stands }}
              today={card.date}
              {...(!turnOf(stands) && { said: project?.project?.title ?? cli.noProject })}
            />
          ) : (
            <NoteStop key={`${card.id} ${n}`} text={text} card={card.id} said={card.title} />
          );
        })}
      </Stops>
      {isChoosing && (
        <PlaceSheet
          seen={seen}
          moved={null}
          isNote={kind === "note"}
          choose={(where) => {
            keepDraft(asKind({ ...draft, to: where }, kind, canAdd));
            choose(false);
          }}
          close={() => choose(false)}
        />
      )}
    </>
  );
}
