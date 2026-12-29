// A part of a list that stays folded until it is asked for, or until a thread in it is chosen from elsewhere. The
// person can fold it again all the same.
import { useEffect, useState } from "react";

export function useUnfold(
  chosen: string | null,
  isInIt: boolean,
): [isOpen: boolean, open: (isOpen: boolean) => void] {
  const [isOpen, open] = useState(isInIt);
  useEffect(() => {
    if (isInIt) open(true);
  }, [chosen, isInIt]);
  return [isOpen, open];
}
