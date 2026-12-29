// The words of the page, in the notebook's language, and how it writes a day.
import { createContext, useContext } from "react";
import { noon } from "../../src/dates.ts";
import { stringsFor } from "../../src/strings/index.ts";

export const Words = createContext(stringsFor("en"));
export const useWords = () => useContext(Words);
export function useDay(): (day: string) => string {
  const { locale } = useWords().panel;
  return (day) => noon(day).toLocaleDateString(locale, { day: "numeric", month: "short" });
}
