// A notebook that has no thread yet: what one is, and how to get one here.
import type { WhoFiles } from "../../src/settings.ts";
import { Said } from "./Said.tsx";
import { useWords } from "./words.ts";

export function EmptyView({ filing, note }: { filing: WhoFiles; note: () => void }) {
  const { web } = useWords();
  return (
    <article className="card">
      <div className="short">
        <h2>{web.empty}</h2>
        <p className="lead">{web.aboutThreads}</p>
        <div className="go">
          <button className="main" aria-haspopup="dialog" onClick={note}>
            {web.note}
          </button>
        </div>
        <p className="how">
          <Said text={web.howToFill[filing]} /> {web.needsMod}
        </p>
      </div>
    </article>
  );
}
