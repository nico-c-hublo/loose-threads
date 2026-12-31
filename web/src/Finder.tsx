// The window that asks for a thread, or for a project: a field, then what can be chosen from what is typed there.
import type { ReactNode } from "react";
import { Autocomplete, Input, ListBox, ListBoxItem, TextField } from "react-aria-components";
import { Search } from "lucide-react";
import { markedIn } from "../../src/search.ts";
import type { Offered } from "./destinations.ts";
import type { Kinds } from "./kind.ts";
import { NamedKnot } from "./Knot.tsx";
import { Marked } from "./Marked.tsx";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

type Shown = {
  title: string;
  about: string; // what is known already, under the title
  field: string; // what can be typed
  offered: string; // the name of the list, for those who don't see it
  none: string; // said when nothing has this name
  query: string;
  type: (query: string) => void;
  close: () => void;
  back?: () => void; // for the one opened from a menu
  children: ReactNode;
};
export function Finder(shown: Shown) {
  const { title, about, field, offered, none, query, type, close, back, children } = shown;
  return (
    <Window name="finder" label={title} close={close} {...(back && { back })}>
      <h2>{title}</h2>
      <p>{about}</p>
      <Autocomplete inputValue={query} onInputChange={type}>
        <TextField className="search" aria-label={field} autoFocus>
          <Search aria-hidden="true" />
          <Input placeholder={field} />
        </TextField>
        <ListBox className="offered" aria-label={offered} renderEmptyState={() => none}>
          {children}
        </ListBox>
      </Autocomplete>
    </Window>
  );
}

// `words` is what was typed, to highlight.
type Option = Offered & { kinds: Kinds; words: string[]; choose: (card: string) => void };
export function ThreadOption({ card, project, kinds, words, choose }: Option) {
  const { cli } = useWords(),
    name = project?.title ?? cli.noProject;
  return (
    <ListBoxItem
      id={`thread ${card.id}`}
      textValue={`${card.title}, ${name}`}
      onAction={() => choose(card.id)}
    >
      <NamedKnot kind={kinds.get(card.id) ?? card.status} card={card} />
      <span>
        <Marked parts={markedIn(card.title, words)} />
      </span>
      <small>{name}</small>
    </ListBoxItem>
  );
}
