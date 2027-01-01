// Where the person writes one of their notes again, or takes it away: one that is on a card, the one that made an idea, or one
// that waits for the network.
import { useEffect, useRef, useState } from "react";
import { LONGEST_NOTE, noteIn } from "../../../src/noted.ts";
import type { Noted } from "../../../src/noted.ts";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import { hold, keepRewritten, rewrittenFor } from "./link.ts";
import { Sheet } from "./Sheet.tsx";
import { say } from "./toast.ts";
import type { Unsent } from "./unsent.ts";

// `was` is the note as the person had it when they opened it. An idea isn't taken away: it is set aside, as any thread.
export type Changing =
  | { is: "written"; card: string; was: Noted; isIdea: boolean }
  | { is: "unsent"; was: Unsent };

type Shown = { changing: Changing; doing: Doing; close: () => void };
export function NoteSheet({ changing, doing, close }: Shown) {
  const { phone, web } = useWords(),
    { was } = changing,
    key = JSON.stringify(changing),
    [text, setText] = useState(() => rewrittenFor(key) ?? was.text),
    [trouble, setTrouble] = useState(""),
    [isSaving, setSaving] = useState(false),
    isOpen = useRef(false),
    waits = "at" in was ? was.at : null;
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      keepRewritten(key, null);
    };
  }, [key]);
  useEffect(() => (waits === null ? undefined : hold(waits)), [waits]);

  async function change(next: string | null): Promise<void> {
    if (isSaving) return;
    if (next === was.text) return close();
    setSaving(true);
    setTrouble("");
    const why = await (changing.is === "unsent"
      ? doing.changeUnsent(changing.was, next)
      : doing.changeNote(changing.card, changing.was, next));
    // Closed meanwhile: the person is elsewhere, and stays there.
    if (!isOpen.current) return why === null ? undefined : say({ sign: "bad", text: why });
    if (why === null) return close();
    setTrouble(why);
    setSaving(false);
  }
  const written = noteIn(text);
  return (
    <Sheet title={phone.changeNote} from="above" close={close}>
      <div className="write">
        <textarea
          aria-label={phone.yourNote}
          maxLength={LONGEST_NOTE}
          readOnly={isSaving}
          value={text}
          onChange={({ target }) => {
            setText(target.value);
            keepRewritten(key, target.value);
          }}
        />
        {trouble && <p role="alert">{trouble}</p>}
        <div className="send">
          {changing.is === "written" && changing.isIdea ? (
            <span />
          ) : (
            <button className="link" aria-disabled={isSaving} onClick={() => void change(null)}>
              {phone.remove}
            </button>
          )}
          <button
            className="main"
            aria-disabled={!written || isSaving}
            onClick={() => {
              if (written) void change(written);
            }}
          >
            {web.save}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
