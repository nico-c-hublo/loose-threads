// Where the person prepares what Claude is sent as a session starts: the text that the notebook proposes from the card, for
// them to read and change. Nothing goes before they say so.
import { useEffect, useRef, useState } from "react";
import { Folder } from "lucide-react";
import { LONGEST_PROMPT, promptIn } from "../../../src/prompt.ts";
import type { Prepared } from "../../../src/snapshot.ts";
import { useWords } from "../words.ts";
import type { Doing } from "./doing.ts";
import { keepPrompt, useLink } from "./link.ts";
import type { Start } from "./sessions.ts";
import { Sheet } from "./Sheet.tsx";
import { say } from "./toast.ts";

type Shown = { start: Start; doing: Doing; done: () => void; close: () => void };
export function StartSheet({ start: { card, on }, doing, done, close }: Shown) {
  const { phone } = useWords(),
    { prompts } = useLink(),
    [prepared, setPrepared] = useState<Prepared | null>(null),
    [trouble, setTrouble] = useState(""),
    [isSending, setSending] = useState(false),
    isOpen = useRef(false);
  const { id } = card;
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  useEffect(() => {
    let isOver = false;
    void doing.prepare(id).then((answer) => {
      if (!isOver) setPrepared(answer);
    });
    return () => {
      isOver = true;
    };
  }, [doing, id]);

  const proposed = prepared?.ok ? prepared.prompt : "",
    written = prompts[id]?.text,
    text = written ?? proposed,
    canSend = prepared !== null && promptIn(text) !== "";
  async function send(): Promise<void> {
    if (!canSend || isSending) return;
    setSending(true);
    setTrouble("");
    const why = await doing.send(id, text);
    // Closed meanwhile: the person is elsewhere, and stays there.
    if (!isOpen.current) return why === null ? undefined : say({ sign: "bad", text: why });
    if (why === null) return done();
    setTrouble(why);
    setSending(false);
  }
  // Nothing can go from here: what was written for it stays on the phone.
  if (prepared && !prepared.ok)
    return (
      <Sheet title={phone.startOn(on)} from="above" close={close}>
        <p role="alert" className="refused">
          {prepared.said}
        </p>
      </Sheet>
    );
  return (
    <Sheet title={phone.startOn(on)} from="above" close={close}>
      <div className="write">
        <textarea
          aria-label={phone.yourPrompt}
          placeholder={prepared ? phone.yourPrompt : phone.preparing}
          maxLength={LONGEST_PROMPT}
          readOnly={prepared === null || isSending}
          value={text}
          onChange={({ target }) => keepPrompt(id, target.value)}
        />
        {trouble && <p role="alert">{trouble}</p>}
        {proposed && written !== undefined && written !== proposed && !isSending && (
          <button className="link" onClick={() => keepPrompt(id, null)}>
            {phone.proposed}
          </button>
        )}
        <div className="send">
          <span className="where">
            {prepared && (
              <>
                <Folder aria-hidden="true" />
                {prepared.folder}
              </>
            )}
          </span>
          <button
            className="main"
            aria-disabled={!canSend || isSending}
            onClick={() => void send()}
          >
            {isSending ? phone.sending : phone.send}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
