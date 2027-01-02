// How a thread is linked to the one that it was dropped on, or that was chosen for it.
import type { Card } from "../../src/card.ts";
import { LinkChoices } from "./LinkChoices.tsx";
import { linksFor } from "./links.ts";
import type { Link } from "./links.ts";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

type Shown = {
  card: Card;
  other: Card;
  cards: Card[];
  choose: (link: Link) => void;
  close: () => void;
  back?: () => void;
};
export function LinkWindow({ card, other, cards, choose, close, back }: Shown) {
  const { web } = useWords();
  return (
    <Window name="linking" label={web.whichLink} close={close} {...(back && { back })}>
      <h2>{web.whichLink}</h2>
      <p>{web.linking(card.title, other.title)}</p>
      <LinkChoices
        links={linksFor(cards, card.id, other.id)}
        choose={(link) => {
          close();
          choose(link);
        }}
      />
    </Window>
  );
}
