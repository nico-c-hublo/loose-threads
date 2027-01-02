// Where an idea is typed, for a thread to be found under another or at the root of a project. It only closes once
// the idea is noted: what was typed isn't lost when it can't be. It can be that of a bug, or of an epic.
import { useState } from "react";
import type { Type } from "../../src/card.ts";
import type { Reply } from "../../src/snapshot.ts";
import { LONGEST } from "../../src/snapshot.ts";
import { Choice } from "./Choice.tsx";
import { ICONS, TYPE_ICONS } from "./Knot.tsx";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

const IDEAS = ["idea", "bug", "epic"] as const;
const IDEA_ICONS = { idea: ICONS.idea, bug: TYPE_ICONS.bug, epic: TYPE_ICONS.epic };
type Shown = {
  place: string; // where it goes, in the words of the page
  note: (title: string, type: Type | null) => Promise<Reply>;
  close: () => void;
  back?: (() => void) | undefined;
};
export function IdeaWindow({ place, note, close, back }: Shown) {
  const { web, phone } = useWords(),
    [title, setTitle] = useState(""),
    [is, say] = useState<(typeof IDEAS)[number]>("idea"),
    [trouble, tell] = useState(""),
    [isNoting, wait] = useState(false);
  async function send(): Promise<void> {
    if (isNoting || !title.trim()) return;
    wait(true);
    const { ok, said } = await note(title, is === "idea" ? null : is);
    if (ok) return close();
    tell(said);
    wait(false);
  }
  return (
    <Window name="finder" label={web.note} close={close} {...(back && { back })}>
      <h2>{web.note}</h2>
      <p>{place}</p>
      <Choice
        name="idea"
        label={phone.whatItIs}
        all={IDEAS}
        names={phone.kinds}
        icons={IDEA_ICONS}
        chosen={is}
        choose={say}
      />
      <form
        className="noting"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <input
          aria-label={phone.kinds[is]}
          placeholder={phone.placeholders[is].split("\n")[0]} // the rest is for the details, which are for later here
          maxLength={LONGEST}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <button className="main" aria-disabled={isNoting || !title.trim()}>
          {web.noteIt}
        </button>
      </form>
      {trouble && <p role="alert">{trouble}</p>}
    </Window>
  );
}
