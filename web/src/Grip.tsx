// What drags a row, for the pointer and for the keyboard. React Aria says how to use it, but in French it says "vous" where the
// page says "tu", and tells who listens to the page to click.
import { useId } from "react";
import { Button } from "react-aria-components";
import { GripVertical } from "lucide-react";
import { useWords } from "./words.ts";

export function Grip() {
  const { web } = useWords(),
    id = useId();
  return (
    <Button slot="drag" className="grip" aria-describedby={id}>
      <GripVertical aria-hidden="true" />
      <span id={id} hidden>
        {web.howToDrag}
      </span>
    </Button>
  );
}
