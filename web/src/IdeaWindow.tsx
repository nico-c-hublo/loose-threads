// Where an idea is typed, for a thread to be found under another or at the root of a project. It only closes once
// the idea is noted: what was typed isn't lost when it can't be.
import { useState } from "react";
import type { Reply } from "../../src/snapshot.ts";
import { LONGEST } from "../../src/snapshot.ts";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

type Shown = {
  place: string; // where it goes, in the words of the page
  note: (title: string) => Promise<Reply>;
  close: () => void;
  back?: (() => void) | undefined;
};
export function IdeaWindow({ place, note, close, back }: Shown) {
  const { web } = useWords(),
    [title, type] = useState(""),
    [trouble, tell] = useState(""),
    [isNoting, wait] = useState(false);
  async function send(): Promise<void> {
    if (isNoting || !title.trim()) return;
    wait(true);
    const { ok, said } = await note(title);
    if (ok) return close();
    tell(said);
    wait(false);
  }
  return (
    <Window name="finder" label={web.note} close={close} {...(back && { back })}>
      <h2>{web.note}</h2>
      <p>{place}</p>
      <form
        className="noting"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          aria-label={web.idea}
          placeholder={web.idea}
          maxLength={LONGEST}
          value={title}
          onChange={(event) => type(event.target.value)}
        />
        <button className="main" aria-disabled={isNoting || !title.trim()}>
          {web.noteIt}
        </button>
      </form>
      {trouble && <p role="alert">{trouble}</p>}
    </Window>
  );
}
