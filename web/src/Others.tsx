// What else can be done with a thread, behind three dots.
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { Ellipsis } from "lucide-react";
import { useWords } from "./words.ts";

type Shown = {
  start: (() => void) | null; // null when it is beside the menu already
  edit: () => void;
};
export function Others({ start, edit }: Shown) {
  const { web } = useWords();
  return (
    <MenuTrigger>
      <Button className="others" aria-label={web.others}>
        <Ellipsis />
      </Button>
      <Popover className="menu" placement="bottom start" offset={6}>
        <Menu>
          {start && <MenuItem onAction={start}>{web.newSession}</MenuItem>}
          <MenuItem onAction={edit}>{web.edit}</MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
