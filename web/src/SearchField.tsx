// Where a search is typed.
import { useEffect, useRef } from "react";
import { Search } from "lucide-react";
import { useWords } from "./words.ts";

// Typing `/` outside of a field goes to the search, as in the panel. The arrows go through what is found, Enter notes
// what was typed as an idea when nothing is, and Escape leaves.
type Searching = {
  query: string;
  look: (query: string) => void;
  move: (by: number) => void;
  enter: () => void;
};
export function SearchField({ query, look, move, enter }: Searching) {
  const { web } = useWords(),
    field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "/" || event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      field.current?.focus();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  return (
    <label className="search">
      <Search aria-hidden="true" />
      <input
        ref={field}
        type="search"
        aria-label={web.search}
        placeholder={web.search}
        value={query}
        onChange={(event) => look(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") look("");
          else if (event.key === "ArrowDown") move(1);
          else if (event.key === "ArrowUp") move(-1);
          else if (event.key === "Enter" && !event.nativeEvent.isComposing) enter();
          else return;
          event.preventDefault();
        }}
      />
    </label>
  );
}
