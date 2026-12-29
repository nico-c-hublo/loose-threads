// What else can be done with a thread, behind three dots: open it elsewhere, or say where it stands.
import {
  Button,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
} from "react-aria-components";
import { Ellipsis } from "lucide-react";
import type { Card, Decision } from "../../src/card.ts";
import { useWords } from "./words.ts";

type Shown = {
  card: Card;
  start: (() => void) | null; // null when it is beside the menu already
  edit: () => void;
  decisions: Decision[];
  decide: (status: Decision) => void;
};
export function Others({ card, start, edit, decisions, decide }: Shown) {
  const { web, panel } = useWords();
  const names: Record<Decision, string> = {
    active: card.status === "idea" ? web.begin : web.goOn,
    paused: web.pause,
    done: web.end,
  };
  return (
    <MenuTrigger>
      <Button className="others" aria-label={web.others}>
        <Ellipsis />
      </Button>
      <Popover className="menu" placement="bottom start" offset={6}>
        <Menu>
          <MenuSection aria-label={panel.open}>
            {start && <MenuItem onAction={start}>{web.newSession}</MenuItem>}
            <MenuItem onAction={edit}>{web.edit}</MenuItem>
          </MenuSection>
          {decisions.length > 0 && (
            <>
              <Separator />
              <MenuSection aria-label={panel.status}>
                {decisions.map((one) => (
                  <MenuItem key={one} onAction={() => decide(one)}>
                    {names[one]}
                  </MenuItem>
                ))}
              </MenuSection>
            </>
          )}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
