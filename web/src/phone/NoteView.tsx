// Where the person writes a note, with or without a network, and the last ones that they wrote.
import { useState } from "react";
import type { RefObject } from "react";
import { Folder, List } from "lucide-react";
import { LONGEST_NOTE, noteIn } from "../../../src/noted.ts";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import { keepDraft } from "./link.ts";
import { latestNotes, nameOf } from "./lists.ts";
import type { Seen } from "./lists.ts";
import { PlaceSheet } from "./Sheet.tsx";
import { NoteStop, Stop, Stops, UnsentStop } from "./Stop.tsx";
import type { Draft, Unsent } from "./unsent.ts";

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
    { to } = draft;
  return (
    <>
      <div className="write">
        <textarea
          ref={field}
          aria-label={phone.yourNote}
          placeholder={phone.placeholder}
          maxLength={LONGEST_NOTE}
          value={draft.text}
          onChange={({ target }) => keepDraft({ text: target.value, to })}
        />
        <div className="send">
          <button className="chip" aria-haspopup="dialog" onClick={() => choose(true)}>
            {"card" in to ? <List aria-hidden="true" /> : <Folder aria-hidden="true" />}
            <span className="unseen">{phone.whereTo} </span>
            <span>{seen ? nameOf(seen, to, cli.noProject) : cli.noProject}</span>
          </button>
          <button
            className="main"
            aria-disabled={isEmpty}
            onClick={() => {
              if (!isEmpty) void doing.note(draft);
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
          const project = seen?.rows.find(({ open }) => open.some((one) => one.card === card));
          return isIdea ? (
            <Stop
              key={card.id}
              thread={{ card, project: null, kind: "idea" }}
              today={card.date}
              said={project?.project?.title ?? cli.noProject}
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
          choose={(where) => {
            keepDraft({ ...draft, to: where });
            choose(false);
          }}
          close={() => choose(false)}
        />
      )}
    </>
  );
}
