// What a thread is to another, for the person to say: each link with its sign, and what it does.
import { CornerDownRight, CornerLeftDown, CornerLeftUp, Equal, StickyNote } from "lucide-react";
import type { Link } from "./links.ts";
import { useWords } from "./words.ts";

const LINK_ICONS = {
  part: CornerDownRight,
  after: CornerLeftDown,
  before: CornerLeftUp,
  same: Equal,
  note: StickyNote,
} as const;

export function LinkChoices({ links, choose }: { links: Link[]; choose: (link: Link) => void }) {
  const { web } = useWords();
  return (
    <ul className="links">
      {links.map((link) => {
        const Icon = LINK_ICONS[link],
          [name, does] = web.links[link];
        return (
          <li key={link}>
            <button className="choice" onClick={() => choose(link)}>
              <Icon aria-hidden="true" />
              <span>
                {name}
                <small>{does}</small>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
